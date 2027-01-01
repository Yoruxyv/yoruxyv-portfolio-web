// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createClient, GitHubError } from '../../../portfolio/scripts/github/client.ts';
import { synchronize } from '../../../portfolio/scripts/github/contributions/synchronize.ts';
import { acquireAvatar } from '../../../portfolio/scripts/github/profile/avatar.ts';
import { observeProfile } from '../../../portfolio/scripts/github/profile/observe.ts';
import { observeActivity } from '../../../portfolio/scripts/github/activity/observe.ts';
import { systemEnvironment, studio } from '../server/workspace.js';
import { verifyObservation } from './observations.js';

const exec = promisify(execFile);
const timeout = 30000;

// The CLI handles its own sign-in. Only fixed, read-only GitHub API calls
// issued by the portfolio's synchronizers reach this adapter.
async function cli(url, { headers, signal }) {
  if (
    url.origin !== 'https://api.github.com' ||
    url.username ||
    url.password ||
    !/^\/(?:search\/issues|user\/\d+|users\/[\w-]+\/events\/public|repos\/[\w-]+\/[\w.-]+(?:\/pulls\/\d+(?:\/files)?)?)$/.test(
      url.pathname,
    )
  )
    throw new GitHubError('Unexpected GitHub API destination.');
  let output;
  try {
    const result = await exec(
      'gh',
      [
        'api',
        '--hostname',
        'github.com',
        '--method',
        'GET',
        '--include',
        '-H',
        'Accept: application/vnd.github+json',
        '-H',
        'X-GitHub-Api-Version: ' + headers.get('x-github-api-version'),
        url.pathname + url.search,
      ],
      {
        cwd: studio,
        env: {
          ...systemEnvironment(),
          GH_CONFIG_DIR: process.env.GH_CONFIG_DIR,
          GH_PROMPT_DISABLED: '1',
          GH_NO_UPDATE_NOTIFIER: '1',
          GH_NO_EXTENSION_UPDATE_NOTIFIER: '1',
          NO_COLOR: '1',
        },
        windowsHide: true,
        signal,
        timeout,
        maxBuffer: 16 * 1024 * 1024,
        encoding: 'utf8',
      },
    );
    output = result.stdout;
  } catch (error) {
    if (
      error.code === 'ENOENT' ||
      /not logged|login|authenticat/i.test(error.stderr ?? '')
    )
      throw new GitHubError(
        'Sign in with GitHub CLI or set GH_TOKEN locally, then retry.',
      );
    output = error.stdout ?? '';
  }
  const status = Number(output.match(/^HTTP\/[\d.]+ (\d+)/i)?.[1]);
  const split = /\r?\n\r?\n/.exec(output);
  if (!status || !split)
    throw new GitHubError(
      'GitHub CLI could not reach GitHub. Check your connection and sign-in.',
    );
  const selected = {};
  for (const line of output.slice(0, split.index).split(/\r?\n/)) {
    const part =
      /^(link|retry-after|x-ratelimit-remaining|x-ratelimit-reset|location):\s*(.*)$/i.exec(
        line,
      );
    if (part) selected[part[1]] = part[2];
  }
  return new Response(output.slice(split.index + split[0].length), {
    status,
    headers: selected,
  });
}

export async function refresh(signal, notify) {
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
  const transport = token ? fetch : cli;
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(600000)]);
  let requests = 0;
  const status = (phase) => notify({ phase, requests });
  const client = createClient({
    token,
    timeoutMs: timeout,
    fetch: (url, options) => {
      deadline.throwIfAborted();
      requests++;
      if (requests % 5 === 0) status('Checking GitHub records');
      return transport(url, {
        ...options,
        signal: AbortSignal.any([deadline, options.signal]),
      });
    },
    sleep: async (ms) => {
      const { setTimeout } = await import('node:timers/promises');
      await setTimeout(ms, undefined, { signal: deadline });
    },
  });
  status('Searching merged pull requests');
  const contributions = await synchronize(client);
  status('Checking profile and project identities');
  const profile = await observeProfile(client, (source) =>
    acquireAvatar(
      source,
      fetch,
      AbortSignal.any([deadline, AbortSignal.timeout(12000)]),
    ),
  );
  status('Checking recent work');
  const activity = await observeActivity(client, profile);
  deadline.throwIfAborted();
  return verifyObservation({ contributions, profile, activity });
}
