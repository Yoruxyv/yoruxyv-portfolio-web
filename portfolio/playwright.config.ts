// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { defineConfig, devices } from '@playwright/test';
import { portfolioPreviewPort, siteBase } from './scripts/build/site-base.ts';

const baseURL = `http://127.0.0.1:${portfolioPreviewPort}${siteBase(process.env.PORTFOLIO_BASE)}`;
const executablePath = process.env.PORTFOLIO_CHROME;
// Keep each compatibility worker on its own engine. Otherwise a second
// WebKit process can start a heavy scene during First Light's real clock.
const engineLimit =
  process.env.PORTFOLIO_BROWSER_GROUP === 'compatibility' ? { workers: 1 } : {};
const compatibilitySpecs = [
  '**/sky/village/entrance.spec.ts',
  '**/portfolio/compatibility.spec.ts',
  '**/portfolio/cv.spec.ts',
  '**/portfolio/engineering.spec.ts',
  '**/portfolio/standalone.spec.ts',
  '**/sky/experiences/nursery-loading.spec.ts',
  '**/sky/experiences/portrait.spec.ts',
  '**/sky/experiences/visitor.spec.ts',
  '**/sky/experiences/moonkeeper.spec.ts',
  '**/sky/experiences/wind.spec.ts',
  '**/sky/experiences/train.spec.ts',
];

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  timeout: 45_000,
  reporter: 'line',
  use: { baseURL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: {
    command: 'npx --no-install tsx scripts/build/serve.ts',
    url: baseURL,
    timeout: 30_000,
    reuseExistingServer: false,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          ...(executablePath ? { executablePath } : {}),
          args: ['--enable-unsafe-swiftshader'],
        },
      },
    },
    {
      name: 'firefox',
      ...engineLimit,
      testMatch: compatibilitySpecs,
      use: devices['Desktop Firefox'],
    },
    {
      name: 'webkit',
      ...engineLimit,
      testMatch: ['**/sky/rendering/encounters.spec.ts', ...compatibilitySpecs],
      use: devices['Desktop Safari'],
    },
  ],
});
