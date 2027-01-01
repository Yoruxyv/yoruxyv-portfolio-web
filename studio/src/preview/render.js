// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { constants } from 'node:fs';
import { lstat, open, readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname, join, relative, sep } from 'node:path';
import { assertPrivateDirectory, cache } from '../server/workspace.js';

const client = new URL('../client/', import.meta.url);
const scripts = new Map([
  ['/bridge.css', new URL('bridge.css', client)],
  ['/bridge.js', new URL('bridge.js', client)],
  ['/bindings/dom.js', new URL('./bindings/dom.js', import.meta.url)],
  ['/bindings/projects.js', new URL('./bindings/projects.js', import.meta.url)],
  ['/bindings/stories.js', new URL('./bindings/stories.js', import.meta.url)],
]);

function expandedCatalog(data) {
  // Use the same validated input as the editor. Never mutate the baseline.
  const catalog = structuredClone(data.projects);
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
  return JSON.stringify(catalog);
}

async function verifyCatalog(work, path, handle) {
  await assertPrivateDirectory(work, path);
  const file = await handle.stat({ bigint: true });
  const named = await lstat(path, { bigint: true });
  if (
    !file.isFile() ||
    !named.isFile() ||
    file.nlink !== 1n ||
    named.nlink !== 1n ||
    file.dev !== named.dev ||
    file.ino !== named.ino
  )
    throw new Error('Expected a private project catalog without additional links.');
}

// Open without truncating. Even where O_NOFOLLOW is unavailable, the
// validated handle is the only destination for both truncation and writing.
async function expandCatalog(work, data) {
  if (dirname(work) !== cache || !basename(work).startsWith('preview-'))
    throw new Error('Expected a private portfolio copy for rendering.');
  const path = join(work, 'src/content/projects.json');
  await assertPrivateDirectory(work, dirname(path));
  const contents = expandedCatalog(data);
  const flags =
    constants.O_WRONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);
  const handle = await open(path, flags);
  try {
    await verifyCatalog(work, path, handle);
    await handle.truncate(0);
    await handle.writeFile(contents);
  } finally {
    await handle.close();
  }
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

function inventoryFor(key, data) {
  const home = /^\/(?:(id|zh)\/)?index\.html$/.exec(key);
  if (!home) return { version: data.built };
  const cards = data.projects.projects.filter((p) => p.card);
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

async function* outputFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* outputFiles(path);
    else if (entry.isFile()) yield path;
    else throw new Error('Unexpected file type in the isolated build.');
  }
}

async function collect(root, data, editorOrigin) {
  const files = new Map();
  for await (const path of outputFiles(root)) {
    const key = '/' + relative(root, path).split(sep).join('/');
    const bytes = await readFile(path);
    files.set(
      key,
      key.endsWith('.html')
        ? Buffer.from(
            instrument(bytes.toString(), editorOrigin, inventoryFor(key, data)),
          )
        : bytes,
    );
  }
  return files;
}

function verifyPage(html, data) {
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

async function addBridge(files) {
  for (const [key, source] of scripts) {
    if (files.has(key))
      throw new Error('Private preview route collides with a public file.');
    files.set(key, await readFile(source));
  }
}

/** Publish a fresh allowlist only after the entire build and verification succeed. */
export async function render({ work, data, run, live, editorOrigin }) {
  await expandCatalog(work, data);
  await buildPortfolio(work, live, run);
  const files = await collect(join(work, 'dist'), data, editorOrigin);
  for (const prefix of ['/', '/id/', '/zh/'])
    verifyPage(files.get(prefix + 'index.html')?.toString(), data);
  await addBridge(files);
  return files;
}
