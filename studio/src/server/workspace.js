// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
import { execFile, execFileSync } from 'node:child_process';
import { copyFile, lstat, mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { cvPath } from '../../../portfolio/src/seo/site.ts';

export const studio = fileURLToPath(new URL('../../', import.meta.url));
export const portfolio = resolve(studio, '../portfolio');
export const cache = join(studio, '.cache');
const exec = promisify(execFile);
const git = (...args) =>
  execFileSync('git', args, { cwd: portfolio, encoding: 'utf8', windowsHide: true });
export const revision = () => git('rev-parse', 'HEAD').trim();

// Only developer-owned build inputs are copied. Never traverse arbitrary local
// documents, ignored directories, dependency trees, or links into other trees.
export async function regularFile(root, name) {
  const file = resolve(root, name);
  if (
    !file.startsWith(root + sep) ||
    !(await lstat(file)).isFile() ||
    (await realpath(file)) !== file
  )
    throw Error('Expected an ordinary file inside the portfolio.');
  return file;
}
export async function ensureCache() {
  await mkdir(cache, { recursive: true, mode: 0o700 });
  if (!(await lstat(cache)).isDirectory() || (await realpath(cache)) !== cache)
    throw Error('Expected a local Studio cache directory.');
}
const activeCopies = new Set();
export async function assertPrivateDirectory(work, path) {
  if (
    !activeCopies.has(work) ||
    !path.startsWith(work + sep) ||
    (await realpath(path)) !== path
  )
    throw Error('A private preview directory is required.');
}

export async function withPortfolio(action) {
  await ensureCache();
  const work = await mkdtemp(join(cache, 'preview-'));
  try {
    const names = git(
      'ls-files',
      '-z',
      '--',
      'src',
      'public',
      'scripts',
      'astro.config.mjs',
      'astro.release.config.mjs',
      'tsconfig.json',
      'package.json',
    )
      .split('\0')
      .filter(Boolean);
    if (
      !names.includes('src/content/projects.json') ||
      !names.includes('public/' + cvPath)
    )
      throw Error('Missing tracked portfolio sources.');
    for (let i = 0; i < names.length; i += 16) {
      const results = await Promise.allSettled(
        names.slice(i, i + 16).map(async (name) => {
          if (/^src\/(profile|activity|contributions)\/live\.json$/.test(name)) return;
          if (name.startsWith('public/documents/') && name !== 'public/' + cvPath)
            throw Error('Unexpected public document.');
          const file = await regularFile(portfolio, name);
          const output = join(work, name);
          await mkdir(dirname(output), { recursive: true });
          await copyFile(file, output);
        }),
      );
      const failed = results.find((item) => item.status === 'rejected');
      if (failed) throw failed.reason;
    }
    activeCopies.add(work);
    return await action(work);
  } finally {
    activeCopies.delete(work);
    if ((await lstat(work)).isDirectory() && (await realpath(work)) === work)
      await rm(work, { recursive: true, maxRetries: 3 });
  }
}

export function systemEnvironment() {
  return Object.fromEntries(
    Object.entries(process.env).filter(([key]) =>
      /^(path|home|systemroot|windir|programfiles.*|localappdata|temp|tmp|userprofile|allusersprofile|comspec|pathext|appdata|homedrive|homepath|number_of_processors|programdata|os|systemdrive|public|processor_architecture)$/i.test(
        key,
      ),
    ),
  );
}

// No shell and no inherited hosting, npm, preload or authentication variables.
export async function run(args, { cwd, env, signal }) {
  const child = exec(process.execPath, args, {
    cwd,
    windowsHide: true,
    maxBuffer: 4 * 1024 * 1024,
    env: {
      ...systemEnvironment(),
      ASTRO_TELEMETRY_DISABLED: '1',
      PORTFOLIO_SOURCE_REVISION: revision(),
      ...env,
    },
    timeout: 180000,
    killSignal: 'SIGKILL',
  });
  const cancel = () => child.child.kill('SIGKILL');
  if (signal?.aborted) cancel();
  signal?.addEventListener('abort', cancel, { once: true });
  try {
    return (await child).stdout;
  } finally {
    signal?.removeEventListener('abort', cancel);
  }
}
