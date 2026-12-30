// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, test } from '@playwright/test';
import { settledPage } from '../entrance';
import profile from '@/content/profile.json' with { type: 'json' };
import { expectVillageFocus } from '../sky/village/village-window';

for (const [trigger, id] of [
  ['[data-inspect]', 'project-lightbox'],
  ['.studio-trigger[data-open-project]', 'work-dialog'],
] as const) {
  test(
    id + ' ignores a queued close after reopening and cleans up on Escape',
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('./');
      const buttons = page.locator(trigger);
      const dialog = page.locator('#' + id);
      await buttons.first().press('Enter');
      await expect(dialog).toBeVisible();
      // Keep close and reopen in one task. Wait for the original native event.
      await buttons.last().evaluate(async (button, id) => {
        const viewer = document.getElementById(id);
        if (!(viewer instanceof HTMLDialogElement) || !(button instanceof HTMLElement))
          throw Error('Missing viewer or trigger');
        const closed = new Promise<Event>((done) => {
          viewer.addEventListener('close', done, { once: true });
        });
        viewer.close();
        button.click();
        const body = viewer.querySelector('#work-content')?.firstElementChild;
        if (!(await closed).isTrusted) throw Error('Expected native close');
        if (body && !viewer.contains(body)) throw Error('Reopened content replaced');
      }, id);
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('button').first()).toBeFocused();
      const image = page.locator('#lightbox-image');
      const content = page.locator('#work-content');
      if (id === 'project-lightbox') {
        const src = await buttons.last().locator('img').getAttribute('src');
        if (!src) throw Error('Missing screenshot');
        await expect(image).toHaveAttribute('src', new URL(src, page.url()).href);
        await image.evaluate(async (element) => {
          if (!(element instanceof HTMLImageElement)) throw Error('Missing image');
          await element.decode();
        });
      } else {
        await expect(content.locator('[data-studio-panel]:visible')).toHaveCount(1);
      }
      await page.keyboard.press('Escape');
      await expect(buttons.last()).toBeFocused();
      if (id === 'project-lightbox') await expect(image).not.toHaveAttribute('src');
      else await expect(content).toBeEmpty();
    },
  );
}

test('only a press and click on the backdrop dismiss the desk', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.locator('#window-discovery').press('Enter');
  const dialog = page.locator('#desk-dialog');
  const result = await dialog.evaluate((desk) => {
    const child = desk.querySelector('h2');
    if (!child || !(desk instanceof HTMLDialogElement)) throw Error('Missing desk');
    let reads = 0;
    const rect = desk.getBoundingClientRect.bind(desk);
    desk.getBoundingClientRect = () => {
      reads++;
      return rect();
    };
    const press = (el: Element) =>
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    const click = (el: Element) =>
      el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    try {
      press(child);
      click(desk);
      const inside = reads;
      press(desk);
      click(child);
      const mixed = desk.open;
      press(desk);
      click(desk);
      return { inside, mixed, dismissed: !desk.open };
    } finally {
      Reflect.deleteProperty(desk, 'getBoundingClientRect');
    }
  });
  expect(result).toEqual({ inside: 0, mixed: true, dismissed: true });
});

test('a queued desk jump cannot scroll or refocus a reopened dialog', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const button = page.locator('#window-discovery');
  await button.press('Enter');
  const heading = page.locator('#projects h2').first();
  const before = await heading.getAttribute('tabindex');
  const y = await page.evaluate(() => scrollY);
  await page.locator('#desk-dialog').evaluate(async (desk) => {
    const closed = new Promise<Event>((done) => {
      desk.addEventListener('close', done, { once: true });
    });
    desk.querySelector<HTMLElement>('[data-desk-jump]')?.click();
    document.getElementById('window-discovery')?.click();
    await closed;
  });
  await expect(page.locator('#desk-close')).toBeFocused();
  expect(await heading.getAttribute('tabindex')).toBe(before);
  expect(await page.evaluate(() => scrollY)).toBe(y);
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
});

