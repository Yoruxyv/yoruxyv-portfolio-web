// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' });

test('switches languages and restores focus when closing the selector', async ({
  page,
}) => {
  await page.goto('./');
  const selector = page.locator('#language-selector');
  const summary = selector.locator('summary');
  await expect(page.locator('.github-link + #language-selector')).toBeVisible();
  await expect(page.locator('#site-header :is(#motion-toggle,#listen)')).toHaveCount(0);
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(selector).toHaveAttribute('open', '');
  await page.keyboard.press('Tab');
  await expect(selector.getByRole('link', { name: 'English' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(summary).toBeFocused();
  await expect(selector).not.toHaveAttribute('open', '');

  await page.keyboard.press('Space');
  await selector.getByRole('link', { name: 'Bahasa Indonesia' }).press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(selector.locator('summary span')).toHaveText('ID');
  await expect(page.locator('#projects-title')).toContainText('buatan saya');
  await page.locator('button[data-category="code"]').click();
  await expect(page.locator('#results-status')).toContainText('repositori');
  await expect(page.locator('#results-status')).not.toContainText('merged PRs');
});

test('copy backdrops leave links interactive and disappear in print', async ({
  page,
}) => {
  await page.goto('./');
  for (const selector of ['.project-copy', '.about-copy']) {
    const copy = page.locator(selector).first();
    await expect(copy).toHaveCSS('isolation', 'isolate');
    for (const width of [580, 581]) {
      await page.setViewportSize({ width, height: 800 });
      const backdrop = await copy.evaluate((element) => {
        const style = getComputedStyle(element, '::before');
        return [style.inset, style.pointerEvents, style.zIndex, style.backgroundImage];
      });
      expect(backdrop).toEqual([
        width === 580 ? '-15px -8px' : '-22px -18px',
        'none',
        '-1',
        expect.stringContaining('radial-gradient'),
      ]);
    }
  }
  await page.emulateMedia({ media: 'print' });
  for (const selector of ['.project-copy', '.about-copy']) {
    expect(
      await page
        .locator(selector)
        .first()
        .evaluate((element) => getComputedStyle(element, '::before').display),
    ).toBe('none');
  }
});

for (const [locale, path, label] of [
  ['en', './', 'Source'],
  ['id', 'id/', 'Kode sumber'],
  ['zh-Hans', 'zh/', '源代码'],
] as const) {
  test(`${locale} navigation and content fit a 320px viewport`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await page.evaluate(async () => document.fonts.ready.then(() => undefined));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    for (const id of ['projects-title', 'contributions-title', 'about-title']) {
      await expect(page.locator(`#${id} em`)).toHaveCSS('color', 'rgb(221, 210, 183)');
    }
    const source = page.locator('#site-header .github-link');
    await expect(source).toHaveAccessibleName(label);
    const repository = 'https://github.com/Yoruxyv/yoruxyv-portfolio-web';
    const revision =
      process.env.PORTFOLIO_SOURCE_REVISION ?? process.env.VERCEL_GIT_COMMIT_SHA;
    const pinned = revision && /^[a-f0-9]{40}$/.test(revision);
    await expect(source).toHaveAttribute(
      'href',
      pinned ? repository + '/tree/' + revision : repository,
    );
    await expect(
      page.locator('.footer-legal a[href$="/docs/licensing.md"]'),
    ).toHaveAttribute(
      'href',
      repository + '/blob/' + (pinned ? revision : 'main') + '/docs/licensing.md',
    );
    await expect(page.locator('.footer-legal a[target="_blank"]')).toHaveAttribute(
      'href',
      pinned ? repository + '/tree/' + revision : repository,
    );
    await expect(source.locator('svg[aria-hidden="true"]')).toBeVisible();
    await expect(
      page.locator('#about').getByRole('link', { name: 'GitHub', exact: true }),
    ).toHaveAttribute('href', 'https://github.com/Yoruxyv');
    const initialFonts = await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .filter(
          (entry): entry is PerformanceResourceTiming =>
            entry instanceof PerformanceResourceTiming && entry.name.endsWith('.woff2'),
        )
        .map(({ name, encodedBodySize }) => ({ name, encodedBodySize })),
    );
    expect(initialFonts).toHaveLength(1);
    expect(initialFonts[0]?.name).toContain(
      locale === 'zh-Hans' ? 'noto-sans-sc-portfolio.' : 'manrope-variable.',
    );
    expect(initialFonts[0]?.encodedBodySize).toBeGreaterThan(0);
    expect(initialFonts[0]?.encodedBodySize).toBeLessThanOrEqual(74 * 1024);
    const selector = page.locator('#language-selector');
    expect(
      await selector.locator('summary span').evaluate((label) => {
        const range = document.createRange();
        range.selectNodeContents(label);
        return range.getClientRects().length;
      }),
    ).toBe(1);
    await selector.locator('summary').click();
    await expect(selector.locator('[aria-current="page"]')).toBeVisible();
    const box = await selector.locator('ul').boundingBox();
    expect(box).not.toBeNull();
    if (!box) throw new Error('The language selector did not open.');
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    const report = await new AxeBuilder({ page })
      .include('#site-header')
      .include('.painting-tools')
      .include('#about a[href^="mailto:"]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(report.violations).toEqual([]);
  });
}

test('hero, project and footer controls retain their spacing across 580px', async ({
  page,
}) => {
  await page.goto('./');
  for (const width of [580, 581]) {
    const small = width === 580;
    await page.setViewportSize({ width, height: 800 });
    const hero = page.locator('.hero-actions');
    await expect(hero).toHaveCSS('align-items', 'center');
    await expect(hero.locator('.text-link').first()).toHaveCSS(
      'padding-top',
      small ? '12px' : '9px',
    );
    const actions = page.locator('.project-actions').first();
    await expect(actions).toHaveCSS('gap', '16px');
    const trigger = page.locator('.project-actions .studio-trigger').first();
    await expect(trigger).toHaveCSS('min-height', '44px');
    await expect(trigger).toHaveCSS('padding-left', small ? '14px' : '16px');
    const links = page.locator('.site-footer .footer-links');
    await expect(links).toHaveCSS('gap', small ? '9px' : '25px');
    await expect(links.locator('.artwork-source')).toHaveCSS(
      'max-width',
      small ? '100%' : '72%',
    );
  }
});

for (const [path, benchmark, overview] of [
  ['./', 'The explorer uses', 'Source material'],
  ['./id/', 'Penjelajah ini', 'Sumber untuk'],
  ['./zh/', '此工具使用', '项目概述'],
] as const)
  test(`project sources use the route language and fit a narrow panel on ${path}`, async ({
    page,
  }) => {
    await page.goto(path);
    for (const [project, phrase] of [
      process.env.PORTFOLIO_VISUAL_CONTENT === '1'
        ? (['tachyron', benchmark] as const)
        : (['folio-parade', overview] as const),
      ['semantix', overview],
    ] as const) {
      const trigger = page.locator(`.studio-trigger[data-open-project="${project}"]`);
      await trigger.press('Enter');
      const tab = page.locator('#studio-tab-sources');
      await tab.press('Enter');
      const panel = page.locator('#studio-panel-sources');
      await expect(panel).toHaveAccessibleName(
        path === './' ? 'Sources' : path === './id/' ? 'Sumber' : '来源',
      );
      const summary = panel.locator('.studio-summary');
      await expect(summary).toBeVisible();
      await expect(summary).toContainText(phrase);
      expect(
        await summary.evaluate(
          (node) =>
            node.scrollWidth <= node.clientWidth &&
            node.scrollHeight <= node.clientHeight,
        ),
      ).toBe(true);
      await expect(panel.getByRole('link').first()).toHaveAttribute(
        'href',
        /^https:\/\//,
      );
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
    }
  });
