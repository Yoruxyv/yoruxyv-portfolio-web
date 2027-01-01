// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { captions } from '@/sky/build/captions.ts';
import { readingStyles } from './scripts/build/reading-styles.mjs';
import { isStudioModule } from './scripts/architecture/workspace.ts';
import { trainIntent } from './scripts/build/train-intent.ts';
import { captureClientChunks } from './scripts/performance/performance-accounting.ts';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import { siteBase } from './scripts/build/site-base.ts';
import { canonicalHome } from '@/seo/site.ts';

const project = fileURLToPath(new URL('./', import.meta.url));
// The native Git integration collects dist at the repository root. The Actions
// prebuilt release and local development keep their existing app-relative output.
const nativePreview =
  process.env.VERCEL === '1' && process.env.VERCEL_ENV === 'preview';
const visualFixture = process.env.PORTFOLIO_VISUAL_CONTENT === '1';
if (visualFixture && process.env.PORTFOLIO_REQUIRE_LIVE === '1') {
  throw new Error('Visual fixtures require an offline build.');
}
const fixtureDirectory = fileURLToPath(
  new URL('./tests/fixtures/visual/', import.meta.url),
).replaceAll('\\', '/');

export default defineConfig({
  outDir: nativePreview ? '../dist' : './dist',
  integrations: [trainIntent(), captureClientChunks()],
  vite: {
    server: {
      fs: {
        allow: [project, fileURLToPath(new URL('../node_modules/', import.meta.url))],
      },
    },
    plugins: [
      {
        name: 'portfolio-workspace-boundary',
        enforce: 'pre',
        load(id) {
          if (isStudioModule(project, id))
            this.error('Private Studio modules cannot enter the portfolio.');
          return null;
        },
      },
    ],
    css: { postcss: { plugins: [readingStyles] } },
    define: { __ATLAS_CAPTIONS__: JSON.stringify(captions) },
    build: { modulePreload: false },
    resolve: {
      alias: visualFixture
        ? [
            {
              find: /^@\/content\/(profile|projects|stories|provenance)\.json$/,
              replacement: fixtureDirectory + '$1.json',
            },
          ]
        : [],
    },
  },
  output: 'static',
  scopedStyleStrategy: 'where',
  base: siteBase(process.env.PORTFOLIO_BASE),
  site: canonicalHome().origin,
  build: { inlineStylesheets: 'never' },
});
