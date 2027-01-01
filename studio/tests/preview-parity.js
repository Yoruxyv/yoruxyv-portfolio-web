// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Opt-in integration check. Run from studio/ with
// node --import ./src/server/register.js tests/preview-parity.js
// Two intentional builds: an ordinary, independently edited portfolio and
// Studio's rendering of the unmodified source. Compare actual document content.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { buildPortfolio } from '../src/preview/render.js';
import { withPortfolio, run } from '../src/server/workspace.js';
import { start } from '../src/server/start.js';
import { verifyRefresh } from './preview-refresh.js';

const edits = {
  project: 'Draft project · alignment & focus',
  story: 'Draft contribution · typography & punctuation',
  profile: 'Draft profile · editorial preview',
};
const locales = ['en', 'id', 'zh'];
async function independent(work) {
  const read = async (name) =>
    JSON.parse(await readFile(join(work, 'src', name + '.json'), 'utf8'));
  const write = async (name, value) =>
    writeFile(join(work, 'src', name + '.json'), JSON.stringify(value));
  const projects = await read('content/projects');
  const [story] = (await read('content/stories')).stories;
  const profile = await read('content/profile');
  const flagship = projects.projects.find(
    (p) => p.highlighted && p.card?.variant === 'featured',
  );
  const restored = projects.projects.find((p) => !p.highlighted && p.card?.evidence);
  const edit = async (ref, value) => {
    const [name, ...key] = ref.slice('@i18n:'.length).split('.');
    const path = 'i18n/locales/en/' + name;
    const catalog = await read(path);
    assert.ok(Object.hasOwn(catalog, key.join('.')));
    catalog[key.join('.')] = value;
    await write(path, catalog);
  };
  await edit(flagship.card.description, edits.project);
  await edit(story.title, edits.story);
  await edit(profile.introduction, edits.profile);
  flagship.card.variant = 'standard';
  restored.card.variant = 'featured';
  restored.highlighted = true;
  projects.projects = [restored, ...projects.projects.filter((p) => p !== restored)];
  await write('content/projects', projects);
  await buildPortfolio(work, false, run);
  const pages = {};
  for (const lang of locales)
    pages[lang] = await readFile(
      join(work, 'dist', lang === 'en' ? '' : lang, 'index.html'),
      'utf8',
    );
  return { pages, restored: restored.id };
}

// Read both trees with the same native browser DOM API. Exclude dynamic
// visibility flags and lazy image activation, retaining their actual URLs.
function compare(source) {
  function extract(root) {
    const nodes = (selector) => [...root.querySelectorAll(selector)];
    const labels = (selector) => nodes(selector).map((n) => n.textContent.trim());
    const cards = nodes('.project-grid article:not([data-away])').map((el) => {
      const image =
        el.querySelector('[data-inspect] img') ??
        el.querySelector('[data-inspect] template').content.querySelector('img');
      const panel = root.getElementById('evidence-' + el.id).content;
      return {
        id: el.id,
        featured: el.classList.contains('project-featured'),
        mobile: el.classList.contains('project-mobile'),
        content: el.querySelector('.project-copy').textContent,
        image: [
          image.getAttribute('src'),
          image.alt,
          image.getAttribute('width'),
          image.getAttribute('height'),
        ],
        tech: [...el.querySelectorAll('.project-tech img')].map((n) =>
          n.getAttribute('src'),
        ),
        evidence: panel.querySelector('[data-studio-panel="overview"]').textContent,
        links: [...panel.querySelectorAll('a')].map((n) => n.getAttribute('href')),
      };
    });
    return {
      cards,
      counts: labels('.hero-proof strong'),
      projectHeading: labels('#projects .section-heading > p'),
      profile: labels(
        '.hero-eyebrow,.hero-description,.profile-location,#about-title + p,#about-title + p + p,.about-details strong',
      ),
      stories: nodes('.story-card:not([data-away])').map((el) => ({
        text: el.textContent,
        spark: el.querySelector('.story-bottom svg path').getAttribute('d'),
        panel: root.getElementById('evidence-' + el.id).content.textContent,
      })),
      archive: labels('.repo-stars,.pr-id'),
    };
  }
  const baseline = new globalThis.DOMParser().parseFromString(source, 'text/html');
  return [extract(baseline), extract(globalThis.document)];
}

async function verify(page, origin, expected) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const action = (id) =>
    page
      .locator('[data-do="' + id + '"]')
      .first()
      .click();
  const edit = (name, value) =>
    page.locator('[data-field="' + name + ':en"]').fill(value);
  await page.goto(origin);
  await page.locator('#waiting[hidden]').waitFor({ state: 'attached' });
  const frame = page.frameLocator('#device iframe');
  const currentPreview = () =>
    page.frames().find((f) => f.parentFrame() === page.mainFrame());
  // Save the next real edit, then deliver that same revision late, after
  // the structural and profile edits. No timing assumption about the queue.
  await currentPreview().evaluate((editorOrigin) => {
    const capture = (event) => {
      if (event.origin !== editorOrigin || event.source !== globalThis.parent) return;
      const { data } = event;
      if (data?.kind === 'draft') {
        globalThis.oldEdit = data;
        globalThis.removeEventListener('message', capture);
      }
    };
    globalThis.addEventListener('message', capture);
  }, origin);
  await edit('description', edits.project);
  await action('project:' + expected.restored);
  await action('feature');
  await action('promote:keep');
  await action('nav:contrib');
  await page.locator('.pinned .storybtn').first().click();
  await edit('title', edits.story);
  await action('nav:profile');
  await edit('introduction', edits.profile);
  await frame.locator('.hero-description').filter({ hasText: edits.profile }).waitFor();
  const previous = await currentPreview().evaluate((editorOrigin) => {
    const stale = globalThis.oldEdit;
    globalThis.addEventListener('message', (event) => {
      if (event.origin !== editorOrigin || event.source !== globalThis.parent) return;
      const { data } = event;
      if (data?.kind === 'draft' && data.rev === stale.rev) globalThis.replayed = true;
    });
    return stale;
  }, origin);
  assert.ok(previous.rev > 0);
  await page.evaluate((stale) => {
    const iframe = globalThis.document.querySelector('#device iframe');
    iframe.contentWindow.postMessage(stale, new URL(iframe.src).origin);
  }, previous);
  await currentPreview().waitForFunction(() => globalThis.replayed);
  for (const lang of locales) {
    if (lang !== 'en') await action('lang:' + lang);
    await frame
      .locator(
        'html[lang="' +
          (lang === 'zh' ? 'zh-Hans' : lang) +
          '"] #project-' +
          expected.restored +
          '.project-featured',
      )
      .waitFor();
    const [reference, actual] = await currentPreview().evaluate(
      compare,
      expected.pages[lang],
    );
    assert.deepEqual(actual, reference);
    console.log('PASS independent Astro and live draft markup', lang);
  }
  assert.deepEqual(errors, []);
}

const expected = await withPortfolio(independent);
const server = await start({ port: 4354, offline: true });
try {
  const browser = await chromium.launch({
    executablePath: process.env.PORTFOLIO_CHROME,
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    await verify(page, server.editorOrigin, expected);
    await page.locator('[data-do="lang:en"]').first().click();
    await verifyRefresh(page, server);
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
