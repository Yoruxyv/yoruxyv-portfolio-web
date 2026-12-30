// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, type Page } from '@playwright/test';
import sharp from 'sharp';

function luminance(r = 0, g = 0, b = 0) {
  const linear = (value: number) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

// Compare specified foreground colors with composited pixels under actual glyphs.
// The two masks exclude whitespace and antialiased edges. Text shadows, the moving
// canvas, backdrops, gradients and line breaks all stay in place.
export async function expectPaintedContrast(page: Page) {
  const selector =
    '.nav a,.github-link,.language-selector summary span,.hero-eyebrow,#hero-title,#hero-title em,.hero-description,.hero-actions a,.painting-credit,.painting-credit-title';
  const runs = await page.evaluate(async (targets) => {
    await document.fonts.ready;
    await document.querySelector<HTMLImageElement>('.night-painting')?.decode();
    return Array.from(document.querySelectorAll(targets)).flatMap((el) => {
      const css = getComputedStyle(el);
      return Array.from(el.childNodes).flatMap((node) => {
        if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) return [];
        const range = document.createRange();
        range.selectNodeContents(node);
        return Array.from(range.getClientRects())
          .filter((box) => box.width && box.height)
          .map((box) => ({
            text: node.textContent?.trim() ?? '',
            rgb: css.color.match(/[\d.]+/g)?.map(Number) ?? [],
            threshold: parseFloat(css.fontSize) >= 24 ? 3 : 4.5,
            left: Math.floor(box.left),
            right: Math.ceil(box.right),
            top: Math.floor(box.top),
            bottom: Math.ceil(box.bottom),
          }));
      });
    });
  }, selector);
  expect(runs.length).toBeGreaterThan(8);
  const { width, height } = await page.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
  }));
  const style = await page.addStyleTag({ content: '/* glyph comparison */' });
  const capture = async (color: string) => {
    await style.evaluate(
      (node, { selector, color }) => {
        node.textContent =
          selector + '{-webkit-text-fill-color:' + color + '!important}';
      },
      { selector, color },
    );
    return sharp(await page.screenshot({ scale: 'css' }))
      .removeAlpha()
      .raw()
      .toBuffer();
  };
  const background = await capture('transparent');
  const black = await capture('black');
  const white = await capture('white');
  await style.evaluate((node) => node.parentNode?.removeChild(node));
  for (const run of runs) {
    expect(run.rgb).toHaveLength(3);
    const fg = luminance(...run.rgb);
    let lowest = Infinity;
    for (let y = Math.max(0, run.top); y < Math.min(height, run.bottom); y++) {
      for (let x = Math.max(0, run.left); x < Math.min(width, run.right); x++) {
        const offset = (y * width + x) * 3;
        if (
          ![0, 1, 2].every(
            (i) => (white[offset + i] ?? 0) - (black[offset + i] ?? 0) > 116,
          )
        )
          continue;
        const bg = luminance(
          background[offset],
          background[offset + 1],
          background[offset + 2],
        );
        lowest = Math.min(
          lowest,
          (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05),
        );
      }
    }
    expect(Number.isFinite(lowest), 'Missing samples for ' + run.text).toBe(true);
    expect.soft(lowest, run.text).toBeGreaterThanOrEqual(run.threshold);
  }
}
