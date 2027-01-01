// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { returningTab, settledPage } from '../../entrance';
import { clickVillageWindow } from '../village/village-window';

const opener = '[aria-controls="visitor-dialog"]';
const field = '.visitor-field';
const motion = '.visitor-motion';
const face = '#mv-head';

test('a completed pointer flight earns the room layer on an eligible Enter return', async ({
  page,
}) => {
  await returningTab(page);
  const gate = Promise.withResolvers<undefined>();
  await page.route('**/visitor.*.txt', async (route) => {
    await gate.promise;
    await route.continue();
  });
  await page.goto('./');
  const trigger = page.locator(opener);
  const dialog = page.locator('#visitor-dialog');
  const room = dialog.locator('.visitor-room');
  const eligible = await page.evaluate(
    () =>
      matchMedia(
        '(hover: hover) and (pointer: fine) and (not (any-pointer: coarse)) and (width > 800px) and (height >= 500px) and (resolution <= 1.25dppx)',
      ).matches,
  );
  try {
    await clickVillageWindow(trigger);
    // Fix the admission age even on slower engines. Leave the bounded reveal
    // and the actual Escape and Enter events under application control.
    await dialog.locator('.wisp').evaluate((wisp) => {
      const flight = wisp.getAnimations()[0];
      if (!flight) throw Error('Missing Visitor flight');
      flight.pause();
      flight.currentTime = 40;
    });
  } finally {
    gate.resolve(undefined);
  }
  await expect(room).toBeVisible();
  await expect(dialog).not.toHaveClass(/\bboarding\b/);
  await expect(dialog).toHaveAttribute('data-window-flight', 'journey');
  if (eligible)
    await expect(dialog.locator('[data-visitor]')).toHaveAttribute('data-paced', '2');
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(room).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(room).toBeVisible();
  await expect(room).toHaveCSS('will-change', eligible ? 'transform' : 'auto');
  await expect(dialog.locator('.desk-close')).toBeFocused();
  await expect(dialog).not.toHaveAttribute('data-window-flight');
  await expect(dialog.locator('.gold-flight,[data-paced]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(room).toHaveCount(0);
});

test('a keyboard first visit keeps ordinary keyboard and pointer returns', async ({
  page,
}) => {
  await returningTab(page);
  await page.goto('./');
  const trigger = page.locator(opener);
  const dialog = page.locator('#visitor-dialog');
  const room = dialog.locator('.visitor-room');
  for (const input of ['Enter', 'Space', 'mouse']) {
    if (input === 'mouse') await clickVillageWindow(trigger);
    else await trigger.press(input);
    await expect(room).toBeVisible();
    await expect(dialog.locator('.desk-close')).toBeFocused();
    await expect(room).toHaveCSS('will-change', 'auto');
    await expect(dialog.locator('.gold-flight,[data-paced]')).toHaveCount(0);
    if (input === 'mouse')
      await expect(dialog).toHaveAttribute('data-window-flight', '');
    else await expect(dialog).not.toHaveAttribute('data-window-flight');
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await expect(room).toHaveCount(0);
  }
});

for (const [path, title, pet] of [
  ['./', 'The Midnight Visitor', 'The kitten leans'],
  ['./id/', 'Tamu Tengah Malam', 'Anak kucing memejamkan'],
  ['./zh/', '午夜访客', '小猫闭上眼睛'],
] as const) {
  test(
    'a still, keyboard accessible visitor loads alone at ' + path,
    async ({ page }) => {
      const requests: string[] = [];
      page.on('request', (r) => {
        if (/\/(?:visitor|experience|nursery)\./.test(r.url())) requests.push(r.url());
      });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(path, { waitUntil: 'networkidle' });
      const window = page.locator(opener);
      for (const width of [320, 390, 430, 768, 801, 1280]) {
        await page.setViewportSize({ width, height: 860 });
        await window.hover();
        await expect(page.locator('.painting-credit')).toBeVisible();
      }
      await window.focus();
      expect(requests).toEqual([]);
      await window.press('Enter');
      const dialog = page.getByRole('dialog', { name: title });
      await expect(dialog.getByRole('heading', { name: title })).toBeVisible();
      await expect(dialog.locator('.visitor-tale span:first-child')).toBeVisible();
      await expect(dialog.locator(face)).toHaveAttribute('transform', /translate/);
      await expect(dialog.locator(motion)).toBeHidden();
      await expect(dialog.locator('.desk-close')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(dialog.getByRole('application')).toBeFocused();
      await expect(dialog.locator('.visitor-hint span:last-child')).toBeVisible();
      const before = await page.locator('#mv-moth').getAttribute('transform');
      await page.keyboard.press('ArrowLeft');
      await expect(page.locator('#mv-moth')).not.toHaveAttribute(
        'transform',
        before ?? '',
      );
      await expect(page.locator('#mv-pad1')).toHaveAttribute('opacity', '1');
      await page.keyboard.press('Enter');
      await expect(dialog.locator('[data-pet]')).toContainText(pet);
      await expect(page.locator('#mv-blink')).toHaveAttribute('opacity', '1');
      await expect(dialog.locator('.visitor-tale .pet')).toBeVisible();
      expect(
        await dialog.evaluate((el) => el.getAnimations({ subtree: true }).length),
      ).toBe(0);
      if (path === './')
        expect(
          (await new AxeBuilder({ page }).include('#visitor-dialog').analyze())
            .violations,
        ).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(window).toBeFocused();
      await expect(page.locator(field)).toHaveCount(0);
      await window.press('Enter');
      await expect(page.locator(field)).toBeVisible();
      await expect(page.locator('#mv-blink')).toHaveAttribute('opacity', '0');
      expect(requests.filter((url) => url.includes('/nursery.'))).toEqual([]);
      expect(requests.map((url) => url.split('.').at(-1)).sort()).toEqual([
        'css',
        'js',
        'js',
        'txt',
      ]);
    },
  );
}

test('the window tracks its own bounds and dismisses on the backdrop', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('./');
  await page.locator(opener).press('Enter');
  const dialog = page.locator('#visitor-dialog');
  const stage = dialog.locator(field);
  await expect(stage).toBeVisible();
  const box = await dialog.boundingBox();
  if (!box) throw new Error('Window unavailable');
  expect(box.width).toBeLessThan(1200);
  expect(box.height).toBeLessThan(850);

  // Only the dialog changes width. A viewport resize listener would miss this.
  await dialog.evaluate((el) => {
    el.style.width = '490px';
  });
  await expect
    .poll(() =>
      stage.evaluate((el) => {
        const art = el.querySelector('svg')?.viewBox.baseVal;
        return art
          ? Math.abs(art.width / art.height - el.clientWidth / el.clientHeight)
          : 1;
      }),
    )
    .toBeLessThan(0.001);
  await expect(dialog.locator('.visitor-room')).toHaveAttribute('data-compact', '');
  const area = await stage.boundingBox();
  if (!area) throw new Error('Missing scene');
  const x = area.x + area.width * 0.3,
    y = area.y + area.height * 0.27;
  await page.mouse.click(x, y);
  await expect
    .poll(() =>
      page.locator('#mv-moth').evaluate(
        (moth, point) => {
          const matrix = moth instanceof SVGGraphicsElement && moth.getScreenCTM();
          return matrix ? Math.hypot(matrix.e - point.x, matrix.f - point.y) : Infinity;
        },
        { x, y },
      ),
    )
    .toBeLessThan(5);
  await page.mouse.click(4, 450);
  await expect(page.locator(opener)).toBeFocused();
  await expect(stage).toHaveCount(0);
});

test('still poses and descriptions respond without an animation frame', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(60_000));
  await page.goto('./');
  await page.locator(opener).press('Enter');
  const stage = page.locator(field);
  await expect(stage).toBeVisible();
  const box = await stage.boundingBox();
  if (!box) throw new Error('Missing scene');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 4);
  const status = page.locator('#visitor-dialog [role=status][data-pet]');
  await expect(status).toContainText('A white paw');
  await stage.press('Enter');
  await expect(status).toContainText('The kitten leans');
  await expect(stage.locator('#mv-blink')).toHaveAttribute('opacity', '1');
  await expect(page.locator('.visitor-tale .pet')).toBeVisible();
});

