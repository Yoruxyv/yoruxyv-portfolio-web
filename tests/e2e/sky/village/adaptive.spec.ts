// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { returningTab, settledPage } from '../../entrance';
import { expect, test, type Locator } from '@playwright/test';
import { clickVillageWindow } from './village-window';

// Track the actual animation, including restarts, even when a frame is missed.
for (const name of ['train', 'wind', 'moonkeeper', 'nursery', 'visitor', 'atlas']) {
  test(
    name +
      ' keeps one cinematic flight through a delayed stylesheet and a live handoff',
    async ({ page }) => {
      const gate = Promise.withResolvers<undefined>();
      const fragment = Promise.withResolvers<undefined>();
      await page.route('**/' + name + '.*.txt', async (route) => {
        await fragment.promise;
        await route.continue();
      });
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
        const ripples: boolean[] = [];
        let star: Animation | undefined;
        const find = () => el.querySelector('.wisp')?.getAnimations()[0];
        for (const type of [
          'animationstart',
          'animationend',
          'animationcancel',
        ] as const) {
          el.addEventListener(type, (e) => {
            if (!(e instanceof AnimationEvent)) return;
            if (
              type === 'animationstart' &&
              e.animationName === 'koi-water-ring' &&
              e.target instanceof SVGGElement
            ) {
              // An animated group in a zero-size viewport can still fire events.
              const water = e.target.ownerSVGElement?.getBoundingClientRect();
              ripples.push(!!water && water.width > 0 && water.height > 0);
            }
            if (e.target !== el) return;
            if (e.animationName === 'night-open') state.push(type);
            if (e.animationName !== 'desk-star-flight') return;
            events.push(type);
            star ??= find();
          });
        }
        return {
          read: () => ({ events, state }),
          waves: () => ripples,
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
        // A late text response must not postpone or restart the drawing.
        const ink = dialog.locator('.gold-flight .afterglow');
        await expect(ink).toHaveCSS('opacity', '1');
        await expect(ink.locator('path:not([d])')).toHaveCount(0);
        await expect(progress).toHaveText(/\S/);
        const figure = ink.locator('svg').first();
        await expect(figure).toBeVisible();
        expect(
          await figure.evaluate((svg) => {
            const paths = [...svg.querySelectorAll('path')];
            return (
              paths.length > 0 &&
              paths.every((path) => path.getTotalLength() > 0) &&
              svg
                .getAnimations({ subtree: true })
                .some((a) => a.playState === 'running')
            );
          }),
        ).toBe(true);
        if (name === 'moonkeeper') {
          const strokes = ink.locator('.ripples ellipse');
          await expect(strokes).toHaveCount(18);
          expect(
            await strokes.evaluateAll((rings) =>
              rings.every((ring) => getComputedStyle(ring).stroke !== 'none'),
            ),
          ).toBe(true);
        }
        if (name === 'visitor') {
          const wings = figure.locator('.fanning g');
          await expect(wings).toHaveCount(2);
          const curves = await wings.evaluateAll((groups) =>
            groups.map((group) =>
              [...group.querySelectorAll('path')].map((path) => path.getAttribute('d')),
            ),
          );
          expect(new Set(curves[0]).size).toBe(3);
          expect(curves[1]).toEqual(curves[0]);
        }
        if (name === 'nursery') {
          const rings = figure.locator('.orbit');
          await expect(rings).toHaveCount(2);
          await expect(rings.last()).not.toHaveCSS('stroke-dasharray', 'none');
          // Both orbits turn around the origin of the centered viewBox.
          expect(
            await rings.evaluateAll((groups) =>
              groups.every((g) => {
                if (!(g instanceof SVGGElement)) return false;
                const center = g.ownerSVGElement?.getScreenCTM();
                const ring = g.getScreenCTM();
                return (
                  !!center &&
                  !!ring &&
                  Math.hypot(center.e - ring.e, center.f - ring.f) < 1
                );
              }),
            ),
          ).toBe(true);
        }
        fragment.resolve(undefined);
        await expect(progress).toBeEmpty();
        const completed = ['animationstart', 'animationend'];
        await expect
          .poll(() => probe.evaluate((p) => p.read()))
          .toEqual({ events: completed, state: completed });
        await expect(dialog).toHaveCSS('opacity', '1');
        await expect(dialog.locator('.gold-flight')).toHaveCount(0);
        if (name === 'moonkeeper')
          expect(await probe.evaluate((p) => p.waves())).toEqual([true, true]);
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
        fragment.resolve(undefined);
        gate.resolve(undefined);
        await probe.dispose();
      }
    },
  );
}

