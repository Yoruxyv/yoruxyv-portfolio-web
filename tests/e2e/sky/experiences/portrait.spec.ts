// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, test, type Page } from '@playwright/test';
import { returningTab } from '../../entrance';
import { clickVillageWindow } from '../village/village-window';

test.use({
  viewport: { width: 392, height: 740 },
  hasTouch: true,
  deviceScaleFactor: 2.75,
});

const opener = '[aria-controls="nursery-dialog"]';
const inline = 'svg.nursery-depth';
const image = 'img.nursery-depth';
async function open(page: Page) {
  await returningTab(page);
  await page.goto('./');
  await clickVillageWindow(page.locator(opener), 'touch');
  await expect(page.locator('.nursery-field')).toBeVisible();
  await expect(page.locator('.nursery-scene')).not.toHaveAttribute('inert', '');
}

test('first touch keeps the drawing controls and restores the vector on return', async ({
  page,
  browserName,
}) => {
  await open(page);
  const eligible = await page.evaluate(
    () =>
      matchMedia(
        '(pointer: coarse) and (hover: none) and (not (any-hover: hover)) and (forced-colors: none) and (prefers-reduced-motion:no-preference)',
      ).matches && navigator.maxTouchPoints > 0,
  );
  if (browserName === 'chromium') expect(eligible).toBe(true);
  if (eligible) {
    const layer = page.locator(image);
    await expect(layer).toBeVisible();
    await expect(layer).toHaveAttribute('aria-hidden', 'true');
    await expect(layer).toHaveAttribute('alt', '');
    await expect(page.locator(inline)).toBeHidden();
    await expect(page.locator('.nursery-scene')).toHaveCSS('will-change', 'auto');
    expect(
      await layer.evaluate(
        (node) =>
          node instanceof HTMLImageElement &&
          node.complete &&
          node.naturalWidth > 0 &&
          node.src.startsWith('blob:') &&
          !node.draggable,
      ),
    ).toBe(true);
  } else await expect(page.locator(inline)).toBeVisible();
  await page.locator('.nursery-field').tap();
  await page.keyboard.press('Escape');
  await expect(page.locator(opener)).toBeFocused();
  await expect(page.locator(image)).toHaveCount(0);
  await clickVillageWindow(page.locator(opener), 'touch');
  await expect(page.locator(inline)).toBeVisible();
  await expect(page.locator(image)).toHaveCount(0);
});

test('a blocked image source leaves a usable inline scene', async ({ page }) => {
  await page.addInitScript(() => {
    URL.createObjectURL = () => {
      throw new DOMException('Blocked');
    };
  });
  await open(page);
  await expect(page.locator(inline)).toBeVisible();
  await expect(page.locator(image)).toHaveCount(0);
  await expect(page.locator('[data-nursery] [data-pending]')).toHaveCount(0);
  await page.locator('.nursery-field').press('Space');
  await expect(page.locator('[data-nursery]')).toHaveAttribute('data-gathering', '');
});

test('reduced motion never creates a depth image', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  await expect(page.locator(inline)).toBeVisible();
  await expect(page.locator(image)).toHaveCount(0);
  await expect(page.locator('#nursery-dialog')).not.toHaveAttribute(
    'data-window-flight',
    'journey',
  );
});

// Read each root's computed layout state at the application's existing size read.
// The viewBox is assigned synchronously, too early for a mutation observer.
function observeFirstMeasurement() {
  const key = 'clientWidth';
  const original = Object.getOwnPropertyDescriptor(Element.prototype, key);
  if (!original?.get) throw new Error('Missing layout accessor');
  const width = (element: Element) => {
    const value: unknown = original.get?.call(element);
    if (typeof value !== 'number') throw new Error('Invalid layout width');
    return value;
  };
  Object.defineProperty(Element.prototype, key, {
    ...original,
    get(this: Element) {
      if (!this.matches('.visitor-field')) return width(this);
      Object.defineProperty(Element.prototype, key, original);
      const roots = this.closest('[data-visitor]')?.querySelectorAll(
        '.visitor-room, .visitor-field > svg',
      );
      if (!roots || roots.length !== 2) throw new Error('Missing Visitor roots');
      const before = Array.from(roots, (node) => ({
        sized: node.hasAttribute('viewBox'),
        omitted: getComputedStyle(node).display === 'none',
      }));
      const value = width(this);
      this.setAttribute('data-first-measurement', JSON.stringify(before));
      return value;
    },
  });
}

async function touchOnly(page: Page) {
  return page.evaluate(
    () =>
      matchMedia('(pointer: coarse) and (hover: none) and (not (any-hover: hover))')
        .matches,
  );
}

