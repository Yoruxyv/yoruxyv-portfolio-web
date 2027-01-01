// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { lstat, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, relative, sep } from 'node:path';

const client = new URL('../client/', import.meta.url);
const scripts = new Map([
  ['/bridge.css', new URL('bridge.css', client)],
  ['/bridge.js', new URL('bridge.js', client)],
  ['/bindings/dom.js', new URL('./bindings/dom.js', import.meta.url)],
  ['/bindings/projects.js', new URL('./bindings/projects.js', import.meta.url)],
  ['/bindings/stories.js', new URL('./bindings/stories.js', import.meta.url)],
]);

// Only the disposable copy is eligible for preview inputs. Leave the real
// catalog, application source, output directory and normal Astro config alone.
async function expandCatalog(work, data) {
  const cache = await realpath(new URL('../../.cache/', import.meta.url));
  const path = join(work, 'src/content/projects.json');
  const file = await lstat(path);
  const local = relative(cache, await realpath(path)).split(sep);
  if (
    !file.isFile() ||
    file.nlink !== 1 ||
    local.length !== 4 ||
    !local[0].startsWith('preview-') ||
    local.slice(1).join('/') !== 'src/content/projects.json'
  )
    throw new Error('Expected a private portfolio copy for rendering.');
  const catalog = JSON.parse(await readFile(path, 'utf8'));
  const cards = catalog.projects.filter((p) => p.card);
  if (!cards.length) throw new Error('The catalog has no cards for the preview.');
  // Ask Astro for every existing card and its bound evidence, including
  // hidden projects. Its real TechnologyIcon and sprite generator also
  // prepare the editor's supported marks. The bridge keeps these in memory
  // and projects the selected order before revealing the preview.
  for (const p of cards) {
    if (!p.highlighted && p.card.variant === 'featured') p.card.variant = 'standard';
    p.highlighted = true;
  }
  cards[0].card.tech = data.tech;
  await writeFile(path, JSON.stringify(catalog));
}

/** Produce a static rendering using the portfolio workspace's own Astro binary. */
export async function buildPortfolio(work, live, run) {
  const require = createRequire(join(work, 'package.json'));
  const astro = join(dirname(require.resolve('astro/package.json')), 'bin/astro.mjs');
  await run([astro, 'build'], {
    cwd: work,
    env: {
      ASTRO_TELEMETRY_DISABLED: '1',
      PORTFOLIO_BASE: '/',
      PORTFOLIO_ALLOW_INDEXING: '0',
      PORTFOLIO_REQUIRE_LIVE: live ? '1' : '0',
    },
  });
}

export function instrument(html, editorOrigin, inventory) {
  if (
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(editorOrigin) ||
    URL.parse(editorOrigin)?.origin !== editorOrigin
  )
    throw new Error('Expected a loopback editor origin.');
  const head = /<head>(?:\s*<meta charset=[^>]+>)?/i;
  if (!head.test(html)) throw new Error('Expected an Astro page with a head.');
  // Register before the site's entry point so new story slots also receive
  // the portfolio's own evidence controls, keyboard handlers and focus logic.
  const setup = encodeURIComponent(JSON.stringify(inventory ?? {}));
  const boot = `<script type="module" src="/bridge.js" data-editor="${editorOrigin}" data-inventory="${setup}"></script><link rel="stylesheet" href="/bridge.css">`;
  // Keep the original character encoding declaration in the first 1024 bytes.
  return html.replace(head, (start) => start + boot);
}

/** Publish a fresh allowlist only after the entire build and verification succeed. */
export async function render({ work, data, run, live, editorOrigin }) {
  await expandCatalog(work, data);
  await buildPortfolio(work, live, run);
  const files = new Map();
  const root = join(work, 'dist');
  const cards = data.projects.projects.filter((p) => p.card);
  function inventory(key) {
    const home = /^\/(?:(id|zh)\/)?index\.html$/.exec(key);
    if (!home) return { version: data.built };
    const copy = data.texts[home[1] ?? 'en'].projects;
    return {
      version: data.built,
      tech: data.tech,
      firstTech: cards[0].card.tech,
      visible: cards.filter((p) => p.highlighted).map((p) => p.id),
      intro: {
        introduction: copy.introduction,
        fourHighlighted: copy.fourHighlighted,
        highlightedCount: copy.highlightedCount,
        trademark: copy.trademark,
        flutterDisclaimer: copy.flutterDisclaimer,
      },
    };
  }
  async function collect(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        await collect(path);
        continue;
      }
      if (!entry.isFile())
        throw new Error('Unexpected file type in the isolated build.');
      const key = '/' + relative(root, path).split(sep).join('/');
      const bytes = await readFile(path);
      files.set(
        key,
        key.endsWith('.html')
          ? Buffer.from(instrument(bytes.toString(), editorOrigin, inventory(key)))
          : bytes,
      );
    }
  }
  await collect(root);
  for (const prefix of ['/', '/id/', '/zh/']) {
    const html = files.get(prefix + 'index.html')?.toString();
    if (
      !html?.includes('id="work-dialog"') ||
      !html.includes('class="project-grid"') ||
      [...html.matchAll(/class="repo-group /g)].length !==
        data.live.repositories.length ||
      data.projects.projects.some(
        (p) => p.card && !html.includes('id="project-' + p.id + '"'),
      ) ||
      data.stories.stories.some((s) => !html.includes('data-open-story="' + s.id + '"'))
    )
      throw new Error('The preview does not match the selected editorial data.');
  }
  for (const [key, source] of scripts) {
    if (files.has(key))
      throw new Error('Private preview route collides with a public file.');
    files.set(key, await readFile(source));
  }
  return files;
}