test('mixed pointer and keyboard input keeps native modal focus and restores the opener', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  for (const [trigger, close] of [
    ['[aria-controls="moonkeeper-dialog"]', '.moonkeeper-close'],
    ['[aria-controls="nursery-dialog"]', '.nursery-close'],
    ['[data-inspect]', '#lightbox-close'],
    ['[data-open-project]', '#work-close'],
  ] as const) {
    const opener = page.locator(trigger).first();
    const dismiss = page.locator(close);
    await opener.click();
    const village = trigger.startsWith('[aria-controls');
    if (village) {
      await expect(page.locator('dialog[open] > [data-loading]')).toBeEmpty();
      await page.keyboard.press('Tab');
      await expect(page.locator('dialog[open] :focus-visible')).toHaveCount(1);
    }
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
    if (village) await expectVillageFocus(opener);
    await opener.click();
    await expect(dismiss).toBeFocused();
    // Native focus-visible heuristics can carry keyboard modality across Escape.
    const visible = await dismiss.evaluate((el) => el.matches(':focus-visible'));
    await expect(dismiss).toHaveCSS('outline-style', visible ? 'solid' : 'none');
    await opener.evaluate((el) => {
      if (el instanceof HTMLElement) el.focus();
    });
    await expect(dismiss).toBeFocused();
    await dismiss.click();
    await expect(opener).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dismiss).toBeFocused();
    await expect(dismiss).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
  }
});

test('desk, wind and train hints follow the pane inside the larger button', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 960 });
    for (const name of ['desk', 'wind', 'train']) {
      const button = page.locator(`[aria-controls="${name}-dialog"]`);
      await button.scrollIntoViewIfNeeded();
      const label = button.locator('.discovery-label');
      const { x, y, outside } = await button.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        const pane = getComputedStyle(element, '::before');
        const x = rect.left + parseFloat(pane.left);
        const y = rect.top + parseFloat(pane.top);
        const direction = x > rect.left + rect.width / 2 ? -1 : 1;
        return { x, y, outside: x + direction * (parseFloat(pane.width) / 2 + 4) };
      });
      await page.mouse.move(outside, y);
      expect(await button.evaluate((el) => el.matches(':hover'))).toBe(true);
      await expect(label).toHaveCSS('opacity', '0');
      await page.mouse.move(x, y);
      await expect(label).toHaveCSS('opacity', '1');
      await page.mouse.move(outside, y);
      await expect(label).toHaveCSS('opacity', '0');
    }
  }
});

test('Tab follows all seven painted windows without moving their tap targets', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const windows = page.locator('.sky-discovery-village');
  await expect(windows).toHaveCount(7);
  for (const width of [1440, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 960 });
    await page.locator('#moon-discovery').focus();
    for (const button of await windows.all()) {
      const before = await button.boundingBox();
      await page.keyboard.press('Tab');
      await expectVillageFocus(button);
      expect(await button.boundingBox()).toEqual(before);
      expect(before?.width).toBeGreaterThanOrEqual(44);
      expect(before?.height).toBeGreaterThanOrEqual(44);
    }
  }
});