for (const density of [1, 2.75]) {
  test.describe(`Visitor at ${density} dppx`, () => {
    test.use({ deviceScaleFactor: density });

    test('only eligible touch screens omit the unsized SVG roots', async ({
      page,
      browserName,
    }) => {
      await page.addInitScript(observeFirstMeasurement);
      await returningTab(page);
      await page.goto('./');
      const trigger = page.locator('[aria-controls="visitor-dialog"]');
      await clickVillageWindow(trigger, 'touch');
      const dialog = page.locator('#visitor-dialog');
      const field = dialog.locator('.visitor-field');
      await expect(field).toBeVisible();
      await expect(dialog.locator('[data-visitor]')).not.toHaveAttribute('inert', '');
      const coarse = await touchOnly(page);
      if (browserName === 'chromium') expect(coarse).toBe(true);
      const omitted = coarse && density >= 2;
      await expect(field).toHaveAttribute(
        'data-first-measurement',
        JSON.stringify([
          { sized: false, omitted },
          { sized: false, omitted },
        ]),
      );
      const room = dialog.locator('.visitor-room');
      const art = dialog.locator('.visitor-field > svg');
      await expect(room).toBeVisible();
      await expect(art).toBeVisible();
      const expected = await field.evaluate((node) => {
        const width = (900 * node.clientWidth) / node.clientHeight;
        return `${-width / 2} 0 ${width} 900`;
      });
      await expect(art).toHaveAttribute('viewBox', expected);
      await expect(room).toHaveAttribute('viewBox', expected);
      await expect(dialog.locator('[data-dismiss]')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
    });
  });
}

for (const [density, elapsed] of [
  [1, 40],
  [2.75, 159],
  [2.75, 160],
  [2.75, 161],
] as const) {
  test.describe(`Visitor at ${elapsed} ms on ${density} dppx touch`, () => {
    test.use({ deviceScaleFactor: density });

    test('uses the remaining flight time and releases every paint hold on skip', async ({
      page,
      browserName,
    }) => {
      await returningTab(page);
      await page.clock.install({ time: new Date(0) });
      await page.clock.pauseAt(new Date(60_000));
      const gate = Promise.withResolvers<undefined>();
      await page.route('**/visitor.*.txt', async (route) => {
        await gate.promise;
        await route.continue();
      });
      const trigger = page.locator('[aria-controls="visitor-dialog"]');
      const dialog = page.locator('#visitor-dialog');
      try {
        await page.goto('./');
        await clickVillageWindow(trigger, 'touch');
        // The compositor runs independently of the JS landing timers.
        await dialog.locator('.wisp').evaluate((node, time) => {
          const flight = node.getAnimations()[0];
          if (!flight) throw Error('Missing portrait flight');
          flight.pause();
          flight.currentTime = time;
        }, elapsed);
      } finally {
        gate.resolve(undefined);
      }
      const scene = dialog.locator('[data-visitor]');
      await expect(scene).toHaveAttribute('inert', '');
      const coarse = await touchOnly(page);
      if (browserName === 'chromium') expect(coarse).toBe(true);
      const paced = coarse && density >= 2 && elapsed < 160;
      const room = scene.locator('.visitor-room');
      await expect(room.locator('#mv-frame > g[clip-path]')).toHaveCSS('opacity', '1');
      await expect(room).toHaveCSS(
        'animation-name',
        paced ? 'visitor-enter, visitor-layer' : 'none',
      );
      if (paced) {
        await expect(room).toHaveCSS('animation-delay', '0.154s, 0.872s');
        await expect(room).toHaveCSS('will-change', 'auto');
        await expect(scene.locator('#mv-spot')).toHaveCSS('animation-delay', '1.196s');
      }
      await expect(dialog.locator('.gold-flight i')).toHaveCount(20);
      await expect(scene.locator('#mv-gaze')).toHaveCSS(
        'animation-name',
        paced ? 'visitor-enter' : 'none',
      );
      await expect(scene.locator('.visitor-field')).toHaveCSS(
        'animation-delay',
        paced ? '0.833s' : '0.562s',
      );
      await page.keyboard.press('ArrowRight');
      await expect(dialog.locator('.gold-flight')).toHaveCount(0);
      await expect(scene).not.toHaveAttribute('inert');
      await expect(scene.locator('#mv-gaze')).toHaveCSS('animation-name', 'none');
      await expect(room).toHaveCSS('will-change', 'auto');
      await expect(scene.locator('.visitor-lights')).toBeVisible();
      await expect(dialog.locator('[data-dismiss]')).toBeFocused();
      await page.clock.resume();
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
      await expect(scene).toHaveCount(0);
      if (elapsed === 159) {
        await clickVillageWindow(trigger, 'touch');
        await expect(room).toBeVisible();
        await expect(room).toHaveCSS('will-change', 'auto');
        await expect(dialog).toHaveAttribute('data-window-flight', '');
        await expect(dialog.locator('.gold-flight,[data-paced]')).toHaveCount(0);
        await page.keyboard.press('Escape');
        await expect(trigger).toBeFocused();
      }
    });
  });
}
