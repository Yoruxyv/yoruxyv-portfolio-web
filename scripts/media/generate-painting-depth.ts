// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { contours } from '@/shared/painting-contours';
import { depthMask } from '@/shared/painting-depth';

const depthWidth = 384;
const depthHeight = 307;

const pixels = Buffer.alloc(depthWidth * depthHeight, 20);
for (const { value, feather, path } of contours) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${depthWidth}" height="${depthHeight}" viewBox="0 0 1879 1500" preserveAspectRatio="none"><path fill="#fff" d="${path}"/></svg>`;
  const alpha = await sharp(Buffer.from(svg))
    .ensureAlpha()
    .blur(feather)
    .extractChannel('alpha')
    .raw()
    .toBuffer();
  for (const [index, initial] of pixels.entries()) {
    pixels[index] = Math.round(
      initial + ((value - initial) * (alpha[index] ?? 0)) / 255,
    );
  }
}
const target = fileURLToPath(
  new URL(`../../public/media/${depthMask.file}`, import.meta.url),
);
await sharp(pixels, { raw: { width: depthWidth, height: depthHeight, channels: 1 } })
  .toColourspace('b-w')
  .png()
  .toFile(target);