test('the story follows play, a slow blink and sleep without moving the sill', async ({
  page,
}) => {
  // Drive the actual animation clock, including the cat's quiet interval.
  await returningTab(page);
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(60_000));
  await page.setViewportSize({ width: 320, height: 560 });
  await page.goto('./');
  await page.locator(opener).press('Enter');
  const stage = page.locator(field);
  await expect(stage).toBeVisible();
  const before = await stage.boundingBox();
  await stage.press('Space');
  await page.clock.runFor(800);
  await expect(page.locator('.visitor-tale .bat')).toHaveCSS('opacity', '1');
  await stage.press('Enter');
  // The pet spring briefly overshoots closed. All three upper lid coordinates
  // must cross zero together, without emitting an invalid double minus.
  await page.clock.runFor(144);
  await expect(stage.locator('#mv-lid')).toHaveAttribute(
    'd',
    /C-31 [\d.]+ 15 [\d.]+ 30 [\d.]+Q36 -/,
  );
  await page.clock.runFor(356);
  await expect(page.locator('.visitor-tale .pet')).toHaveCSS('opacity', '1');
  await page.clock.runFor(5500);
  await expect(page.locator('.visitor-tale .doze')).toHaveCSS('opacity', '1');
  expect(await stage.boundingBox()).toEqual(before);
  await stage.press('ArrowRight');
  await page.clock.runFor(100);
  await expect(page.locator('.visitor-tale .doze')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator(opener)).toBeFocused();
});

