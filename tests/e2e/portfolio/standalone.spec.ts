// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.

import { expect, test } from '@playwright/test';
import { localizedPages } from '@/seo/site';

test.use({
  javaScriptEnabled: false,
  reducedMotion: 'reduce',
  viewport: { width: 320, height: 740 },
});

for (const { locale, path } of localizedPages) {
  test(`${locale} serves a real missing page and a readable privacy notice without scripts`, async ({
    page,
    baseURL,
  }) => {
    const home = new URL(path || './', baseURL);
    const response = await page.goto(
      new URL('missing/nested/?query=untrusted', home).href,
    );
    expect(response?.status()).toBe(404);
    expect(response?.headers()['x-robots-tag']).toBe('noindex');
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.locator('.hero-actions a').first()).toHaveAttribute(
      'href',
      home.pathname,
    );
    await expect(page.locator('.hero-actions a').last()).toHaveAttribute(
      'href',
      home.pathname + '#projects',
    );
    await expect(
      page.locator('script, audio, video, canvas, link[rel=preload]'),
    ).toHaveCount(0);
    await expect(page.locator('.heart')).toBeVisible();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    const languages = page.locator('.language-selector');
    await languages.locator('summary').press('Enter');
    await expect(languages.locator('a:visible')).toHaveCount(3);
    const current = languages.locator('a[aria-current=page]');
    await expect(current).toHaveAttribute('href', new URL('lost/', home).pathname);
    const [again] = await Promise.all([
      page.waitForResponse((r) => r.url() === new URL('lost/', home).href),
      current.press('Enter'),
    ]);
    expect(again.status()).toBe(404);
    await page.locator('.footer-legal a').first().press('Enter');
    await expect(page).toHaveURL(new URL('privacy/', home).href);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.locator('article h2')).toHaveCount(3);
    await expect(page.locator('.back')).toHaveAttribute('href', home.pathname);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await languages.locator('summary').press('Space');
    await expect(current).toHaveAttribute('href', new URL('privacy/', home).pathname);
  });
}