test('a late Moonkeeper paint keeps both ripples through the handoff', async ({
  page,
}) => {
  await returningTab(page);
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(60_000));
  await page.goto('./');
  // Separate the JS cleanup deadline from the compositor clock. A slow first
  // paint must neither discard the waves nor delay access to the scene.
  const pause = await page.addStyleTag({
    content:
      '#moonkeeper-dialog.landing .ripples g { animation-play-state: paused !important }',
  });
  const dialog = page.locator('#moonkeeper-dialog');
  await clickVillageWindow(page.locator('[aria-controls="moonkeeper-dialog"]'));
  await expect(dialog.locator('[data-moonkeeper]')).toHaveCount(1);
  await dialog.locator('.wisp').evaluate((wisp) => {
    const flight = wisp.getAnimations()[0];
    if (!flight) throw Error('Missing flight');
    flight.currentTime = 1360;
  });
  const waves = await dialog.evaluateHandle((el) => {
    const events: string[] = [];
    for (const type of ['animationstart', 'animationend'] as const)
      el.addEventListener(type, (event) => {
        if (event instanceof AnimationEvent && event.animationName === 'koi-water-ring')
          events.push(type);
      });
    return events;
  });
  await page.clock.fastForward(1360);
  await expect(dialog).toHaveClass(/\blanding\b/);
  await page.clock.fastForward(400);
  await expect(dialog).not.toHaveClass(/\bboarding\b/);
  await expect(dialog.locator('[data-moonkeeper]')).not.toHaveAttribute('inert');
  expect(await waves.jsonValue()).toEqual([]);
  await expect(dialog.locator('.gold-flight .ripples g')).toHaveCount(2);
  await expect(dialog.locator(':scope > [inert]')).toHaveClass('gold-flight');
  await pause.evaluate((style) => style.parentNode?.removeChild(style));
  await expect(dialog.locator('.gold-flight')).toHaveCount(0);
  await expect(dialog.locator(':scope > [inert]')).toHaveCount(0);
  expect(await waves.jsonValue()).toEqual([
    'animationstart',
    'animationstart',
    'animationend',
    'animationend',
  ]);
  await waves.dispose();
});

async function expectVisitorDetails(scene: Locator, paced: boolean) {
  const details = await scene.evaluate((root) => {
    const style = (selector: string, pseudo?: string) => {
      const node = root.querySelector(selector);
      if (!node) throw Error('Missing Visitor detail ' + selector);
      return getComputedStyle(node, pseudo);
    };
    const delay = (selector: string, pseudo?: string) => {
      const item = style(selector, pseudo);
      return item.animationName === 'visitor-enter'
        ? Math.round(parseFloat(item.animationDelay) * 1000)
        : 0;
    };
    return {
      title: delay('h2'),
      ornament: delay('h2', '::before'),
      firstBook: delay('.visitor-book'),
      nextBook: delay('.visitor-book + .visitor-book'),
      tail: delay('#mv-swish'),
      light: delay('#mv-rim'),
      eyes: Array.from(root.querySelectorAll('#mv-gaze use'), (eye) =>
        getComputedStyle(eye).getPropertyValue('--visitor-eye').trim(),
      ),
    };
  });
  expect(details).toEqual({
    title: paced ? 117 : 0,
    ornament: paced ? 136 : 0,
    firstBook: 0,
    nextBook: paced ? 340 : 0,
    tail: paced ? 1045 : 0,
    light: paced ? 1114 : 0,
    eyes: paced ? ['visitor-enter', 'visitor-enter'] : ['', ''],
  });
}

