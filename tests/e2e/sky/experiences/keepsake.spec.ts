// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Phase 9D study, 28 December 2026.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { returningTab, settledPage } from '../../entrance';
import { clickVillageWindow } from '../village/village-window';

const key = 'hans-valerie:atlas:v1';
const card = '.sky-leaf';
const read = (page: Page) => page.evaluate((k) => localStorage.getItem(k), key);
const open = async (page: Page, name: string) => {
  await page.locator('[aria-controls="' + name + '-dialog"]').press('Enter');
  await expect(page.locator('#' + name + '-dialog [data-loading]')).toBeHidden();
  await expect(page.locator('#' + name + '-dialog')).toBeVisible();
};
const exit = async (page: Page) => {
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
};
const ring = async (page: Page) => {
  await open(page, 'wind');
  await page.locator('.wind-field button').first().press('w');
};
async function reset(page: Page) {
  await open(page, 'atlas');
  await page.locator('.fa-open').click();
  await page.locator('.fa-index').click();
  await page.locator('.fa-reset').click();
  await page.locator('.fa-erase').click();
  await page.locator('.fa-back').click();
  await exit(page);
}
test.use({ reducedMotion: 'reduce', hasTouch: true });

test('new bell alone loads the notice after exit, never reads the book or repeats after refresh', async ({
  page,
}) => {
  const requested: string[] = [];
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    if (/\/(keepsake|atlas|chimes)\./.test(path) || /\.(wav|mp3|ogg)$/i.test(path)) {
      requested.push(path);
    }
  });
  await page.goto('./');
  await ring(page);
  expect(await read(page)).toBe('0010000000000000');
  await expect(page.locator(card)).toHaveCount(0);
  expect(requested).toEqual([]);
  await exit(page);
  const notice = page.locator(card);
  await expect(notice).toBeVisible();
  await expect(notice.locator('strong')).toHaveText('What the Wind Kept');
  expect(requested).toHaveLength(1);
  expect(requested[0]).toMatch(/keepsake\./);
  await expect(
    page.getByRole('status').filter({
      hasText: 'New memory discovered. What the Wind Kept. Celestial Atlas',
    }),
  ).toHaveCount(1);
  await expect(page.locator('[aria-controls="wind-dialog"]')).toBeFocused();
  expect(
    await notice.evaluate((el) => el.getAnimations({ subtree: true }).length),
  ).toBe(0);
  const axe = await new AxeBuilder({ page }).include(card).analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  await notice.getByRole('button', { name: 'Dismiss memory' }).focus();
  await page.keyboard.press('Enter');
  await expect(notice).toHaveCount(0);
  await expect(page.locator('[aria-controls="wind-dialog"]')).toBeFocused();
  await expect(page.locator('#belfry')).toHaveAttribute('data-unread', '');
  await page.reload();
  await ring(page);
  await exit(page);
  await page.waitForTimeout(650);
  await expect(notice).toHaveCount(0);
  expect(requested).toHaveLength(1);
  await reset(page);
  expect(await read(page)).toBeNull();
  await ring(page);
  await exit(page);
  await expect(notice).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(notice).toHaveCount(0);
});

test('one completed spiral queues two pages, one at a time, and a reset cancels unread work', async ({
  page,
}) => {
  await page.goto('./');
  await open(page, 'nursery');
  const box = await page.locator('.nursery-field').boundingBox();
  if (!box) throw Error('Missing drawing area');
  for (let i = 0; i < 15; i++) {
    const a = (i * Math.PI) / 10;
    await page.mouse.move(
      box.x + box.width * (0.5 + 0.09 * Math.cos(a)),
      box.y + box.height * (0.53 + 0.19 * Math.sin(a)),
    );
    if (!i) await page.mouse.down();
  }
  await page.mouse.up();
  await expect(page.locator('[data-creation]')).toHaveAttribute(
    'data-creation',
    'nebula',
  );
  expect(await read(page)).toBeNull();
  await page.locator('.nursery-release').click();
  const notice = page.locator(card);
  await expect(notice.locator('strong')).toHaveText('A Star of Your Own');
  expect(await read(page)).toBe('1000010000000000');
  await expect(notice).toHaveCount(1);
  await notice.locator('button').tap();
  await expect(notice.locator('strong')).toHaveText('Where Starlight Turns');
  await expect(notice).toBeVisible();
  await expect(notice).toHaveCount(1);
  await reset(page);
  await expect(notice).toHaveCount(0);
  expect(await read(page)).toBeNull();
});

