// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { cvFile, cvPath, localizedPages } from '@/seo/site';
for (const { path, locale } of localizedPages) {
  test(
    locale + ' offers native CV links in About without an eager download',
    async ({ page, baseURL }) => {
      await page.setViewportSize({ width: 320, height: 720 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const cvUrl = new URL(cvPath, baseURL);
      const pdfRequests: string[] = [];
      page.on('request', (request) => {
        const { pathname } = new URL(request.url());
        if (/\.pdf$/i.test(pathname)) pdfRequests.push(pathname);
      });
      await page.goto('./' + path + '#about');
      const cv = page.locator('#about .profile #cv');
      const view = cv.locator('a[target="_blank"]');
      const save = cv.locator('a[download]');
      await expect(cv.getByRole('link')).toHaveCount(2);
      await expect(view).toHaveJSProperty('href', cvUrl.href);
      await expect(view).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(save).toHaveJSProperty('href', cvUrl.href);
      await expect(save).toHaveAttribute('download', cvFile);
      await save.focus();
      await expect(save).toBeFocused();
      expect(pdfRequests).toEqual([]);
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        save.press('Enter'),
      ]);
      expect(download.url()).toBe(cvUrl.href);
      expect(download.suggestedFilename()).toBe(cvFile);
      const saved = await readFile(await download.path());
      expect(saved.equals(await readFile(join('public', cvPath)))).toBe(true);
    },
  );
}