for (const [name, elapsed, touch, paced] of [
  ['early desktop', 40, false, true],
  ['desktop skip', 40, false, true],
  ['just before cutoff', 159, false, true],
  ['at cutoff', 160, false, false],
  ['late desktop', 340, false, false],
  ['small desktop', 40, false, false],
  ['touch', 40, true, false],
] as const) {
  test.describe('Visitor first paint on ' + name, () => {
    test.use({ hasTouch: touch });
    test('stages only with enough time and releases the complete room', async ({
      page,
    }) => {
      await returningTab(page);
      await page.clock.install({ time: new Date(0) });
      await page.clock.pauseAt(new Date(60_000));
      if (name === 'small desktop')
        await page.setViewportSize({ width: 800, height: 690 });
      const gate = Promise.withResolvers<undefined>();
      await page.route('**/visitor.*.txt', async (route) => {
        await gate.promise;
        await route.continue();
      });
      await page.goto('./');
      if (paced) {
        // Keep the shadow and room at the first paint until the test advances them.
        await page.addStyleTag({
          content: `#visitor-dialog.boarding:not(.landing),
            #visitor-dialog.boarding:not(.landing) .visitor-room {
              animation-play-state: paused !important;
            }`,
        });
      }
      const dialog = page.locator('#visitor-dialog');
      const button = page.locator('[aria-controls="visitor-dialog"]');
      try {
        if (touch) await button.tap();
        else await clickVillageWindow(button);
        // The JS test clock controls landing timers, not the compositor clock.
        await dialog.locator('.wisp').evaluate((wisp, time) => {
          const flight = wisp.getAnimations()[0];
          if (!flight) throw Error('Missing flight');
          flight.pause();
          flight.currentTime = time;
        }, elapsed);
      } finally {
        gate.resolve(undefined);
      }
      const scene = dialog.locator('[data-visitor]');
      const room = scene.locator('.visitor-room');
      await expect(scene).toHaveAttribute('inert', '');
      await expectVisitorDetails(scene, paced);
      const shadow = await dialog.evaluate((el) => getComputedStyle(el).boxShadow);
      const stages = await scene.evaluate((root) =>
        [
          '.visitor-room',
          '#mv-frame',
          '#mv-frame > g > g:not([class])',
          '.visitor-lantern',
          '.visitor-lights',
          '#mv-frame > g > rect:first-child',
          '#mv-frame > g > rect[fill="url(#mv-dust)"]',
          '.visitor-glass',
          '.visitor-field',
          '#mv-kitten',
          '#mv-head',
          '#mv-muzzle',
          '#mv-gaze',
        ].map((selector) => {
          const node = root.querySelector(selector);
          if (!node) throw Error('Missing ' + selector);
          const style = getComputedStyle(node);
          const index = style.animationName.split(', ').indexOf('visitor-enter');
          return index < 0
            ? 0
            : Math.round(
                parseFloat(style.animationDelay.split(', ')[index] ?? '') * 1000,
              );
        }),
      );
      if (paced) {
        expect(stages).toEqual([
          154, 210, 294, 582, 624, 355, 537, 669, 833, 918, 1012, 1083, 1129,
        ]);
        await expect(dialog).toHaveCSS('animation-name', 'visitor-shadow');
        await expect(dialog).toHaveCSS('animation-delay', '0.175s');
        await expect(room).toHaveCSS('will-change', 'auto');
        await expect(room).toHaveCSS('animation-name', 'visitor-enter, visitor-layer');
        await expect(room).toHaveCSS('animation-delay', '0.154s, 0.872s');
        await expect(room).toHaveCSS('transform', 'none');
        if (name === 'early desktop') {
          await room.evaluate((el) => {
            for (const animation of el.getAnimations()) animation.currentTime = 888;
          });
          await expect(room).not.toHaveCSS('transform', 'none');
          await expect(room).toBeVisible();
        }
      } else {
        expect(stages).toEqual([0, 0, 0, 277, 277, 0, 0, 277, 562, 0, 0, 0, 0]);
        await expect(dialog).toHaveCSS('animation-name', 'none');
        await expect(room).toHaveCSS('will-change', 'transform');
      }
      if (name === 'desktop skip') {
        // A keyboard skip can happen before any of these paints.
        await page.keyboard.press('ArrowRight');
        await expect(dialog.locator('.gold-flight')).toHaveCount(0);
      } else {
        if (name === 'just before cutoff') {
          // The last eye detail inherits its animation name through <use>.
          // Measure the definition's hold against the full mount window.
          const hold = await scene.locator('#mv-spot').evaluate((spot) => {
            const style = getComputedStyle(spot);
            return Math.round(
              (parseFloat(style.animationDelay) + parseFloat(style.animationDuration)) *
                1000,
            );
          });
          expect(hold).toBe(1197);
          expect(160 + hold).toBeLessThan(1360);
          // Put the star on time so the late-frame allowance cannot mask early landing.
          await dialog.locator('.wisp').evaluate((wisp) => {
            const flight = wisp.getAnimations()[0];
            if (!flight) throw Error('Missing flight');
            flight.currentTime = 1360;
          });
          await page.clock.runFor(1359);
          await expect(dialog).not.toHaveClass(/\blanding\b/);
          await page.clock.runFor(1);
          await expect(dialog).toHaveClass(/\blanding\b/);
          await expect(dialog).toHaveCSS('animation-duration', '0.31s');
          await page.clock.runFor(70);
        } else await page.clock.runFor(1430);
        await expect(dialog).toHaveClass(/\blanding\b/);
        await expect(room).toHaveCSS('will-change', 'transform');
        await expect(room).toHaveCSS('transform', 'none');
        await expect(dialog).toHaveCSS('animation-name', 'night-open');
        await page.clock.runFor(400);
      }
      await expect(scene).not.toHaveAttribute('inert');
      await expectVisitorDetails(scene, false);
      await expect(room).toHaveCSS('will-change', 'auto');
      await expect(room).toHaveCSS('transform', 'none');
      await expect(room).toHaveCSS('animation-name', 'none');
      await expect(dialog).not.toHaveCSS('box-shadow', 'none');
      if (paced) await expect(dialog).not.toHaveCSS('box-shadow', shadow);
      else await expect(dialog).toHaveCSS('box-shadow', shadow);
      await expect(scene.locator('#mv-gaze')).toBeVisible();
      const glass = room.locator('.visitor-glass');
      await expect(glass).toBeVisible();
      expect(
        await glass.evaluate((node) => {
          if (!(node instanceof SVGPathElement)) throw Error('Missing glass');
          const { x, y, width, height } = node.getBBox();
          return [
            node.parentElement?.getAttribute('clip-path'),
            node.getAttribute('fill'),
            x,
            y,
            width,
            height,
          ];
        }),
      ).toEqual(['url(#mv-arch)', 'url(#mv-glass)', -475, -642, 950, 642]);
      await expect(scene.locator('.visitor-lights')).toBeVisible();
      await expect(scene.locator('.visitor-field')).toHaveCSS('animation-name', 'none');
      await page.clock.resume();
      await page.keyboard.press('Escape');
      await expect(scene).toHaveCount(0);
      await expect(button).toBeFocused();
    });
  });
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

test('a late Atlas stylesheet joins the waiting book without restarting the fairy', async ({
  page,
}) => {
  const gate = Promise.withResolvers<undefined>();
  const fragment = Promise.withResolvers<undefined>();
  await page.route('**/atlas.*.txt', async (route) => {
    await fragment.promise;
    await route.continue();
  });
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
    const book = dialog.locator('.gold-flight .afterglow');
    await expect(book).toHaveCSS('opacity', '1');
    await expect(book.locator('.ash').first()).toBeVisible();
    await expect(book.locator('.pages')).toBeHidden();
    await expect(dialog).toHaveClass(/\bboarding\b/);
    await expect(dialog).not.toHaveClass(/\blanding\b/);
    await expect(page.locator('#atlas-progress')).toHaveText(/\S/);
    await expect(dialog).toHaveCSS('opacity', '0.004');
    gate.resolve(undefined);
    await expect(book.locator('.pages')).toBeVisible();
    await expect(book.locator('.pages')).toHaveCSS('opacity', '1');
    await expect(dialog).toHaveClass(/\bboarding\b/);
    fragment.resolve(undefined);
    await expect(page.locator('#atlas-progress')).toBeEmpty();
    await expect(dialog).toHaveClass(/\blanding\b/);
    await expect(dialog).not.toHaveClass(/\bboarding\b/);
    await expect(dialog).toHaveCSS('opacity', '1');
    await expect(dialog.locator('.gold-flight')).toHaveCount(0);
    expect(await events.evaluate((e) => e.slice())).toEqual([
      'animationstart',
      'animationend',
    ]);
  } finally {
    fragment.resolve(undefined);
    gate.resolve(undefined);
    await events.dispose();
  }
});