test('denied writes preserve temporary progress, reset recovers storage and a new language keeps its own copy', async ({
  page,
}) => {
  await page.goto('./id/');
  await page.evaluate(() => {
    const original = Object.getOwnPropertyDescriptor(Storage.prototype, 'setItem');
    if (!original) throw Error('Missing storage method');
    Storage.prototype.setItem = () => {
      throw Error('denied');
    };
    window.addEventListener(
      'restore-store',
      () => {
        Object.defineProperty(Storage.prototype, 'setItem', original);
      },
      { once: true },
    );
  });
  await ring(page);
  await exit(page);
  const notice = page.locator(card);
  await expect(notice.locator('strong')).toHaveText('Simpanan Angin');
  await expect(notice.locator('small')).toHaveText('Kenangan baru ditemukan');
  expect(await read(page)).toBeNull();
  await notice.locator('button').tap();
  await page.evaluate(() => {
    window.dispatchEvent(new Event('restore-store'));
  });
  await reset(page);
  await open(page, 'visitor');
  const field = page.locator('.visitor-field');
  for (let i = 0; i < 4; i++) await field.press('Enter');
  await expect(notice).toHaveCount(0);
  await exit(page);
  await expect(notice.locator('strong')).toHaveText('Kedipan Lembut');
  expect((await read(page))?.[3]).toBe('1');
  await page.goto('./zh/');
  await open(page, 'moonkeeper');
  const lake = page.locator('.moonkeeper-field');
  await lake.press('Space');
  await lake.press('Enter');
  await exit(page);
  await expect(notice.locator('strong')).toHaveText('水中月');
  await expect(notice.locator('small')).toHaveText('发现新记忆');
  expect((await read(page))?.[1]).toBe('1');
});

test('blocked notification import leaves progress and the book functional', async ({
  page,
}) => {
  await page.route('**/keepsake.*.js', (route) => route.abort());
  await page.goto('./');
  const failed = page.waitForEvent('requestfailed', (r) =>
    r.url().includes('/keepsake.'),
  );
  await ring(page);
  await exit(page);
  await failed;
  await expect(page.locator(card)).toHaveCount(0);
  await expect(page.locator('#belfry')).toHaveAttribute('data-unread', '');
  await open(page, 'atlas');
  await page.locator('.fa-open').click();
  await page.locator('.fa-index').click();
  await page.locator('[data-icon=bell]').click();
  await expect(page.locator('.fa-status')).toHaveText('Newly remembered');
  await expect(page.locator('#belfry')).not.toHaveAttribute('data-unread');
  expect((await read(page))?.[2]).toBe('2');
});

