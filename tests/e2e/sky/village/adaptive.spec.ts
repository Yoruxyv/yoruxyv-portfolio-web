// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, test } from '@playwright/test';
import { clickVillageWindow } from './village-window';

// Track the actual animation, including restarts, even when a frame is missed.
for (const name of ['train', 'wind', 'moonkeeper', 'nursery', 'visitor', 'atlas']) {
  test(
    name +
      ' keeps one cinematic flight through a delayed stylesheet and a live handoff',
    async ({ page }) => {
      const gate = Promise.withResolvers<undefined>();
      await page.route('**/' + name + '.*.css', async (route) => {
        await gate.promise;
        await route.continue();
      });
      await page.goto('./');
      const button = page.locator('[aria-controls="' + name + '-dialog"]');
      const dialog = page.locator('#' + name + '-dialog');
      const progress = page.locator('#' + name + '-progress');
      const probe = await dialog.evaluateHandle((el) => {
        const events: string[] = [];
        const state: string[] = [];
        let star: Animation | undefined;
        const find = () => el.querySelector('.wisp')?.getAnimations()[0];
        for (const type of [
          'animationstart',
          'animationend',
          'animationcancel',
        ] as const) {
          el.addEventListener(type, (e) => {
            if (!(e instanceof AnimationEvent) || e.target !== el) return;
            if (e.animationName === 'night-open') state.push(type);
            if (e.animationName !== 'desk-star-flight') return;
            events.push(type);
            star ??= find();
          });
        }
        return {
          read: () => ({ events, state }),
          crossing: () => {
            const layer = el.querySelector('.gold-flight');
            const lights = Array.from(el.querySelectorAll('.gold-flight i'));
            const effect = star?.effect;
            if (!(effect instanceof KeyframeEffect)) throw Error('Missing wisp');
            const frames = effect.getKeyframes();
            return {
              same: star === find(),
              duration: effect.getTiming().duration,
              rate: star?.playbackRate,
              backdrop: getComputedStyle(el, '::backdrop').animationDuration,
              opacity: getComputedStyle(el).opacity,
              pending: el.classList.contains('boarding'),
              transparent: layer?.matches('[inert][aria-hidden="true"]:popover-open'),
              lights: lights.length,
              tails: el.querySelectorAll('.gold-tail').length,
              sparks: el.querySelectorAll('.spark').length,
              synced: lights.every((light) => {
                const a = light.getAnimations();
                return a.length === 1 && a[0]?.effect?.getTiming().duration === 1460;
              }),
              travel: frames.some(
                (f) =>
                  f.computedOffset > 0.35 &&
                  f.computedOffset < 0.65 &&
                  Number(f.opacity) > 0.9,
              ),
              start: Number(frames.at(0)?.opacity),
              end: Number(frames.at(-1)?.opacity),
            };
          },
        };
      });
      try {
        await clickVillageWindow(button);
        await expect
          .poll(() => probe.evaluate((p) => p.read()))
          .toEqual({
            events: ['animationstart'],
            state: [],
          });
        await expect(progress).toHaveText(/\S/);
        expect(await probe.evaluate((p) => p.crossing())).toEqual({
          same: true,
          duration: 1460,
          rate: 1,
          backdrop: '1.46s',
          pending: true,
          opacity: '0.004',
          transparent: true,
          lights: 20,
          sparks: 10,
          tails: 7,
          synced: true,
          travel: true,
          start: 0,
          end: 0,
        });
        gate.resolve(undefined);
        await expect(progress).toBeEmpty();
        const completed = ['animationstart', 'animationend'];
        await expect
          .poll(() => probe.evaluate((p) => p.read()))
          .toEqual({ events: completed, state: completed });
        await expect(dialog).toHaveCSS('opacity', '1');
        await expect(dialog.locator('.gold-flight')).toHaveCount(0);
        await expect(dialog).not.toHaveClass(/\bboarding\b/);
        await expect(dialog.locator(':scope > [inert]')).toHaveCount(0);
        if (name === 'atlas') {
          await expect(dialog.locator('.desk-close')).toBeFocused();
          await page.keyboard.press('Tab');
          await expect(dialog.locator('.fa-open')).toBeFocused();
        }
        await page.keyboard.press('Escape');
        await expect(button).toBeFocused();
        await button.press('Enter');
        await expect(progress).toBeEmpty();
        await expect(dialog.locator('.gold-flight')).toHaveCount(0);
        if (name === 'atlas') await expect(dialog.locator('.fa-open')).toBeFocused();
        expect(await probe.evaluate((p) => p.read().events)).toEqual(completed);
      } finally {
        gate.resolve(undefined);
        await probe.dispose();
      }
    },
  );
}

