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

function seek(page: Page, seconds: number) {
  return page.locator('#railway input').evaluate((el: HTMLInputElement, s) => {
    el.valueAsNumber = s;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, seconds);
}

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
    const lamps = page.locator('.lamps [data-state="1"]:visible');
    const chapters = page.locator('#railway .times button');
    await expect(chapters.locator('b')).toHaveText(['13:35', '9:08', '10:50', '8:11']);
    await expect(clock).toHaveAttribute('max', '3224');
    await chapters.nth(1).press('Enter');
    await expect(clock).toHaveValue('1055');
    await seek(page, 1055 + 82);
    await expect(lamps).toHaveCount(3);
    await expect(clock).toHaveAttribute('aria-valuetext', /Links Running/);
    await clock.press('ArrowRight');
    await expect(lamps).toHaveCount(4);
    await expect(page.locator('.telemetry .stage')).toHaveText('4 running');
    await seek(page, 1055 + 94);
    await expect(clock).toHaveAttribute('aria-valuetext', /Links Passed/);
    await seek(page, 1055 + 465);
    await expect(lamps).toHaveCount(1);
    await expect(clock).toHaveAttribute('aria-valuetext', /Last · Firefox \+ WebKit 1/);
    await expect(page.locator('.jobs span').nth(2)).toHaveText(
      'Firefox + WebKit 1 · 1:22–8:23 · Running',
    );
    await seek(page, 1055 + 547);
    await expect(page.locator('.rail')).not.toHaveClass(/finish/);
    await clock.press('ArrowRight');
    await expect(page.locator('.rail')).toHaveClass(/finish/);
    await page.locator('#railway .play').press('Space');
    await expect(chapters.nth(2)).toHaveAttribute('aria-pressed', 'true');
    await expect(clock).toHaveValue('1843');
    await chapters.first().click();
    await seek(page, 45);
    await expect(lamps).toHaveCount(2);
    await expect(clock).toHaveAttribute('aria-valuetext', /Links Pending/);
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
    await expect(rail.locator('.speed')).toHaveText('120×');
    await rail.locator('.speed').click();
    await expect(rail.locator('.speed')).toHaveText('60×');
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
    await expect(rail.locator('.timer span')).toHaveText('8:11');
  });

  test('resumes from a reduced-motion step and retimes the scrubber at a chapter start', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('engineering/#railway');
    const rail = page.locator('#railway');
    const play = rail.locator('.play');
    await play.press('Enter');
    await play.press('Enter');
    await expect(rail.locator('input')).toHaveValue('13');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(play).toHaveAttribute('data-state', 'play');
    await play.press('Enter');
    await play.press('Enter');
    expect(Number(await rail.locator('input').inputValue())).toBeGreaterThanOrEqual(13);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(play).toHaveAttribute('data-state', 'step');
    await rail.locator('.times button').last().press('Enter');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(play).toHaveAttribute('data-state', 'play');
    await rail.locator('.speed').click();
    await expect(rail.locator('input')).toHaveValue('2373');
    await rail.locator('.speed').click();
    await expect(rail.locator('input')).toHaveValue('2019');
    await rail.locator('input').press('ArrowRight');
    await expect(rail.locator('.timer span')).toHaveText('0:01');
    await play.click();
    await expect(play).toHaveAttribute('data-state', 'pause');
    await expect(rail.locator('.times button').last()).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('parks at the last light and reverses completion cleanly when seeking', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('engineering/#railway');
    const rail = page.locator('#railway');
    const clock = rail.getByRole('slider');
    const step = rail.locator('.play');
    await rail.locator('.times button').last().press('Enter');
    await expect(clock).toHaveValue('2733');
    await expect(rail.locator('.lamps > g:visible')).toHaveCount(8);
    await seek(page, 2733 + 362);
    await expect(rail.locator('.lamps [data-state="2"]:visible')).toHaveCount(7);
    await expect(rail.locator('.lamps .last .tail')).toBeVisible();
    await expect(rail.locator('.stage')).toHaveText('Last · Firefox + WebKit 2');
    await step.press('Enter');
    await expect(rail.locator('.timer span')).toHaveText('7:01');
    await expect(rail.locator('.lamps [data-state="2"]:visible')).toHaveCount(8);
    await expect(rail.locator('.lamps .tail:visible')).toHaveCount(0);
    const train = rail.locator('[data-moving]');
    const parked = await train.getAttribute('transform');
    await seek(page, 3223);
    await expect(rail.locator('.stage')).toHaveText('Final check');
    await expect(rail.locator('.clear,.welcome').filter({ visible: true })).toHaveCount(
      0,
    );
    await clock.press('ArrowRight');
    await expect(rail.locator('.clear')).toBeVisible();
    await expect(rail.locator('.welcome')).toBeVisible();
    await expect(train).toHaveAttribute('transform', parked ?? '');
    await expect(rail.locator('.stage')).toHaveText('Verification passed');
    await clock.press('ArrowLeft');
    await expect(rail.locator('.clear')).toBeHidden();
    await expect(rail.locator('.welcome')).toBeHidden();
    await seek(page, 3124);
    await expect(rail.locator('.lamps .last .tail')).toBeVisible();
    await clock.press('Home');
    await expect(rail.locator('.lamps .tail:visible')).toHaveCount(0);
    await expect(rail.locator('.lamps [data-state="0"]:visible')).toHaveCount(2);
  });

  test('guides all four runs, preserves a paused hold and stops when the story closes', async ({
    page,
  }) => {
    await page.clock.install();
    await page.goto('engineering/#railway');
    const rail = page.locator('#railway');
    await expect(rail.locator('.rail')).toHaveClass(/ready/);
    const play = rail.locator('.play'),
      clock = rail.getByRole('slider');
    await play.press('Space');
    await expect(play).toHaveAttribute('data-state', 'pause');
    await page.clock.fastForward(27000);
    await expect(play).toHaveAttribute('data-state', 'replay');
    await expect(clock).toHaveValue('3224');
    await play.press('Enter');
    await expect(rail.locator('.times button').first()).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await seek(page, 935);
    await rail.locator('.speed').press('Enter');
    await expect(clock).toHaveValue('875');
    await expect(rail.locator('.timer span')).toHaveText('13:35');
    await play.press('Enter');
    await page.clock.fastForward(1100);
    await expect(rail.locator('.times button').nth(1)).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    for (let i = 0; i < 3; i++) {
      await rail.locator('.times button').nth(i).press('Enter');
      await expect(play).toHaveAttribute('data-state', 'pause');
      await page.locator('#tab-fairy').press('Enter');
      const paused = await rail.locator('input').inputValue();
      await page.clock.fastForward(2000);
      await page.locator('#tab-railway').press('Enter');
      await expect(play).toHaveAttribute('data-state', 'play');
      await expect(clock).toHaveValue(paused);
    }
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
            id === 'railway' ? 6 : 3,
          );
          if (id === 'railway') {
            await panel.locator('input').press('End');
            await expect(panel.locator('.stage')).toHaveText(copy['railway.passed']);
            await expect(notes.locator('.jobs span:visible')).toHaveCount(9);
            await expect(notes.locator('.signal')).toContainText(
              copy['railway.complete'],
            );
            await expect(panel.locator('.hint:visible')).toContainText(
              copy.journey[3]?.title ?? '',
            );
            await expect(panel.locator('.copy')).not.toHaveText(/\{\w+\}/);
          }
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