test('another fairy hides an active notice, then the original time resumes without stealing focus', async ({
  page,
}) => {
  await returningTab(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./');
  await ring(page);
  await exit(page);
  const notice = page.locator(card);
  await expect(notice).toBeVisible();
  const opener = page.locator('[aria-controls="visitor-dialog"]');
  await clickVillageWindow(opener);
  await expect(page.locator('#visitor-dialog .gold-flight')).toHaveCount(1);
  await expect(notice).toBeHidden();
  await expect(page.locator('#visitor-dialog .gold-flight')).toHaveCount(0);
  await expect(notice).toBeHidden();
  await exit(page);
  await expect(notice).toBeVisible();
  await expect(opener).toBeFocused();
  await expect(notice).toHaveCount(0, { timeout: 8500 });
  await expect(opener).toBeFocused();
});

test('every lower sky page celebrates its final step without stealing the cue', async ({
  page,
}) => {
  await page.goto('./');
  await settledPage(page);
  await page.locator('.nav a[href="#contributions"]').click();
  const cue = page.locator('.sky-whisper');
  await expect(cue).toHaveAccessibleName('Invite a celestial visitor');
  await page.keyboard.press('Tab');
  await expect(cue).toBeFocused();
  const notice = page.locator(card);
  const celebrate = async (title: string, target = cue) => {
    await expect(notice.locator('strong')).toHaveText(title);
    await expect(target).toBeFocused();
    await notice.locator('button').click();
    await expect(notice).toHaveCount(0);
    await expect(target).toBeFocused();
  };
  const visitors = [
    [/Turn the wandering planet/, 'Three Golden Orbits'],
    [/Unfold a letter/, 'A Wish Sent Home'],
    [/Catch the golden comet/, 'A Sunflower in Flight'],
    [/sky ray/, 'A Constellation Takes Flight'],
    [/kite string/, 'The Shape of Wind'],
    [/lantern jelly/, 'A Pearl of Light'],
  ] as const;
  for (const [index, [action, title]] of visitors.entries()) {
    await page.keyboard.press(index ? 'ArrowRight' : 'Enter');
    await expect(cue).toHaveAccessibleName(action);
    await page.keyboard.press('Space');
    if (index === 1) {
      await expect(cue).toHaveAccessibleName(/Fold and send/);
      expect((await read(page))?.[9]).toBe('0');
      await expect(notice).toHaveCount(0);
      await page.keyboard.press('Space');
    }
    await celebrate(title);
  }
  await page.keyboard.press('Escape');
  await page.keyboard.press('Alt+Shift+s');
  for (const [title, label] of [
    ['The Last Swallow', /Launch a shooting star/],
    ['An Answer in Gold', /Wake the blue star/],
  ] as const) {
    const target = page.getByRole('button', { name: label });
    await expect(target).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator(':focus')).toHaveAccessibleName(
      /Return the golden feather|Answer the golden star/,
    );
    await expect(notice).toHaveCount(0);
    await page.keyboard.press('Space');
    await celebrate(title, target);
    await page.keyboard.press('ArrowRight');
  }
  expect((await read(page))?.slice(6, 14)).toBe('11111111');
});

test('the completed fourth coast remains interactive until exit', async ({ page }) => {
  await page.goto('./');
  await open(page, 'train');
  const glass = page.locator('.train-field');
  for (const direction of [
    'Enter',
    'ArrowDown',
    'ArrowUp',
    'ArrowDown',
    'ArrowRight',
  ]) {
    await glass.press(direction);
    if (direction !== 'Enter') await glass.press('Space');
  }
  await expect(page.locator(card)).toHaveCount(0);
  expect((await read(page))?.[4]).toBe('1');
  await glass.press('Escape');
  await expect(page.locator('#train-dialog')).toBeVisible();
  await expect(page.locator(card)).toHaveCount(0);
  await exit(page);
  await expect(page.locator(card + ' strong')).toHaveText('The Sea Between Stops');
});

const almost = '220222222222223f';
const all = '221222222222223f';
async function prepareLast(page: Page) {
  await page.evaluate(
    ([name, value]) => {
      localStorage.setItem(name, value);
    },
    [key, almost] as const,
  );
}

test('the final bell queues a single golden ending, stays quiet after reload and rearms after reset', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (r) => {
    if (/\/(keepsake|gathering|chimes)\./.test(r.url())) requests.push(r.url());
  });
  await page.goto('./');
  const finish = async () => {
    await prepareLast(page);
    await ring(page);
    expect(await read(page)).toBe(all);
    await exit(page);
    await expect(page.locator(card + ' strong')).toHaveText('What the Wind Kept');
    await page.keyboard.press('Escape');
    await expect(page.locator(card + '.complete')).toBeVisible();
  };
  await finish();
  const title = 'Until the Last Light';
  const description = 'You found every little thing the night was keeping.';
  const notice = page.locator(card);
  await expect(notice).toHaveCount(1);
  await expect(notice.locator('strong')).toHaveText(title);
  await expect(notice.locator('footer')).toHaveText(description);
  await expect(page.getByRole('status').filter({ hasText: description })).toHaveCount(
    1,
  );
  await expect(page.locator('[aria-controls="wind-dialog"]')).toBeFocused();
  expect((await new AxeBuilder({ page }).include(card).analyze()).violations).toEqual(
    [],
  );
  await notice.locator('button').focus();
  await page.keyboard.press('Enter');
  await expect(notice).toHaveCount(0);
  await expect(page.locator('[aria-controls="wind-dialog"]')).toBeFocused();
  expect(requests.map((url) => url.split('/').at(-1)?.split('.')[0])).toEqual([
    'keepsake',
    'gathering',
  ]);
  requests.length = 0;
  await page.reload();
  await ring(page);
  await exit(page);
  await page.waitForTimeout(650);
  expect(requests).toEqual([]);
  await expect(notice).toHaveCount(0);
  await reset(page);
  expect(await read(page)).toBeNull();
  await finish();
  await reset(page);
  await expect(notice).toHaveCount(0);
  expect(await read(page)).toBeNull();
});

