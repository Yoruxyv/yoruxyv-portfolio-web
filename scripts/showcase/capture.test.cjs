// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Runs on the actual verified release after installation in read-only PR trials.
const { test } = require('node:test');
const fs = require('node:fs'),
  path = require('node:path');
const { Buffer } = require('node:buffer');
const process = require('node:process');
const assert = require('node:assert/strict');
const { chromium } = require('@playwright/test');
const { budget, hash, fromRelease } = require('./contract.cjs');
const { captureSource } = require('./adapter.cjs');
const { generate } = require('./generate.cjs');
const tmp = process.env.RUNNER_TEMP;
const receipt = JSON.parse(fs.readFileSync(path.join(tmp, 'showcase-receipt.json')));
const source = fromRelease(path.join(tmp, 'release'), receipt, process.env.REVISION);

test('the motion response changes only two approved literals, with no storage mutation', () => {
  const { read, audit } = captureSource(source),
    p = audit.modulePath;
  const before = source.asset(p).body.toString(),
    after = read(p).body.toString();
  assert.notEqual(audit.original, audit.supplied);
  assert.equal(
    after
      .replace('matches?1600:384', 'matches?640:384')
      .replace('=40,!0):!1}', '=20,!0):!1}'),
    before,
  );
  assert.equal(hash(source.asset(p).body), audit.original);
  for (const url of [
    '/',
    '/media/painting-shader.glsl',
    '/media/painting-depth.png',
    '/media/starry-night-1080.avif',
  ])
    assert.equal(hash(read(url).body), source.index[url].key);
});
test('reject a changed profile or frame clock even with an updated module digest', () => {
  const p = captureSource(source).audit.modulePath;
  const original = source.asset(p).body.toString();
  for (const [a, b] of [
    ['matches?640:384', 'matches?512:384'],
    ['*1.5:', '*1.4:'],
  ]) {
    const body = Buffer.from(original.replaceAll(a, b));
    assert.notEqual(hash(body), source.index[p].key);
    assert.throws(
      () =>
        captureSource({ asset: () => ({ body }), index: { [p]: { key: hash(body) } } }),
      /Review changed painting/,
    );
  }
});
test('failed warm-up closes the browser and creates no candidate', async (t) => {
  const out = path.join(tmp, 'failed-showcase');
  let closed = false;
  t.mock.method(chromium, 'launch', async () => ({
    newPage: async () => {
      throw Error('Simulated browser failure');
    },
    close: async () => {
      closed = true;
    },
  }));
  await assert.rejects(generate(source, budget('.'), out), /Simulated browser failure/);
  assert(closed);
  assert.equal(fs.existsSync(out), false);
});
