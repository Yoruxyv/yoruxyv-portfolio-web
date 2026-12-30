// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { localizedPages } from '@/seo/site';
import { invitation as artwork } from '@/engineering/build/media';
import en from '@/engineering/locales/en.json' with { type: 'json' };
import indonesian from '@/engineering/locales/id.json' with { type: 'json' };
import zh from '@/engineering/locales/zh.json' with { type: 'json' };
import { returningTab } from '../entrance';

const deferredResource = (path: string) =>
  /engineering|lantern-/i.test(path) || path.toLowerCase().endsWith('.pdf');

async function checkAccessibility(page: Page) {
  const audit = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(audit.violations).toEqual([]);
}

test.describe('Engineering journey', () => {
  test('defers the document and artwork, retains keyboard navigation and loads only the selected story', async ({
    page,
  }) => {
    await returningTab(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const requests: string[] = [];
    page.on('request', (request) => requests.push(new URL(request.url()).pathname));
    await page.goto('./');
    const invitation = page.locator('#inside');
    expect(requests.filter((p) => p.endsWith('/technologies.svg'))).toEqual([]);
    const stories = invitation.locator('a');
    await expect(stories).toHaveCount(3);
    expect(requests.filter(deferredResource)).toEqual([]);
    expect(requests.filter((p) => /constellations/i.test(p))).toEqual([]);
    const image = invitation.locator('img');
    const first = stories.first();
    await first.focus();
    await expect(first).toBeFocused();
    await expect
      .poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth))
      .toBe(artwork.width);
    await expect(image).toHaveJSProperty('naturalHeight', artwork.height);
    await page.keyboard.press('Tab');
    await expect(stories.nth(1)).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(stories.last()).toBeFocused();
    expect(requests.filter(deferredResource)).toEqual([]);
    await first.press('Enter');
    await expect(page).toHaveURL(/\/engineering\/#painting$/);
    await expect(page.getByRole('tab', { selected: true })).toHaveId('tab-painting');
    const story = page.getByRole('tabpanel');
    await expect(story).toHaveAccessibleName(en['painting.nav']);
    await expect(story).toHaveCSS('outline-style', 'none');
    await page.keyboard.press('Tab');
    const firstControl = page.locator('#painting [data-set="0"]');
    await expect(firstControl).toBeFocused();
    await expect(firstControl).toHaveCSS('outline-style', 'solid');
    await firstControl.click();
    await expect(page.locator('#painting input')).toHaveValue('0');
    await page.locator('#tab-painting').press('ArrowRight');
    await expect(page.locator('#tab-fairy')).toBeFocused();
    await page.locator('#fairy .mode button').last().click();
    await expect(page.locator('#fairy .comparison strong')).toHaveText([
      '29.6 ms',
      '79.2 ms',
    ]);
    expect(requests.filter((p) => p.includes('/lantern-'))).toEqual([]);
    await page.locator('#tab-fairy').press('End');
    await expect(page.locator('#railway .rail')).toHaveClass(/ready/);
    expect(requests.filter((p) => p.includes('/lantern-'))).toHaveLength(2);
    await expect(page.locator('#railway .play')).toHaveAttribute('data-state', 'step');
    await expect(page.locator('#railway .speed')).toBeHidden();
    const clock = page.locator('#railway input');
    const lamps = page.locator('.bulbs i[data-status="1"]:visible');
    const seek = (seconds: number) =>
      clock.evaluate((el: HTMLInputElement, s) => {
        el.valueAsNumber = s;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }, seconds);
    await seek(82);
    await expect(lamps).toHaveCount(3);
    await expect(page.locator('.link-signal')).toHaveAttribute('data-status', '1');
    await clock.press('ArrowRight');
    await expect(lamps).toHaveCount(4);
    await expect(page.locator('.telemetry .stage')).toHaveText('4 in parallel');
    await seek(94);
    await expect(page.locator('.link-signal')).toHaveAttribute('data-status', '2');
    await seek(465);
    await expect(lamps).toHaveCount(1);
    await expect(clock).toHaveAttribute(
      'aria-valuetext',
      /Firefox \+ WebKit 1 · Running/,
    );
    await seek(547);
    await expect(page.locator('.telemetry')).not.toHaveClass(/passed/);
    await clock.press('End');
    await expect(page.locator('.telemetry')).toHaveClass(/passed/);
    await page.locator('#railway .mode button').first().click();
    await expect(clock).toHaveAttribute('max', '815');
    await expect(lamps).toHaveCount(2);
    await expect(page.locator('.link-signal')).toHaveAttribute('data-status', '0');
    await page.locator('.lang summary').press('ArrowDown');
    await expect(page.locator('.lang nav a').first()).toBeFocused();
    await expect(page.locator('.lang nav a').last()).toHaveAttribute(
      'href',
      /zh\/engineering\/#railway$/,
    );
    await page.keyboard.press('Escape');
    await expect(page.locator('.lang summary')).toBeFocused();
    await page.locator('.home').click();
    await expect(page).toHaveURL(/\/#inside$/);
  });

  test('keeps the portfolio link first and follows story links by keyboard', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('engineering/#painting');
    const footer = page.getByRole('contentinfo');
    const home = footer.getByRole('link', { name: en.portfolio, exact: true });
    const previous = footer.locator('a[rel="prev"]:visible');
    const next = footer.locator('a[rel="next"]:visible');
    const skipToStory = async (id: 'fairy' | 'railway') => {
      await page.locator('.skip').press('Enter');
      await expect(page).toHaveURL((url) => url.hash === '#' + id);
      await expect(page.locator('#' + id)).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(page.locator('#' + id + ' .play')).toBeFocused();
    };
    await home.focus();
    await page.keyboard.press('Tab');
    await expect(next).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#tab-fairy')).toBeFocused();
    await skipToStory('fairy');
    await home.focus();
    await page.keyboard.press('Tab');
    await expect(previous).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(next).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(previous).toBeFocused();
    await expect(previous).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await expect(page.locator('#tab-railway')).toBeFocused();
    await skipToStory('railway');
    await previous.press('Enter');
    await expect(page.locator('#tab-fairy')).toBeFocused();
    await previous.press('Enter');
    await expect(page.locator('#tab-painting')).toBeFocused();
    await home.press('Enter');
    await expect(page).toHaveURL(/\/#inside$/);
    await expect(page.locator('#inside')).toBeInViewport();
    await expect(
      page.getByRole('link', { name: 'License & attribution', exact: true }),
    ).toHaveAttribute('href', /\/docs\/licensing\.md$/);
  });

  test('preserves elapsed time across speed, pause and motion preference changes', async ({
    page,
  }) => {
    await page.goto('engineering/#railway');
    const rail = page.locator('#railway');
    const play = rail.locator('.play');
    await rail.locator('.speed').click();
    await expect(rail.locator('.speed')).toHaveText('1×');
    await play.click();
    await expect(play).toHaveAttribute('data-state', 'pause');
    await expect.poll(() => rail.locator('input').inputValue()).not.toBe('0');
    await play.click();
    const paused = await rail.locator('input').inputValue();
    await rail.locator('.speed').click();
    await expect(rail.locator('input')).toHaveValue(paused);
    await play.click();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(play).toHaveAttribute('data-state', 'step');
    await rail.locator('input').press('End');
    await expect(rail.locator('.timer span')).toHaveText('9:08');
  });

  for (const { path, locale } of localizedPages) {
    test(
      locale + ' fits 320px and exposes localized controls and evidence',
      async ({ page, baseURL }) => {
        await page.setViewportSize({ width: 320, height: 720 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const copy = { en, id: indonesian, 'zh-Hans': zh }[locale];
        await page.goto('./' + path + '#about');
        const stories = page.locator('#inside a');
        await expect(stories).toHaveCount(3);
        // Direct navigation past the invitation must reserve its full mobile height.
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        const shelf = page.locator('#inside .story-shelf');
        // Firefox rounds viewport-relative edges separately as focus scrolls.
        // Compare the actual layout box exactly, independent of its position.
        const height = () =>
          shelf.evaluate(
            (node) =>
              new Promise<number>((resolve, reject) => {
                const observer = new ResizeObserver(([entry]) => {
                  observer.disconnect();
                  const box = entry?.borderBoxSize[0];
                  if (box) resolve(box.blockSize);
                  else reject(new Error('Missing invitation border box.'));
                });
                observer.observe(node, { box: 'border-box' });
              }),
          );
        const offscreen = await height();
        await stories.first().focus();
        await expect(stories.first()).toBeInViewport();
        await shelf
          .locator('img')
          .evaluate((image: HTMLImageElement) => image.decode());
        expect(await height()).toBe(offscreen);
        for (const [index, chapter] of (
          ['painting', 'fairy', 'railway'] as const
        ).entries()) {
          const link = stories.nth(index);
          const target = new URL(path + 'engineering/#' + chapter, baseURL);
          await expect(link).toHaveJSProperty('href', target.href);
          await expect(link.locator('small')).toHaveText(
            chapter === 'railway' ? 'CI/CD' : copy[`${chapter}.nav`],
          );
        }
        const license = await page
          .locator('.footer-legal a[href$="/docs/licensing.md"]')
          .evaluate((link: HTMLAnchorElement) => link.href);
        await page.goto(path + 'engineering/');
        await expect(page.locator('head link[rel="license"]')).toHaveJSProperty(
          'href',
          license,
        );
        await expect(page.locator('html')).toHaveAttribute('lang', locale);
        await expect(page.getByRole('tab')).toHaveCount(3);
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        const footer = page.getByRole('contentinfo');
        const home = footer.getByRole('link', { name: copy.portfolio, exact: true });
        const turns = footer.getByRole('navigation').getByRole('link');
        const forward = (name: string) => copy.next + ' · ' + name + ' →';
        const labels = {
          painting: [forward(copy['fairy.nav'])],
          fairy: ['← ' + copy['painting.nav'], forward('CI/CD')],
          railway: ['← ' + copy['fairy.nav']],
        };
        for (const id of ['painting', 'fairy', 'railway'] as const) {
          await page.locator('#tab-' + id).click();
          await expect(home).toHaveJSProperty(
            'href',
            new URL(path + '#inside', baseURL).href,
          );
          await expect(turns).toHaveText(labels[id]);
          const privacy = footer.locator('a.privacy');
          await expect(privacy).toHaveJSProperty(
            'href',
            new URL(path + 'privacy/', baseURL).href,
          );
          await expect(footer.getByRole('link')).toHaveCount(labels[id].length + 2);
          const navigation = home.or(turns);
          await expect(navigation).toHaveCount(labels[id].length + 1);
          const rows = await navigation.evaluateAll(
            (links) => new Set(links.map((a) => a.getBoundingClientRect().top)).size,
          );
          expect(rows).toBe(1);
          const panel = page.locator('#' + id);
          await expect(panel).toBeVisible();
          const gold = await panel
            .locator('.evidence')
            .evaluate((link) => getComputedStyle(link).color);
          for (const link of await turns.all())
            await expect(link).toHaveCSS('color', gold);
          await expect(panel.locator('.evidence')).toContainText(
            copy[`${id}.evidence`],
          );
          const notes = panel.locator('details');
          const summary = notes.locator('summary');
          await expect(summary).toContainText(copy[`${id}.more`]);
          await summary.press('Enter');
          await expect(notes.locator('h3:visible')).toHaveCount(3);
          const [toggle, source] = await Promise.all([
            summary.boundingBox(),
            panel.locator('.evidence').boundingBox(),
          ]);
          if (!toggle || !source) throw new Error('Expected both reading controls.');
          expect(source.x).toBeGreaterThan(toggle.x + toggle.width);
          expect(source.y).toBeLessThan(toggle.y + toggle.height);
          expect(source.y + source.height).toBeGreaterThan(toggle.y);
          await expect(notes.locator('a:visible')).toHaveCount(
            id === 'railway' ? 4 : 3,
          );
          await expect(notes).not.toHaveText(/\{\w+\}/);
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
            320,
          );
          // Only the active panel and its expanded notes are in the accessibility tree.
          await checkAccessibility(page);
          await summary.press('Space');
          await expect(notes.locator('.notes')).toBeHidden();
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
            320,
          );
        }
        await checkAccessibility(page);
      },
    );
  }
});