test('reset during the final ordinary notice cancels the pending achievement', async ({
  page,
}) => {
  await page.goto('./');
  await prepareLast(page);
  await ring(page);
  await exit(page);
  await expect(page.locator(card + ' strong')).toHaveText('What the Wind Kept');
  await reset(page);
  await page.waitForTimeout(700);
  await expect(page.locator(card)).toHaveCount(0);
  expect(await read(page)).toBeNull();
});

test('a missing illustration stylesheet fails closed without losing the completed record', async ({
  page,
}) => {
  await page.route('**/gathering.*.css', (route) => route.abort());
  await page.goto('./');
  await prepareLast(page);
  const failed = page.waitForEvent('requestfailed', (r) =>
    r.url().includes('/gathering.'),
  );
  await ring(page);
  await exit(page);
  await failed;
  await expect(page.locator(card)).toHaveCount(0);
  expect(await read(page)).toBe(all);
  await expect(page.locator('#belfry')).toHaveAttribute('data-unread', '');
});

for (const mute of [true, false]) {
  test(
    mute
      ? 'the active sound device is reused, and mute before the ending prevents new strikes'
      : 'the golden ending plays once on the original session after the wind device closes',
    async ({ page }) => {
      test.skip(
        !(await page.evaluate(() => typeof AudioContext === 'function')),
        'Web Audio unavailable',
      );
      await page.addInitScript(() => {
        const original = window.AudioContext;
        window.AudioContext = class extends original {
          readonly session: string;
          constructor(opts?: AudioContextOptions) {
            super(opts);
            const data = document.documentElement.dataset;
            this.session = String(Number(data.devices ?? 0) + 1);
            data.devices = this.session;
          }
          override createOscillator() {
            const data = document.documentElement.dataset;
            data.bells = String(Number(data.bells ?? 0) + 1);
            data.voices = (data.voices ?? '') + this.session;
            return super.createOscillator();
          }
        };
      });
      await page.goto('./');
      const html = page.locator('html');
      const listen = page.locator('#listen');
      await prepareLast(page);
      await listen.press('Space');
      await expect(listen).toHaveAttribute('aria-pressed', 'true');
      await expect(html).toHaveAttribute('data-devices', '1');
      await ring(page);
      // Wind defers its independent device to the frame after the bell paints.
      // Observe that start before testing the notification's device ownership.
      await expect(html).toHaveAttribute('data-devices', '2');
      const devices = await html.getAttribute('data-devices');
      await expect(html).not.toHaveAttribute('data-bells', /.+/);
      await exit(page);
      await expect(page.locator(card)).toBeVisible();
      await expect(html).toHaveAttribute('data-bells', '18');
      expect(await html.getAttribute('data-devices')).toBe(devices);
      await expect(html).toHaveAttribute('data-voices', '1'.repeat(18));
      if (mute) {
        await listen.press('Space');
        await expect(listen).toHaveAttribute('aria-pressed', 'false');
      }
      await page.keyboard.press('Escape');
      await expect(page.locator(card + '.complete')).toBeVisible();
      await expect(html).toHaveAttribute('data-bells', mute ? '18' : '46');
      await expect(html).toHaveAttribute('data-voices', '1'.repeat(mute ? 18 : 46));
      expect(await html.getAttribute('data-devices')).toBe(devices);
    },
  );
}
