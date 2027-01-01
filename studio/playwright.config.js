// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
import { defineConfig } from '@playwright/test';
const port = 4340;
const baseURL = 'http://127.0.0.1:' + port;
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.js',
  forbidOnly: true,
  retries: 0,
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  reporter: 'list',
  use: { baseURL, viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' },
  projects: ['chromium', 'firefox', 'webkit'].map((browserName) => ({
    name: browserName,
    use: {
      browserName,
      launchOptions:
        browserName === 'chromium' && !process.env.CI && process.env.PORTFOLIO_CHROME
          ? { executablePath: process.env.PORTFOLIO_CHROME }
          : {},
    },
  })),
  webServer: {
    command:
      'node --import ./src/server/register.js src/server/start.js --offline --port ' +
      port,
    url: baseURL + '/status',
    timeout: 180000,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10000 },
  },
});