for (const viewport of [
  { width: 1440, height: 960 },
  { width: 393, height: 852 },
]) {
  test(`modals preserve background geometry and scroll at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./');
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const background = () =>
      page.evaluate(() => ({
        scrollX,
        scrollY,
        boxes: [...document.querySelectorAll('.site, main, #site-header')].map(
          (node) => {
            const { x, y, width, height } = node.getBoundingClientRect();
            return { x, y, width, height };
          },
        ),
      }));
    const openers = [
      '#window-discovery',
      '[data-inspect]',
      '[data-open-project]',
      '#credits',
    ];
    for (const selector of openers) {
      const opener = page.locator(selector).first();
      await opener.evaluate((button) => {
        button.scrollIntoView({ block: 'center', behavior: 'instant' });
      });
      await opener.focus();
      const before = await background();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect(page.locator('body')).toHaveCSS('overflow-y', 'hidden');
      expect(await background()).toEqual(before);
      await page.mouse.move(2, viewport.height - 2);
      await page.mouse.wheel(0, 350);
      await page.evaluate(async () => {
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
      });
      expect(await background()).toEqual(before);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(opener).toBeFocused();
      expect(await background()).toEqual(before);
    }
  });
}

test('the built site supports narrow layouts, filtering, and Escape focus restoration', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 450 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    profile.name.given + ' ' + profile.name.family + '.',
  );
  await expect
    .poll(async () => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(320);
  await page
    .getByRole('group', { name: 'Filter contributions by category' })
    .getByRole('button', { name: /^Documentation/ })
    .click();
  await expect(page.locator('#results-status')).toContainText('merged PRs in');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  const inspect = page
    .locator('.project-mobile [data-inspect]')
    .or(page.locator('[data-inspect]').first())
    .last();
  await inspect.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const image = page.getByRole('dialog').locator('img');
  await expect
    .poll(async () => (await image.boundingBox())?.height ?? 1000)
    .toBeLessThan(450);
  await page.keyboard.press('Escape');
  await expect(inspect).toBeFocused();
});

test('About keeps the profile above the biography through 850px', async ({ page }) => {
  await page.goto('./');
  const profile = page.locator('.about-grid > .profile');
  for (const width of [849, 850, 851]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(profile).toHaveCSS('padding-top', width <= 850 ? '0px' : '30px');
    const stacked = await profile.evaluate((item) => {
      const bio = document.querySelector('.about-grid > .about-copy');
      if (!bio) throw new Error('Missing biography');
      return item.getBoundingClientRect().bottom <= bio.getBoundingClientRect().top;
    });
    expect(stacked).toBe(width <= 850);
  }
});

test('denied clipboard access shows selectable text and returns keyboard focus', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new Error('Clipboard denied')) },
    });
    Object.defineProperty(document, 'execCommand', {
      value: () => {
        const selection = document.activeElement;
        document.body.dataset.copyFallback = String(
          selection instanceof HTMLTextAreaElement &&
            getComputedStyle(selection).position === 'fixed' &&
            getComputedStyle(selection).opacity === '0' &&
            selection.selectionStart === 0 &&
            selection.selectionEnd === selection.value.length,
        );
        return false;
      },
    });
  });
  await page.goto('./');
  await settledPage(page);
  const copy = page.locator('button[data-copy-email]');
  await copy.focus();
  await page.keyboard.press('Enter');
  const status = page.locator('#contact-status');
  await expect(page.locator('body')).toHaveAttribute('data-copy-fallback', 'true');
  await expect(status).toHaveText(/^Email: .+@.+$/);
  await expect(status).toHaveCSS('user-select', 'text');
  await expect(copy).toBeFocused();
  await expect(page.locator('.copy-selection')).toHaveCount(0);
});

for (const outcome of ['resolve', 'reject', 'resume'] as const) {
  test(`pending clipboard write respects page lifetime on ${outcome}`, async ({
    page,
  }) => {
    await page.goto('./');
    await settledPage(page);
    const button = page.locator('button[data-copy-email]');
    const result = await button.evaluate(async (copy, outcome) => {
      if (!(copy instanceof HTMLButtonElement)) throw new Error('Missing copy button');
      const pending = Promise.withResolvers<undefined>();
      let writes = 0;
      let fallbacks = 0;
      let focusChanges = 0;
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: () => {
            writes++;
            return pending.promise;
          },
        },
      });
      Object.defineProperty(document, 'execCommand', {
        value: () => {
          fallbacks++;
          return false;
        },
      });
      copy.focus();
      copy.click();
      copy.click();
      const busy = copy.getAttribute('aria-busy');
      const persisted = outcome === 'resume';
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted }));
      const afterHide = copy.getAttribute('aria-busy');
      if (persisted)
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted }));
      document.addEventListener('focusin', () => {
        focusChanges++;
      });
      if (outcome === 'reject') pending.reject(new Error('Late denial'));
      else pending.resolve(undefined);
      // Let both the write and its completion handler settle before observing the page.
      await new Promise((resolve) => setTimeout(resolve, 0));
      return {
        writes,
        busy,
        afterHide,
        fallbacks,
        focusChanges,
        state: copy.dataset.copyState,
      };
    }, outcome);
    expect(result).toEqual({
      writes: 1,
      busy: 'true',
      afterHide: outcome === 'resume' ? 'true' : null,
      fallbacks: 0,
      focusChanges: 0,
      state: outcome === 'resume' ? 'copied' : 'idle',
    });
    await expect(button).not.toHaveAttribute('aria-busy');
    await expect(button).toBeFocused();
    const status = page.locator('#contact-status');
    if (outcome === 'resume') await expect(status).toHaveText('Email copied.');
    await expect(status).toHaveText('');
    await expect(status).toHaveAttribute('data-copy-feedback', 'idle');
    await expect(button).toHaveAttribute('data-copy-state', 'idle');
  });
}

test('responds to reduced-motion preference changes during a visit', async ({
  page,
}) => {
  await page.addInitScript(() => {
    // Drive the browser's change event explicitly so emulation timing cannot hide it.
    const matchMedia = window.matchMedia.bind(window);
    const query = '(prefers-reduced-motion: reduce)';
    const media = matchMedia(query);
    let reduced = false;
    Object.defineProperty(media, 'matches', { get: () => reduced });
    window.matchMedia = (input) => (input === query ? media : matchMedia(input));
    window.addEventListener('test:reduce-motion', () => {
      reduced = true;
      media.dispatchEvent(new Event('change'));
    });
    window.addEventListener('test:resume-motion', () => {
      reduced = false;
      media.dispatchEvent(new Event('change'));
    });
  });
  await page.goto('./');
  const toggle = page.locator('#motion-toggle');
  await expect(toggle).toHaveAttribute('data-sky-playing', 'true');
  await page.evaluate(() => window.dispatchEvent(new Event('test:reduce-motion')));
  await expect(toggle).toBeDisabled();
  await expect(toggle).toHaveAttribute('data-sky-playing', 'false');
  await expect(page.locator('body')).toHaveClass(/motion-off/);
  await page.evaluate(() => window.dispatchEvent(new Event('test:resume-motion')));
  await expect(toggle).toBeEnabled();
  await expect(toggle).toHaveAttribute('data-sky-playing', 'true');
});

test.describe('native portfolio', () => {
  test.use({ javaScriptEnabled: false });
  test('keeps links and the CV usable without inert actions', async ({ page }) => {
    await page.goto('./');
    await expect(
      page.locator('button:enabled:visible,input:enabled:visible'),
    ).toHaveCount(0);
    await expect(page.locator('a.project-visual img').first()).toBeVisible();
    await expect(page.locator('a[href^="mailto:"]').first()).toBeVisible();
    await expect(page.locator('a[href*=".pdf"]').first()).toBeVisible();
    await page.locator('.language-selector summary').click();
    await expect(page.locator('.language-selector a').first()).toBeVisible();
    await page.goto('./engineering/#railway');
    await expect(page.locator('button:visible,input:visible')).toHaveCount(0);
    await expect(page.locator('.story:visible')).toHaveCount(3);
    await page.locator('#tab-fairy').click();
    await expect(page).toHaveURL(/#fairy$/);
  });
});
test('a failed entry module leaves native screenshot links and no live actions', async ({
  page,
}) => {
  await page.route('**/*.js', (route) => route.abort());
  await page.goto('./');
  await expect(page.locator('button:visible:enabled')).toHaveCount(0);
  await expect(page.locator('a.project-visual').first()).toBeVisible();
  await expect(page.locator('.nav a').first()).toBeVisible();
});
test('a missing audio module retires just the sound action', async ({ page }) => {
  await page.route('**/soundscape.*.js', (route) => route.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const sound = page.locator('#listen');
  await expect(sound).toBeVisible();
  await sound.press('Enter');
  await expect(sound).toBeHidden();
  await expect(page.locator('#credits')).toBeEnabled();
  await expect(page.locator('a[href*=".pdf"]').first()).toBeVisible();
});
test('partial initialization exposes only actions with working owners', async ({
  page,
}) => {
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const response = await route.fetch();
    const body = (await response.text())
      .replace('id="work-title"', '')
      .replace('class="speed"', '');
    await route.fulfill({ response, body });
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await expect(
    page.locator('[data-open-project]:visible,[data-open-story]:visible'),
  ).toHaveCount(0);
  await page.locator('[data-inspect]').first().press('Enter');
  await expect(page.locator('#project-lightbox')).toBeVisible();
  await page.goto('./engineering/#railway');
  await expect(page.locator('button:visible,input:visible')).toHaveCount(0);
  await expect(page.locator('.story:visible')).toHaveCount(3);
  await expect(page.locator('.skyway')).toHaveAttribute('role', 'navigation');
});
