// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { execFile, spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isolateMicrosoftAptSource } from './browser-apt.ts';

const engines = ['chromium', 'firefox', 'webkit'];
export const dependencyArgs = ['install-deps', ...engines];
export const browserArgs = ['install', '--only-shell', ...engines];

// Deterministic failures take priority even when a mirror also timed out.
function packageIssue(output: string) {
  if (
    /NO_PUBKEY|Hash Sum mismatch|signatur|not signed|not authenticated|unauthenticated|Release file|certificate verification failed|(?:401|403|407) (?:Unauthorized|Forbidden|Proxy)/i.test(
      output,
    )
  )
    return 'repository authentication or integrity failure';
  if (
    /Unable to locate package|no installation candidate|unmet dependencies|held broken packages|404 Not Found/i.test(
      output,
    )
  )
    return 'package resolution failure';
  if (
    /Could not (?:get|open) lock|Unable to (?:acquire|lock)|dpkg was interrupted|dpkg: error|No space left|Permission denied/i.test(
      output,
    )
  )
    return 'package lock or local state failure';
  return undefined;
}

const transport =
  /Temporary failure resolving|Connection timed out|Connection reset by peer|\b(?:429|502|503|504)\b.*\[IP:/i;

/** Decide whether captured package-manager output warrants a provisioning retry. */
export function transientAptFailure(output: string) {
  return !packageIssue(output) && transport.test(output);
}

/**
 * Select dependency and browser arguments for a CI group. Omission selects all engines.
 */
export function provisioningArgs(group?: string) {
  if (!group) return { dependencies: dependencyArgs, browsers: browserArgs };
  if (group !== 'chromium' && group !== 'compatibility')
    throw new Error('Unknown browser group');
  const selected = group === 'chromium' ? ['chromium'] : ['firefox', 'webkit'];
  return {
    dependencies: ['install-deps', ...selected],
    browsers: ['install', '--only-shell', ...selected],
  };
}

type Result = {
  code: string | number | null;
  signal: NodeJS.Signals | null;
  output: string;
};

// Playwright starts sudo, a shell and apt-get. A Node child-only timeout can
// leave them running. GNU timeout owns a process group on our Ubuntu runner.
// Wait for close (including the output pipes) before inspecting package state.
export function runInstaller(args: string[], signal: AbortSignal, seconds = 180) {
  signal.throwIfAborted();
  return new Promise<Result>((resolve) => {
    const child = execFile(
      'timeout',
      ['--kill-after=5s', `${seconds}s`, process.execPath, ...args],
      { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 },
      (error, stdout, stderr) => {
        signal.removeEventListener('abort', cancel);
        resolve({
          code: error ? (error.code ?? null) : 0,
          signal: error?.signal ?? null,
          output: stdout + '\n' + stderr,
        });
      },
    );
    const cancel = () => {
      child.kill('SIGTERM');
    };
    signal.addEventListener('abort', cancel, { once: true });
  });
}

// Never delete locks, repair packages or compete with a surviving installer.
function packageStateClean() {
  const active = spawnSync('pgrep', ['-x', 'apt|apt-get|dpkg|unattended-upgr'], {
    timeout: 5_000,
  });
  if (active.error || active.status !== 1) return false;
  const audit = spawnSync('dpkg', ['--audit'], { encoding: 'utf8', timeout: 5_000 });
  return (
    !audit.error && audit.status === 0 && !audit.stdout.trim() && !audit.stderr.trim()
  );
}

function outcome(result: Result) {
  const { code, signal, output } = result;
  if (signal && !(code === 'ETIMEDOUT' && signal === 'SIGTERM')) return 'interrupted';
  if (code === 0) return 'installed';
  if (code === 1 && transientAptFailure(output)) return 'mirror transport error';
  const issue = packageIssue(output);
  if (issue) return issue;
  if (code === 124 || code === 'ETIMEDOUT') return 'timeout';
  return 'installer failure';
}

// Retain the last recognizable provisioning phase without echoing mirror URLs,
// credentials or arbitrary command output into the Actions log or summary.
function progress(output: string) {
  if (/Setting up |Unpacking |Processing triggers/.test(output))
    return 'package changes';
  if (/Need to get |After this operation|Selecting previously/.test(output))
    return 'package install';
  if (/Reading package lists|(?:Hit|Err|Ign|Get):\d/.test(output))
    return 'package indexes';
  return 'installer startup or unknown';
}

function report(message: string) {
  console.log(message);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, '- ' + message + '\n');
}

function pause(signal: AbortSignal): Promise<void> {
  return delay(2_000, undefined, { signal });
}

/** Only install-deps can retry. The browser download and test suite run once. */
export async function installSystemDependencies(
  args: string[],
  signal: AbortSignal,
  { run = runInstaller, clean = packageStateClean, write = report, wait = pause } = {},
) {
  const started = performance.now();
  for (let attempt = 1; attempt <= 2; attempt++) {
    const result = await run(args, signal);
    signal.throwIfAborted();
    const reason = outcome(result);
    const elapsed = Math.round(performance.now() - started);
    const detail = `Playwright install-deps attempt ${attempt}/2 after ${elapsed} ms, ${reason} (exit ${result.code}, signal ${result.signal}).`;
    if (reason === 'installed') {
      write(attempt === 1 ? detail : detail + ' Recovered on the final attempt.');
      return;
    }
    const failure =
      detail + ' Last observed phase was ' + progress(result.output) + '.';
    const retryable = reason === 'timeout' || reason === 'mirror transport error';
    if (!retryable || attempt === 2) {
      write(
        failure +
          (retryable ? ' Retry exhausted.' : ' No retry allowed.') +
          ' Tests did not start. Inspect the runner image and package sources.',
      );
      throw new Error('Playwright system dependency installation failed.');
    }
    write(
      failure + ' Tests have not started. Checking package state before one retry.',
    );
    await wait(signal);
    signal.throwIfAborted();
    if (!clean()) {
      write(
        'Playwright retry blocked. Check for an active package manager or incomplete dpkg state. Tests did not start.',
      );
      throw new Error('Cannot verify idle, clean package state.');
    }
  }
}

async function provision(signal: AbortSignal) {
  const cli = fileURLToPath(import.meta.resolve('@playwright/test/cli'));
  const { dependencies, browsers } = provisioningArgs(
    process.env.PORTFOLIO_BROWSER_GROUP,
  );
  const install = () => installSystemDependencies([cli, ...dependencies], signal);
  if (process.env.PORTFOLIO_ISOLATE_MICROSOFT_APT === '1')
    await isolateMicrosoftAptSource(install);
  else await install();

  const result = await runInstaller([cli, ...browsers], signal);
  signal.throwIfAborted();
  if (result.code !== 0 || result.signal) {
    report(
      `Playwright browser download failed (exit ${result.code}, signal ${result.signal}). Check browser availability. Tests did not start.`,
    );
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const controller = new AbortController();
  const cancel = () => {
    controller.abort();
  };
  process.once('SIGINT', cancel);
  process.once('SIGTERM', cancel);
  try {
    await provision(controller.signal);
  } finally {
    process.removeListener('SIGINT', cancel);
    process.removeListener('SIGTERM', cancel);
  }
}
