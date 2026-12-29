// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import { engineeringPages, localizedPages } from '@/seo/site';
import {
  checkEngineeringRoute,
  checkInvitation,
  engineeringBudgetIssues,
  sharedWithEngineering,
} from '../../../scripts/performance/engineering';
import { performanceReport } from '../../../scripts/performance/performance-report';
import {
  performanceAccounting,
  requestIssues,
  type Ownership,
  type SessionEvent,
} from '../../../scripts/performance/performance-accounting';

const base = '/portfolio/';
const script = '_astro/Engineering.astro_astro_type_script_index_0_lang.12345678.js';
const style = '_astro/Engineering.12345678.css';
const bay = 'media/lantern-bay.webp';
const station = 'media/lantern-station.webp';
const poster = 'media/starry-night-1080.avif';
const invitation =
  '<img loading="lazy" fetchpriority="low" src="/portfolio/media/constellations.webp">';
const article = [
  '<script type="module" src="/portfolio/' + script + '"></script>',
  '<link rel="stylesheet" href="/portfolio/' + style + '">',
  '<svg><image href="/portfolio/' +
    poster +
    '" data-fallback="/portfolio/media/starry-night.jpg"></image></svg>',
  '<img data-src="/portfolio/' + bay + '">',
  '<img data-src="/portfolio/' + station + '">',
].join('');

function measure(omit?: string) {
  const directory = mkdtempSync(join(tmpdir(), 'engineering-performance-'));
  try {
    const files: Record<string, string> = {
      [script]: 'export const active = true;',
      [style]: '.test {display: block}',
      [poster]: 'picture',
      [bay]: 'bay',
      [station]: 'train',
      'media/constellations.webp': 'invite',
    };
    for (const { file, locale } of localizedPages) files[file] = invitation + locale;
    for (const { file, locale } of engineeringPages) files[file] = article + locale;
    for (const [file, body] of Object.entries(files)) {
      if (file === omit) continue;
      const target = join(directory, file);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, body);
    }
    return performanceReport(directory, base);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

const report = measure();
const storyOnly = new Set([
  script,
  style,
  bay,
  station,
  ...engineeringPages.map(({ file }) => file),
]);
const ownership: Ownership = {
  files: new Map(
    report.files.map(({ path, sha256 }) => [
      path,
      {
        sha256,
        owner: storyOnly.has(path) ? 'engineering' : 'page',
        ...(path.endsWith('.html') ? { route: path } : {}),
        ...(sharedWithEngineering(path) ? { consumers: ['engineering'] } : {}),
      },
    ]),
  ),
  modules: new Map([['stories.ts', 'engineering']]),
  templates: new Map(report.routes.map((r) => [r.file, r.templateSha256])),
};
const chunks = [
  {
    file: script,
    imports: [],
    dynamic: [],
    modules: [{ id: 'stories.ts', bytes: 24 }],
  },
];

it('requires all locales while keeping the story closure out of homepage delivery', () => {
  expect(report.engineering.map(({ file }) => file)).toEqual([
    'engineering/index.html',
    'id/engineering/index.html',
    'zh/engineering/index.html',
  ]);
  expect(() => measure('id/engineering/index.html')).toThrow(
    'Missing localized document',
  );
  expect(() => measure(script)).toThrow('Missing entry dependency');
  for (const route of report.routes) {
    checkInvitation(route, base);
    expect(route.entry).toEqual([route.file]);
    for (const attrs of [
      { loading: 'eager' },
      { fetchpriority: 'high' },
      { srcset: 'other.webp' },
    ]) {
      const invalid = structuredClone(route);
      const [image] = invalid.images;
      if (!image) throw new Error('Missing invitation');
      Object.assign(image.attrs, attrs);
      expect(() => {
        checkInvitation(invalid, base);
      }).toThrow('lazy invitation');
    }
  }
  for (const route of report.engineering) {
    expect(route.entry).toEqual([route.file, script, style]);
    checkEngineeringRoute(route, base);
    expect(() => {
      checkEngineeringRoute({ ...route, eager: [script, 'home.css'] }, base);
    }).toThrow('entry');
    const hint = {
      rel: ['preload'],
      href: bay,
      as: 'image',
      sizes: undefined,
      srcset: undefined,
    };
    expect(() => {
      checkEngineeringRoute({ ...route, preloads: [hint] }, base);
    }).toThrow('preload');
    const eager = { tag: 'img', attrs: { src: base + bay } };
    expect(() => {
      checkEngineeringRoute({ ...route, images: [eager] }, base);
    }).toThrow('Unexpected Engineering image');
    expect(() => {
      checkEngineeringRoute({ ...route, images: [] }, base);
    }).toThrow('Missing Engineering image');
  }
});

it('checks every Engineering limit independently in every language', () => {
  expect(engineeringBudgetIssues(report.engineering)).toEqual([]);
  for (const route of structuredClone(report.engineering)) {
    for (const [field, key, limit] of [
      ['text', 'brotli', 24576],
      ['html', 'brotli', 12288],
      ['javascript', 'brotli', 8192],
      ['stylesheets', 'brotli', 8192],
      ['javascript', 'raw', 24576],
      ['stylesheets', 'raw', 32768],
    ] as const) {
      route[field][key] = limit;
      expect(engineeringBudgetIssues([route])).toEqual([]);
      route[field][key]++;
      expect(engineeringBudgetIssues([route])).toHaveLength(1);
      route[field][key] = limit;
    }
  }
});

it('rejects cross-document requests after selections, charges shared media to each cold visit and keeps template locks', () => {
  const route = 'engineering/index.html';
  expect(sharedWithEngineering('_astro/manrope-variable.ABCDefgh.woff2')).toBe(true);
  expect(sharedWithEngineering('media/starry-night-1440.avif')).toBe(false);
  const requests: SessionEvent[] = [script, bay, poster].map((path) => ({
    kind: 'request',
    path,
    generation: 1,
  }));
  expect(requestIssues(ownership, route, requests)).toEqual([]);
  expect(
    requestIssues(ownership, 'index.html', [
      { kind: 'select', owner: 'engineering', generation: 1 },
      ...requests,
    ]),
  ).toEqual(['Unselected resource: ' + script, 'Unselected resource: ' + bay]);
  expect(
    requestIssues(ownership, route, [
      { kind: 'request', path: 'media/constellations.webp' },
    ]),
  ).toEqual(['Unselected resource: media/constellations.webp']);
  const { issues, distribution } = performanceAccounting(report, chunks, ownership);
  expect(issues).toEqual([]);
  expect(distribution.find((d) => d.owner === 'page')?.total.binary).toBe(13);
  const cost = distribution.find((d) => d.owner === 'engineering');
  expect(cost?.total.binary).toBe(15);
  expect(cost?.routes.map((r) => r.file)).toEqual(engineeringPages.map((p) => p.file));
  const altered = structuredClone(report);
  const [story] = altered.engineering;
  const [home] = altered.routes;
  if (!story || !home) throw new Error('Missing fixture');
  story.templateSha256 = 'changed';
  home.entry.push(script);
  expect(performanceAccounting(altered, chunks, ownership).issues).toEqual(
    expect.arrayContaining([
      'Changed template content: ' + route,
      'Automatic dependency: ' + script,
    ]),
  );
});
