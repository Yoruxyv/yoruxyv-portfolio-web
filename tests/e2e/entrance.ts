// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// First Light integration, 25 December 2026.
import { expect, type Page } from '@playwright/test';

/** Let the real first visit finish before direct hit tests and keyboard input.
 * A visible element can still be inert behind the entrance. */
export async function settledPage(page: Page) {
  await expect(page.locator('#first-light,html.first-light-lock')).toHaveCount(0, {
    timeout: 6500,
  });
}

/** Isolate post-entrance clocks, renderer lifecycles and trusted hover from
 * the first-visit trigger. No renderer preference or capability is changed.
 * The real session marker and initial tab behavior are covered in entrance.spec. */
export async function returningTab(page: Page) {
  await page.addInitScript(() => {
    sessionStorage.setItem('first-light.entered', '1');
  });
}