test('a failed arrival focuses Retry and recovers without a second departure', async ({
  page,
}) => {
  const gate = Promise.withResolvers<undefined>();
  await page.route(
    '**/visitor.*.txt',
    async (route) => {
      await gate.promise;
      await route.abort();
    },
    { times: 1 },
  );
  await page.goto('./');
  const dialog = page.locator('#visitor-dialog');
  const retry = dialog.locator('[data-loading] + button');
  try {
    await clickVillageWindow(page.locator('[aria-controls="visitor-dialog"]'));
    await expect(dialog.locator('.gold-flight .wisp')).toHaveCount(1);
    gate.resolve(undefined);
    await expect(retry).toBeFocused();
    await expect(dialog.locator('.gold-flight')).toHaveCount(0);
    await expect(dialog).not.toHaveClass(/\b(boarding|landing)\b/);
    await retry.press('Enter');
    await expect(page.locator('#visitor-progress')).toBeEmpty();
    await expect(retry).toBeHidden();
    await expect(dialog.locator('.desk-close')).toBeFocused();
    await expect(dialog).not.toHaveAttribute('data-window-flight');
    await expect(dialog.locator('.gold-flight')).toHaveCount(0);
  } finally {
    gate.resolve(undefined);
  }
});

test('a stylesheet arriving past the cap cannot restart a landed fairy', async ({
  page,
}) => {
  const gate = Promise.withResolvers<undefined>();
  await page.route('**/atlas.*.css', async (route) => {
    await gate.promise;
    await route.continue();
  });
  await page.goto('./');
  const dialog = page.locator('#atlas-dialog');
  const events = await dialog.evaluateHandle((el) => {
    const log: string[] = [];
    for (const type of ['animationstart', 'animationend', 'animationcancel'] as const)
      el.addEventListener(type, (e) => {
        if (e instanceof AnimationEvent && e.animationName === 'desk-star-flight')
          log.push(e.type);
      });
    return log;
  });
  try {
    await clickVillageWindow(page.locator('[aria-controls="atlas-dialog"]'));
    await expect(dialog).toHaveClass(/\bboarding\b/);
    await expect
      .poll(() => events.evaluate((e) => e.slice()))
      .toEqual(['animationstart', 'animationend']);
    await expect(dialog.locator('.gold-flight')).toHaveCount(0);
    await expect(dialog).not.toHaveClass(/\b(boarding|landing)\b/);
    await expect(page.locator('#atlas-progress')).toHaveText(/\S/);
    await expect(dialog).toHaveCSS('opacity', '1');
    gate.resolve(undefined);
    await expect(page.locator('#atlas-progress')).toBeEmpty();
    await expect(dialog).toHaveCSS('opacity', '1');
    await expect(dialog.locator('.gold-flight')).toHaveCount(0);
    expect(await events.evaluate((e) => e.slice())).toEqual([
      'animationstart',
      'animationend',
    ]);
  } finally {
    gate.resolve(undefined);
    await events.dispose();
  }
});

test.describe('coarse pointers', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 }, isMobile: true });
  for (const name of ['train', 'nursery']) {
    test(
      'cold ' + name + ' departs on tap and cancels cleanly before a delayed reveal',
      async ({ page }) => {
        const gate = Promise.withResolvers<undefined>();
        await page.route('**/' + name + '.*.css', async (route) => {
          await gate.promise;
          await route.continue();
        });
        await page.goto('./');
        const dialog = page.locator('#' + name + '-dialog');
        const button = page.locator('[aria-controls="' + name + '-dialog"]');
        try {
          await button.scrollIntoViewIfNeeded();
          const box = await button.boundingBox();
          if (!box) throw Error('Missing trigger');
          await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
          await expect(dialog).toHaveClass(/\bboarding\b/);
          await expect(dialog.locator('.gold-flight .wisp')).toHaveCount(1);
          await expect(page.locator('#' + name + '-progress')).toHaveText(/\S/);
          expect(
            await dialog.evaluate(
              (el) => getComputedStyle(el, '::backdrop').animationDuration,
            ),
          ).toBe('1.46s');
          await page.keyboard.press('Escape');
          await expect(dialog.locator('.gold-flight')).toHaveCount(0);
          await expect(dialog).not.toHaveClass(/\b(boarding|landing)\b/);
          gate.resolve(undefined);
          await button.press('Enter');
          await expect(page.locator('#' + name + '-progress')).toBeEmpty();
          await expect(page.locator('.' + name + '-field')).toBeVisible();
          await expect(dialog).not.toHaveAttribute('data-window-flight');
        } finally {
          gate.resolve(undefined);
        }
      },
    );
  }
});
