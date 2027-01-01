// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { checkSize, hash, frameCount, schedule } = require('./contract.cjs');
const { width, height } = require('./capture.cjs');

function difference(a, b, w, left, top, right, bottom) {
  let sum = 0,
    n = 0;
  for (let y = top; y < bottom; y += 3)
    for (let x = left; x < right; x += 3) {
      const i = (y * w + x) * 3 + 1;
      sum += Math.abs(a[i] - b[i]);
      n++;
    }
  return sum / n;
}
function visible(pixels, w, x1, y1, x2, y2) {
  let light = 0,
    dark = 0;
  for (let y = y1; y < y2; y++)
    for (let x = x1; x < x2; x++) {
      const g = pixels[(y * w + x) * 3 + 1];
      if (g > 145) light++;
      if (g < 65) dark++;
    }
  assert(light > 50 && dark > 100, 'Missing text or artwork');
}
async function validate(pair, budget, { pixels, png, meta }) {
  const [animated, still] = pair;
  const remaining = checkSize(budget, animated.length, still.length);
  const count = meta.times.length;
  assert.equal(count, frameCount);
  const skies = new Set();
  assert(
    meta.still.rows === meta.motion.rows && meta.still.source === meta.motion.source,
  );
  assert.equal(pixels.length, width * height * 3 * count);
  assert.equal(hash(pixels), meta.frameHash);
  assert.equal(hash(png), meta.stillHash);
  for (let i = 1; i < count; i++)
    assert(
      Math.abs(meta.times[i] - meta.times[i - 1] - 4 / count) < 0.0001,
      'Shader cadence drift',
    );
  const m = await sharp(animated).metadata(),
    p = await sharp(still).metadata();
  assert.deepEqual(
    [m.format, m.width, m.height, m.pages, m.loop],
    ['webp', width, height, count, 0],
  );
  assert.deepEqual(m.delay, schedule(count));
  assert.deepEqual([p.format, p.width, p.height, p.pages ?? 1], ['webp', 1440, 819, 1]);
  for (const f of [m, p]) assert(!f.exif && !f.xmp && !f.icc);
  const stillPixels = await sharp(still).removeAlpha().raw().toBuffer();
  visible(stillPixels, 1440, 265, 626, 467, 668);
  const posterError = difference(
    stillPixels,
    await sharp(png).removeAlpha().raw().toBuffer(),
    1440,
    0,
    0,
    1440,
    819,
  );
  assert(posterError < 6, 'Unexpected poster distortion');
  const decoded = await sharp(animated, { animated: true, failOn: 'warning' })
    .removeAlpha()
    .raw()
    .toBuffer();
  const stride = width * height * 3;
  assert.equal(decoded.length, stride * count);
  const seen = new Set(),
    motion = [],
    textError = [],
    artError = [];
  let last;
  for (let i = 0; i < count; i++) {
    const frame = decoded.subarray(i * stride, (i + 1) * stride),
      source = pixels.subarray(i * stride, (i + 1) * stride);
    visible(frame, width, 173, 431, 335, 466);
    visible(frame, width, 40, 138, 303, 309);
    visible(frame, width, 498, 104, 900, 382);
    const digest = hash(frame);
    assert(!seen.has(digest), 'Repeated frame');
    seen.add(digest);
    const sky = new Uint8Array(466 * 326 * 3);
    for (let y = 80; y < 406; y++)
      sky.set(
        frame.subarray((y * width + 480) * 3, (y * width + 946) * 3),
        (y - 80) * 466 * 3,
      );
    skies.add(hash(sky));
    assert.equal(skies.size, i + 1, 'Repeated decoded sky');
    if (last) motion.push(difference(frame, last, width, 480, 80, 946, 406));
    textError.push(difference(frame, source, width, 32, 95, 314, 480));
    artError.push(difference(frame, source, width, 480, 80, 946, 406));
    last = frame;
  }
  const minStep = Math.min(...motion),
    maxStep = Math.max(...motion);
  const maxCopyError = Math.max(...textError),
    maxSkyError = Math.max(...artError);
  assert(minStep > 0.1 && maxStep < 9, 'Frozen sky or jump within take');
  assert(maxCopyError < 4 && maxSkyError < 14, 'Unexpected encode distortion');
  return {
    remaining,
    frames: count,
    milliseconds: m.delay.reduce((a, b) => a + b),
    minStep,
    maxStep,
    maxCopyError,
    maxSkyError,
    posterError,
  };
}
module.exports = { validate };