test('an interrupted koi can use the loaded stylesheet on a fresh first flight', async ({
  page,
}) => {
  await returningTab(page);
  const fragment = Promise.withResolvers<undefined>();
  await page.route('**/moonkeeper.*.txt', async (route) => {
    await fragment.promise;
    await route.continue();
  });
  const button = page.locator('[aria-controls="moonkeeper-dialog"]');
  const dialog = page.locator('#moonkeeper-dialog');
  const layer = dialog.locator('.gold-flight');
  try {
    await page.goto('./');
    for (const first of [true, false]) {
      await clickVillageWindow(button);
      await expect(layer.locator('.tail path[d]')).toHaveCount(2);
      await expect(layer.locator('path:not([d])')).toHaveCount(0);
      await expect(dialog.locator('[data-loading]')).toHaveText(/\S/);
      const offset = await layer.evaluate((el) =>
        getComputedStyle(el).getPropertyValue('--ink-lag'),
      );
      expect(offset.endsWith('ms')).toBe(first);
      if (first) {
        await page.keyboard.press('Escape');
        await expect(layer).toHaveCount(0);
        await expect(button).toBeFocused();
      }
    }
    fragment.resolve(undefined);
    await expect(layer).toHaveCount(0);
    await expect(dialog.locator('[data-moonkeeper]')).toHaveCount(1);
    await expect(dialog.locator('[data-loading]')).toBeEmpty();
    await expect(
      page.locator('link[href*="/moonkeeper."][rel="stylesheet"]'),
    ).toHaveCount(1);
  } finally {
    fragment.resolve(undefined);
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
        await settledPage(page);
        const dialog = page.locator('#' + name + '-dialog');
        const button = page.locator('[aria-controls="' + name + '-dialog"]');
        try {
          await button.scrollIntoViewIfNeeded();
          const box = await button.boundingBox();
          if (!box) throw Error('Missing trigger');
          await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
          await expect(dialog).toHaveClass(/\bboarding\b/);
          await expect(dialog.locator('.gold-flight .wisp')).toHaveCount(1);
          // Keep the miniature out of the touch lift, then uncover it before
          // the bloom even if its stylesheet has not arrived.
          const drawing = dialog.locator('.gold-flight .farewell');
          await expect(drawing).toHaveCSS('visibility', 'hidden');
          await expect(drawing).toHaveCSS('visibility', 'visible');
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
