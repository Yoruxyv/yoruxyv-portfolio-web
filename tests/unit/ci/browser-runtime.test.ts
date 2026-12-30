// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, it, vi } from 'vitest';
import {
  installSystemDependencies,
  runInstaller,
} from '../../../scripts/ci/browser-runtime';

type Result = Awaited<ReturnType<typeof runInstaller>>;
const installed: Result = { code: 0, signal: null, output: '' };
const timeout: Result = { ...installed, code: 124 };
const interrupted: Result = { ...installed, code: 'ETIMEDOUT', signal: 'SIGTERM' };
const dns: Result = {
  ...installed,
  code: 1,
  output: 'Temporary failure resolving mirror.invalid',
};
const args = ['cli.js', 'install-deps', 'chromium'];

function fixture(first: Result, second = installed) {
  const controller = new AbortController();
  const run = vi
    .fn<typeof runInstaller>()
    .mockResolvedValueOnce(first)
    .mockResolvedValueOnce(second);
  const clean = vi.fn(() => true);
  const write = vi.fn<(message: string) => void>();
  const wait = vi.fn(() => Promise.resolve());
  const install = () =>
    installSystemDependencies(args, controller.signal, { run, clean, write, wait });
  return { install, controller, run, clean, write, wait };
}

it('does no extra work when provisioning succeeds', async () => {
  const { install, run, wait, clean } = fixture(installed);
  await install();
  expect(run).toHaveBeenCalledTimes(1);
  expect(wait).not.toHaveBeenCalled();
  expect(clean).not.toHaveBeenCalled();
});

it.each([
  timeout,
  interrupted,
  dns,
  { ...dns, output: '503 Service Unavailable [IP: 192.0.2.1 80]' },
])(
  'waits for a clean state before repeating only the dependency command after $code $output',
  async (first) => {
    const { install, run, controller, clean, write, wait } = fixture(first);
    await install();
    expect(run.mock.calls).toEqual([
      [args, controller.signal],
      [args, controller.signal],
    ]);
    expect(wait).toHaveBeenCalledTimes(1);
    expect(clean).toHaveBeenCalledTimes(1);
    expect(wait).toHaveBeenCalledBefore(clean);
    expect(clean.mock.invocationCallOrder[0]).toBeLessThan(
      run.mock.invocationCallOrder[1] ?? -1,
    );
    expect(write.mock.calls[0]?.[0]).toMatch(
      /1\/2 .* ms, (timeout|mirror transport error)/,
    );
    expect(write.mock.calls[1]?.[0]).toContain('Recovered');
  },
);

it.each([
  'Hash Sum mismatch',
  'E: The repository is not signed',
  'NO_PUBKEY',
  '401 Unauthorized',
  '403 Forbidden',
  'Certificate verification failed',
  'Could not get lock /var/lib/dpkg/lock',
  'dpkg was interrupted',
  'Unable to locate package libx',
  'No space left on device',
])('fails closed on %s even alongside a timeout', async (issue) => {
  const { install, run, wait, write } = fixture({
    ...timeout,
    output: issue + '\nConnection timed out https://secret.invalid/',
  });
  await expect(install()).rejects.toThrow(/installation failed/);
  expect(run).toHaveBeenCalledTimes(1);
  expect(wait).not.toHaveBeenCalled();
  expect(write.mock.calls[0]?.[0]).toContain('No retry allowed');
  expect(JSON.stringify(write.mock.calls)).not.toContain('secret.invalid');
});

it.each<Result>([
  { ...dns, code: 'ENOENT' },
  { ...dns, code: 137 },
  { ...dns, signal: 'SIGTERM' },
  { ...dns, output: 'unknown failure' },
  { ...timeout, signal: 'SIGKILL' },
])(
  'never retries an interrupted or unknown failure ($code, $signal)',
  async (first) => {
    const { install, run } = fixture(first);
    await expect(install()).rejects.toThrow(/installation failed/);
    expect(run).toHaveBeenCalledTimes(1);
  },
);

it('blocks retries after partial installation or a surviving package process', async () => {
  const { install, clean, run } = fixture(timeout);
  clean.mockReturnValue(false);
  await expect(install()).rejects.toThrow(/clean package state/);
  expect(run).toHaveBeenCalledTimes(1);
});

it('stops on cancellation between attempts', async () => {
  const { install, controller, wait, run, clean } = fixture(timeout);
  wait.mockImplementation(() => {
    controller.abort();
    return Promise.resolve();
  });
  await expect(install()).rejects.toMatchObject({ name: 'AbortError' });
  expect(run).toHaveBeenCalledTimes(1);
  expect(clean).not.toHaveBeenCalled();
});

it('keeps both failures when a different transient error exhausts the retry', async () => {
  const { install, run, write } = fixture(timeout, dns);
  await expect(install()).rejects.toThrow(/installation failed/);
  expect(run).toHaveBeenCalledTimes(2);
  expect(write.mock.calls[0]?.[0]).toContain('timeout');
  expect(write.mock.calls[1]?.[0]).toMatch(
    /mirror transport error.*Retry exhausted.*Tests did not start/,
  );
});

it.runIf(process.platform === 'linux')(
  'classifies a real Ubuntu process group timeout without invoking APT',
  async () => {
    const signal = new AbortController().signal;
    const result = await runInstaller(
      ['-e', 'setInterval(() => {}, 1000)'],
      signal,
      0.25,
    );
    expect(result).toMatchObject({ code: 124, signal: null });
    expect(await runInstaller(['-e', 'process.exitCode=1'], signal)).toMatchObject({
      code: 1,
      signal: null,
    });
  },
);
