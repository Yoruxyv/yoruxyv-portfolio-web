// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
const { performance } = require('node:perf_hooks');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  signature,
  readRegular,
  names,
  checkSize,
  recipe,
  hash,
  frameCount,
  schedule,
} = require('./contract.cjs');

// Read the original snapshot without invalidating its input signature or changing
// its bytes. Only a new publication writes the normalized rollback manifest.
function normalizeManifest(record) {
  if (record.version === 1) {
    assert(!Object.hasOwn(record, 'inputSha256'));
    const { key, ...fields } = record;
    assert.match(key, /^[a-f0-9]{64}$/);
    return { ...fields, version: 2, inputSha256: key };
  }
  assert.equal(record.version, 2);
  assert(!Object.hasOwn(record, 'key'));
  assert.match(record.inputSha256, /^[a-f0-9]{64}$/);
  return record;
}
function checkRecord(record, budget, key) {
  const { inputSha256 } = normalizeManifest(record);
  assert.match(record.revision, /^[a-f0-9]{40}$/);
  if (key) assert.equal(key, inputSha256);
  assert(
    record.frames === frameCount && record.durationMs === 4000,
    'Unexpected motion format',
  );
  assert(Number.isSafeInteger(record.contributions) && record.contributions > 0);
  assert.match(record.htmlSha256, /^[a-f0-9]{64}$/);
  for (const digest of [record.module.original, record.module.supplied])
    assert.match(digest, /^[a-f0-9]{64}$/);
  assert.notEqual(record.module.original, record.module.supplied);
  assert.equal(record.files.length, 2);
  for (const [i, f] of record.files.entries()) {
    assert(
      f.name === names[i] &&
        Number.isSafeInteger(f.bytes) &&
        /^[a-f0-9]{64}$/.test(f.sha256),
    );
  }
  return checkSize(budget, ...record.files.map((f) => f.bytes));
}
function shouldCapture(previous, budget, key) {
  if (!previous) return true;
  if (normalizeManifest(previous).inputSha256 !== key) return true;
  assert.equal(previous.recipe, recipe);
  checkRecord(previous, budget, key);
  return false;
}
// Repeat container checks in the credentialed job without a native image library.
// Both file hashes are bound to the manifest digest from the separate capture job.
function checkMedia(file, bytes) {
  assert.equal(bytes.length, file.bytes);
  assert.equal(hash(bytes), file.sha256);
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length);
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  if (file.name === names[1]) {
    assert.equal(bytes.toString('ascii', 12, 16), 'VP8 ');
    const length = bytes.readUInt32LE(16);
    assert.equal(length + 20 + (length % 2), bytes.length);
    assert.equal(bytes.readUInt16LE(26), 1440);
    assert.equal(bytes.readUInt16LE(28), 819);
    return;
  }
  assert.equal(bytes.toString('ascii', 12, 16), 'VP8X');
  assert.equal(bytes.readUIntLE(24, 3) + 1, 960);
  assert.equal(bytes.readUIntLE(27, 3) + 1, 546);
  assert.equal(bytes.toString('ascii', 30, 34), 'ANIM');
  assert.equal(bytes.readUInt16LE(42), 0);
  let at = 44;
  for (const ms of schedule()) {
    assert.equal(bytes.toString('ascii', at, at + 4), 'ANMF');
    const length = bytes.readUInt32LE(at + 4);
    assert(length > 16);
    assert.equal(bytes.readUIntLE(at + 20, 3), ms);
    at += 8 + length + (length % 2);
  }
  assert.equal(at, bytes.length);
}
function checkFolder(folder, budget, key) {
  assert.deepEqual(fs.readdirSync(folder).sort(), [...names, 'manifest.json'].sort());
  const json = readRegular(path.join(folder, 'manifest.json'), 8192);
  const files = { 'manifest.json': json };
  const record = JSON.parse(json);
  checkRecord(record, budget, key);
  assert.equal(record.recipe, recipe);
  for (const f of record.files) {
    const bytes = readRegular(path.join(folder, f.name), f.bytes);
    checkMedia(f, bytes);
    files[f.name] = bytes;
  }
  return { record, digest: hash(json), files };
}
async function generate(source, budget, out) {
  const { capture } = require('./capture.cjs');
  const { encode, poster } = require('./encode.cjs');
  const { validate } = require('./validate.cjs');
  const sharp = require('sharp');
  const key = signature(source);
  // Apply the reviewed budget only to the moving page. Keep the still unmodified.
  const profile = require('./adapter.cjs').captureSource(source);
  const take = await capture(source.asset, {
    motionResource: profile.read,
    expectedRevision: source.revision,
  });
  const { meta, pixels, png } = take;
  const start = performance.now();
  const pair = [await encode(pixels), await poster(png)];
  const encoded = (performance.now() - start) / 1000;
  const checks = await validate(pair, budget, take);
  const record = {
    version: 2,
    inputSha256: key,
    recipe,
    revision: source.revision,
    htmlSha256: source.index['/'].key,
    module: { original: profile.audit.original, supplied: profile.audit.supplied },
    contributions: meta.still.rows,
    frames: checks.frames,
    durationMs: checks.milliseconds,
    browser: meta.browser,
    webp: sharp.versions.webp,
    sharp: sharp.versions.sharp,
    files: pair.map((b, i) => ({ name: names[i], bytes: b.length, sha256: hash(b) })),
  };
  fs.mkdirSync(out, { recursive: false });
  pair.forEach((bytes, i) =>
    fs.writeFileSync(path.join(out, names[i]), bytes, { flag: 'wx' }),
  );
  fs.writeFileSync(
    path.join(out, 'manifest.json'),
    JSON.stringify(record, null, 2) + '\n',
    { flag: 'wx' },
  );
  const { digest } = checkFolder(out, budget, key);
  return {
    record,
    digest,
    checks,
    render: {
      renderer: meta.renderer,
      drawingBuffer: meta.drawingBuffer,
      fonts: meta.motion.faces,
      seconds: meta.captureSeconds,
      encodeSeconds: encoded,
      first: meta.times[0],
      last: meta.times.at(-1),
    },
  };
}
module.exports = {
  normalizeManifest,
  checkMedia,
  checkFolder,
  shouldCapture,
  checkRecord,
  generate,
};
