// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { instrument, render } from '../src/preview/render.js';
import { portfolio, ensureCache } from '../src/server/workspace.js';

test('only a numeric loopback editor can receive preview messages', () => {
  const html =
    '<html><head><meta charset="utf-8"><script type="module" src="/portfolio.js"></script></head></html>';
  const origin = 'http://127.0.0.1:4354';
  for (const other of [
    'https://example.com',
    origin + '/',
    'http://0.0.0.0:4354',
    'http://127.0.0.1:65536',
    origin + '" data-url="x',
  ])
    assert.throws(() => instrument(html, other), /loopback/);
  const marker = '</script><img src=x>';
  const result = instrument(html, origin, { tech: [marker] });
  assert.ok(!result.includes(marker));
  assert.ok(result.startsWith('<html><head><meta charset="utf-8">'));
  assert.ok(result.indexOf('/bridge.js') < result.indexOf('/portfolio.js'));
  assert.ok(result.includes('data-editor="' + origin + '"'));
  assert.deepEqual(
    JSON.parse(decodeURIComponent(result.match(/data-inventory="([^"]+)"/)[1])),
    { tech: [marker] },
  );
  assert.throws(() => instrument('<!DOCTYPE html>', origin), /head/);
});

test('the template preparation step refuses the authoritative catalog', async () => {
  await ensureCache();
  const catalog = new URL('../../portfolio/src/content/projects.json', import.meta.url);
  const before = await readFile(catalog);
  await assert.rejects(render({ work: portfolio }), /private portfolio copy/);
  assert.deepEqual(await readFile(catalog), before);
});
