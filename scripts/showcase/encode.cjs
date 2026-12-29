// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { frameCount, schedule } = require('./contract.cjs');
const { width, height } = require('./capture.cjs');
async function encode(pixels) {
  const count = pixels.length / (width * height * 3);
  assert.equal(count, frameCount);
  const raw = { width, height: height * count, pageHeight: height, channels: 3 };
  return sharp(pixels, { raw })
    .webp({
      quality: 85,
      effort: 5,
      preset: 'photo',
      smartSubsample: true,
      loop: 0,
      delay: schedule(count),
    })
    .toBuffer();
}
async function poster(png) {
  return sharp(png).webp({ quality: 86, effort: 6, smartSubsample: true }).toBuffer();
}
module.exports = { encode, poster };
