// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { afterEach, expect, it, vi } from 'vitest';
import { warmTrain } from '@/sky/experience/experience-loader';

const loaded = vi.hoisted(() => vi.fn());
vi.mock('@/sky/train/train', () => {
  loaded();
  return { prepare: vi.fn() };
});

const origin = 'https://portfolio.invalid';
const scene = '/work/_astro/train.87654321.txt';
const prepare = '/work/_astro/train.abcd_0-2.js';
const prepareIntegrity = 'sha256-' + 'a'.repeat(43) + '=';
function setup() {
  vi.stubGlobal('location', { origin });
  const metadata = { scene, prepare, prepareIntegrity };
  vi.stubGlobal('document', { createElement: () => ({ dataset: metadata }) });
  const dialog = document.createElement('dialog');
  const result = new Response('checked', {
    headers: {
      'Content-Type': 'text/javascript; charset=UTF-8',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
  Object.defineProperty(result, 'url', { value: origin + prepare, configurable: true });
  const request = vi.fn(() => Promise.resolve(result));
  vi.stubGlobal('fetch', request);
  const lifetime = new AbortController();
  const eligible = vi.fn(() => !lifetime.signal.aborted);
  return {
    request,
    result,
    metadata,
    lifetime,
    eligible,
    start: () => warmTrain(dialog, lifetime.signal, eligible),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each([
  ['scene', '//foreign.invalid/_astro/train.87654321.txt'],
  ['prepare', 'https://foreign.invalid' + prepare],
  ['prepare', '/other/_astro/train.abcd_0-2.js'],
  ['prepare', prepare + '?reuse'],
  ['prepare', prepare.replace('train', 'visitor')],
  ['prepareIntegrity', ''],
  ['prepareIntegrity', 'sha256-invalid'],
] as const)('rejects mismatched %s before requesting %s', async (key, value) => {
  const test = setup();
  test.metadata[key] = value;
  expect(await test.start()).toBeUndefined();
  expect(test.request).not.toHaveBeenCalled();
});

it.each([
  'no-store',
  'no-cache',
  'public',
  'immutable, no-store',
  'immutable, no-cache',
  'max-age=0, immutable',
  's-maxage=31536000, immutable',
  'max-age=31536000, immutable, no-cache',
])('does not import a response with %s', async (policy) => {
  const test = setup();
  test.result.headers.set('cache-control', policy);
  expect(await test.start()).toBeUndefined();
  expect(test.eligible).not.toHaveBeenCalled();
});

it.each(['text/html', 'text/javascript-invalid', 'text/plain'])(
  'refuses %s even if integrity succeeds',
  async (mime) => {
    const test = setup();
    test.result.headers.set('content-type', mime);
    expect(await test.start()).toBeUndefined();
    expect(test.eligible).not.toHaveBeenCalled();
  },
);

it('refuses path traversal before even a same-origin request', async () => {
  const test = setup();
  test.metadata.scene = '/work/..' + scene;
  test.metadata.prepare = '/work/..' + prepare;
  expect(await test.start()).toBeUndefined();
  expect(test.request).not.toHaveBeenCalled();
});

it('rejects a noncanonical final URL', async () => {
  const test = setup();
  Object.defineProperty(test.result, 'url', { value: origin + prepare + '?other' });
  expect(await test.start()).toBeUndefined();
});

it('does not start a late import after cancellation', async () => {
  const test = setup();
  const pending = test.start();
  test.lifetime.abort();
  expect(await pending).toBeUndefined();
});

it('a failed preflight leaves a subsequent eligible visit available', async () => {
  const test = setup();
  test.request.mockRejectedValueOnce(new TypeError('Integrity check failed'));
  await expect(test.start()).rejects.toThrow(TypeError);
  expect(test.eligible).not.toHaveBeenCalled();
  const module = await test.start();
  expect(test.request).toHaveBeenLastCalledWith(prepare, {
    mode: 'same-origin',
    redirect: 'error',
    integrity: prepareIntegrity,
    signal: test.lifetime.signal,
  });
  expect(module?.prepare).toBeTypeOf('function');
  expect(loaded).toHaveBeenCalledOnce();
  expect(await test.start()).toBe(module);
  test.lifetime.abort();
  expect(await test.start()).toBeUndefined();
  expect(test.request).toHaveBeenCalledTimes(2);
});
