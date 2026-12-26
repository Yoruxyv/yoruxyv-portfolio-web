// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { returningTab } from '../../entrance';
import { expect, test } from '@playwright/test';

test('a focused Visitor trigger reclaims the inert sample before keyboard activation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1036, height: 703 });
  const requests: string[] = [];
  page.on('request', (request) => {
    if (/\/(stage|visitor|experience|train)\./.test(request.url()))
      requests.push(request.url());
  });
  await page.addInitScript(() => {
    Object.defineProperties(navigator, {
      deviceMemory: { value: 8 },
      hardwareConcurrency: { value: 8 },
      connection: { value: { saveData: false, effectiveType: '4g' } },
    });
    // Offer idle time deterministically even under the software CI renderer.
    window.requestIdleCallback = (work) =>
      window.setTimeout(() => {
        work({ didTimeout: false, timeRemaining: () => 10 });
      }, 0);
    window.cancelIdleCallback = (id) => {
      window.clearTimeout(id);
    };
    const observe = new MutationObserver(() => {
      const sample = document.querySelector<HTMLElement>('.vsample');
      const trigger = document.querySelector<HTMLButtonElement>(
        '[aria-controls="visitor-dialog"]',
      );
      if (!sample || !trigger) return;
      observe.disconnect();
      const style = getComputedStyle(sample);
      const masked =
        sample.inert &&
        sample.getAttribute('aria-hidden') === 'true' &&
        style.maskImage !== 'none' &&
        style.pointerEvents === 'none' &&
        !sample.contains(document.elementFromPoint(90, 75));
      trigger.focus();
      if (masked && !sample.isConnected) trigger.dataset.released = 'true';
    });
    observe.observe(document, { childList: true, subtree: true });
  });
  await returningTab(page);
  await page.goto('./');
  await expect(page.locator('#first-light,[data-light-sample]')).toHaveCount(0);
  const button = page.locator('[aria-controls="visitor-dialog"]');
  await expect(button).toHaveAttribute('data-released', 'true');
  await expect(button).toBeFocused();
  expect(requests).toEqual([]);
  await button.press('Enter');
  await expect(page.locator('#visitor-dialog .visitor-field')).toBeVisible();
  await expect(page.locator('.vsample,.gold-flight')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
});