test('a failed common import and a tampered window are recoverable', async ({
  page,
}) => {
  await page.route('**/experience.*.js', (r) => r.abort(), { times: 1 });

  await page.goto('./');
  await settledPage(page);
  await page.locator(opener).press('Enter');
  const retry = page.locator('#visitor-dialog [data-retry]');
  for (let i = 0; i < 2; i++) {
    await expect(retry).toBeFocused();
    await expect(page.locator('#tampered, [data-visitor]')).toHaveCount(0);
    if (i === 0)
      await page.route(
        '**/visitor.*.txt',
        (r) =>
          r.fulfill({ contentType: 'text/plain', body: '<div id="tampered"></div>' }),
        { times: 1 },
      );
    await retry.press('Enter');
  }
  await expect(page.locator(face)).toHaveAttribute('transform', /translate/);
  await page.keyboard.press('Escape');
  await expect(page.locator(opener)).toBeFocused();
});

test('a cancelled visitor cannot take focus or mount over the Nursery', async ({
  page,
}) => {
  const pending = Promise.withResolvers<undefined>();
  await page.route(
    '**/visitor.*.txt',
    async (r) => {
      await pending.promise;
      await r.continue();
    },
    { times: 1 },
  );
  await page.goto('./');
  await settledPage(page);
  const sent = page.waitForRequest('**/visitor.*.txt');
  await page.locator(opener).press('Enter');
  await sent;
  await page.keyboard.press('Escape');
  await page.locator('[aria-controls="nursery-dialog"]').press('Enter');
  await expect(page.locator('.nursery-field')).toBeVisible();
  pending.resolve(undefined);
  await page.waitForLoadState('networkidle');
  await expect(page.locator('.nursery-close')).toBeFocused();
  await expect(page.locator(field)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.locator(opener).press('Enter');
  await expect(page.locator(field)).toBeVisible();
});

test.describe('touch and lifecycle', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 786 } });
  test('the kitten responds to touch and rests while paused', async ({ page }) => {
    await page.goto('./');
    await settledPage(page);
    // The painted window moves with the sky. Hit-test the current center and
    // send a real touch without waiting for the parallax to stop in WebKit.
    const trigger = page.locator(opener);
    await expect(trigger).toBeVisible();
    await expect(trigger).toBeEnabled();
    const point = await trigger.evaluate((button) => {
      const rect = button.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      return { x, y, hit: button.contains(document.elementFromPoint(x, y)) };
    });
    expect(point.hit).toBe(true);
    await page.touchscreen.tap(point.x, point.y);
    const status = page.locator('[data-pet]');
    await expect(status).toContainText('moth hovers');
    const area = await page.locator(field).boundingBox();
    if (!area) throw new Error('Missing mobile scene');
    expect(area.height).toBeGreaterThan(470);
    await page
      .locator(field)
      .tap({ position: { x: area.width * 0.75, y: area.height * 0.19 } });
    await expect(status).toContainText('stretches');
    await page.locator(motion).tap();
    await expect(page.locator(motion)).toHaveAccessibleName('Resume animation');
    await page
      .locator(field)
      .tap({ position: { x: area.width * 0.88, y: area.height * 0.75 } });
    await expect(status).toContainText('white paw');
    await page.locator(motion).tap();
    const head = page.locator(face);
    const previous = await head.getAttribute('transform');
    await expect(head).not.toHaveAttribute('transform', previous ?? '');
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })),
    );
    await expect(page.locator('#visitor-dialog')).toHaveAttribute('data-paused', '');
    const pose = await head.getAttribute('transform');
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              resolve();
            }),
          ),
        ),
    );
    expect(await head.getAttribute('transform')).toBe(pose);
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
    );
    await expect(head).not.toHaveAttribute('transform', pose ?? '');
    await page.locator('.visitor-close').tap();
    await expect(page.locator(field)).toHaveCount(0);
    await expect(page.locator(opener)).toBeFocused();
  });
});
