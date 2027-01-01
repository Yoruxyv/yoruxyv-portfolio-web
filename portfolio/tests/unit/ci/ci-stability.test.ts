// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { z } from 'zod';
import { transientAptFailure } from '../../../scripts/ci/browser-runtime';
import {
  affectsRendering,
  auditOutcome,
  auditsAuthoredLinks,
  checkedArtifactFiles,
  classifyLink,
  classifyReport,
  completePrInventory,
  introducedUrls,
  normalizeUrl,
  planPrelaunchScan,
  planPrScan,
  renderedInventory,
} from '../../../scripts/links/external-links';

it('audits the Studio guide as authored text without treating it as public output', () => {
  for (const path of [
    'README.md',
    'studio/README.md',
    'docs/architecture/overview.md',
  ]) {
    expect(auditsAuthoredLinks(path), path).toBe(true);
    expect(affectsRendering(path), path).toBe(false);
  }
  expect(auditsAuthoredLinks('studio/.cache/README.md')).toBe(false);
  expect(auditsAuthoredLinks('studio/src/client/app.js')).toBe(false);
});

it('requires rendered URLs across the portfolio move and isolates unrelated source trees', () => {
  for (const path of [
    'src/content/projects.json',
    'portfolio/src/content/projects.json',
    'portfolio/scripts/build/site-base.ts',
    'portfolio/astro.config.mjs',
    'portfolio/public/media/cover.webp',
    'package.json',
    'portfolio/package.json',
    'package-lock.json',
  ])
    expect(affectsRendering(path), path).toBe(true);
  for (const path of [
    'README.md',
    'docs/architecture/boundaries.md',
    'studio/src/index.ts',
    'studio/package.json',
    'portfolio/tests/unit/content.test.ts',
  ])
    expect(affectsRendering(path), path).toBe(false);
});

it('retries known APT transport errors and surfaces package resolution failures immediately', () => {
  expect(transientAptFailure('Err:1  503 Service Unavailable [IP: 8.8.8.8 80]')).toBe(
    true,
  );
  expect(transientAptFailure('Temporary failure resolving archive.ubuntu.com')).toBe(
    true,
  );
  expect(transientAptFailure('E: Unable to locate package libavcodec62')).toBe(false);
  expect(
    transientAptFailure(
      'Connection timed out\nE: libgtk-4-1 has no installation candidate',
    ),
  ).toBe(false);
});

it('checks new and changed destinations once and rejects URLs with credentials', () => {
  const known = 'https://github.com/owner/repo';
  expect(
    introducedUrls([known], [known, known + '/pull/1', known + '/pull/1']),
  ).toEqual([known + '/pull/1']);
  expect(normalizeUrl(known + '#readme')).toBe(known);
  expect(normalizeUrl('https://user:secret@github.com/owner')).toBeUndefined();
  expect(normalizeUrl('file:///tmp')).toBeUndefined();
});

it('uses matching rendered URLs for incremental scans and covers a missing inventory explicitly', () => {
  const old = 'https://example.org/old';
  const introduced = 'https://example.org/new';
  const generated = 'https://example.org/generated';
  const existingRendered = 'https://example.org/unchanged';
  const before = [old, existingRendered];
  const after = [old, introduced, introduced];
  const inventory = [introduced, generated, existingRendered];

  expect(planPrScan(before, after, inventory, false)).toEqual({
    urls: [introduced],
    rendered: 1,
  });
  expect(planPrScan(before, after, inventory, true)).toEqual({
    urls: [generated, introduced],
    rendered: 2,
  });
  expect(planPrScan(before, after, [], true)).toEqual({
    urls: [introduced],
    rendered: 0,
  });
});

it('requires exact revision and three fresh production observations', () => {
  const now = Date.parse('2026-12-10T04:37:00Z');
  const observedAt = '2026-12-10T03:24:00Z';
  const inventory = {
    revision: 'main',
    production: true,
    observations: [observedAt, observedAt, observedAt],
    urls: ['https://github.com/Yoruxyv/tachyron'],
  };
  expect(renderedInventory(inventory, 'main', true, now)).toEqual({
    urls: inventory.urls,
    localFiles: null,
  });
  expect(() => renderedInventory(inventory, 'other', true, now)).toThrow('revision');
  expect(() => renderedInventory(inventory, 'main', false, now)).toThrow('mode');
  expect(() =>
    renderedInventory(inventory, 'main', true, now + 37 * 3_600_000),
  ).toThrow('stale');
  expect(() =>
    renderedInventory({ ...inventory, observations: [observedAt] }, 'main', true, now),
  ).toThrow('observations');
  expect(() =>
    renderedInventory({ ...inventory, urls: ['file:///tmp'] }, 'main', true, now),
  ).toThrow('Malformed');
  expect(() =>
    renderedInventory(
      { ...inventory, localFiles: ['../index.html'] },
      'main',
      true,
      now,
    ),
  ).toThrow('invalid artifact filenames');
});

it('requires nonempty rendered coverage and every page and sharing card on full PRs', () => {
  const urls = ['https://yoruxyv.dev/'];
  const localFiles = [
    'index.html',
    'id/index.html',
    'zh/index.html',
    'engineering/index.html',
    'id/engineering/index.html',
    'zh/engineering/index.html',
    'privacy/index.html',
    'id/privacy/index.html',
    'zh/privacy/index.html',
    'social-card.jpg',
    'social-card-id.jpg',
    'social-card-zh.jpg',
  ];
  expect(completePrInventory({ urls, localFiles })).toBe(true);
  expect(completePrInventory(undefined)).toBe(false);
  expect(completePrInventory({ urls, localFiles: null })).toBe(false);
  expect(completePrInventory({ urls: [], localFiles })).toBe(false);
  for (const missing of localFiles)
    expect(
      completePrInventory({
        urls,
        localFiles: localFiles.filter((f) => f !== missing),
      }),
    ).toBe(false);
});

const canonical = 'https://yoruxyv.github.io/hans-portfolio-web/';
const socialCard = canonical + 'social-card.jpg';

it('makes only the two exact undeployed targets local checks and restores public checks at launch', () => {
  const other = [
    canonical + 'missing',
    canonical + 'social-card.jpg?variant=2',
    'https://yoruxyv.github.io/another-project/',
    'https://portfolio.example/',
  ];
  const urls = [canonical, socialCard, ...other];
  const inventory = { urls, localFiles: ['index.html', 'social-card.jpg'] };
  expect(planPrelaunchScan(urls, inventory, true)).toEqual({
    urls: other,
    local: [
      { url: canonical, file: 'index.html', status: 'verified' },
      { url: socialCard, file: 'social-card.jpg', status: 'verified' },
    ],
  });
  expect(planPrelaunchScan(urls, inventory, false)).toEqual({ urls, local: [] });
});

it('reports partial pre-launch coverage and checks non-empty artifact files with exact case', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'portfolio-prelaunch-'));
  try {
    await writeFile(join(directory, 'index.html'), '<!doctype html>');
    await writeFile(join(directory, 'Social-card.jpg'), 'not the expected filename');
    await writeFile(join(directory, 'unrelated.txt'), 'not in the mapping');
    expect(checkedArtifactFiles(directory)).toEqual(['index.html']);
    await rm(join(directory, 'Social-card.jpg'));
    await writeFile(join(directory, 'social-card.jpg'), '');
    const inventory = {
      urls: [canonical, socialCard],
      localFiles: checkedArtifactFiles(directory),
    };
    expect(
      planPrelaunchScan([], inventory, true).local.map(({ status }) => status),
    ).toEqual(['verified', 'missing']);
    expect(planPrelaunchScan([socialCard], undefined, true)).toEqual({
      urls: [],
      local: [{ url: socialCard, file: 'social-card.jpg', status: 'unavailable' }],
    });
    await writeFile(join(directory, 'social-card.jpg'), 'non-empty asset');
    expect(checkedArtifactFiles(directory).sort()).toEqual([
      'index.html',
      'social-card.jpg',
    ]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it('verifies only exact unpublished locale URLs from the PR artifact', () => {
  const locale = 'https://yoruxyv.dev/zh/';
  const card = 'https://yoruxyv.dev/social-card-zh.jpg?v=2';
  const other = 'https://yoruxyv.dev/zh/elsewhere';
  const urls = [locale, card, other];
  const inventory = { urls, localFiles: ['zh/index.html'] };
  expect(planPrelaunchScan(urls, inventory, false, true)).toEqual({
    urls: [other],
    local: [
      { url: locale, file: 'zh/index.html', status: 'verified' },
      { url: card, file: 'social-card-zh.jpg', status: 'missing' },
    ],
  });
  expect(planPrelaunchScan(urls, inventory, false)).toEqual({ urls, local: [] });
});

it('distinguishes broken destinations, retryable responses, and inconclusive responses', () => {
  expect(classifyLink({ code: 404, text: 'Not found' })).toBe('broken');
  expect(classifyLink({ code: 410, text: 'Gone' })).toBe('broken');
  expect(classifyLink({ code: 429, text: 'Rate limit' })).toBe('transient');
  expect(classifyLink({ code: 503, text: 'Unavailable' })).toBe('transient');
  expect(classifyLink({ text: 'Timeout' }, true)).toBe('transient');
  expect(classifyLink({ code: 403, text: 'Forbidden' })).toBe('inconclusive');
});

const linkedin = 'https://www.linkedin.com/in/hans-valerie';
const instagram = 'https://www.instagram.com/Yoruxyv/';
const moma = 'https://www.moma.org/collection/works/79802';

it('keeps both responses from run 50798473712 in the inconclusive count', () => {
  const errors = [
    { url: linkedin, status: { code: 999, text: '999' } },
    { url: moma, status: { code: 403, text: 'Forbidden' } },
  ];
  const report = {
    total: 231,
    successful: 229,
    errors: 2,
    timeouts: 0,
    excludes: 0,
    unknown: 0,
    unsupported: 0,
    error_map: { stdin: errors },
    timeout_map: {},
    excluded_map: {},
  };
  const result = classifyReport(report, 231, 2);
  expect(result.excluded).toEqual([]);
  expect(result.failed).toEqual(
    errors.map((entry) => ({ ...entry, kind: 'inconclusive', timedOut: false })),
  );
  expect(auditOutcome('full', result.failed)).toMatchObject({
    broken: 0,
    inconclusive: 2,
    review: result.failed,
    failed: false,
  });
  const status = { code: 403, text: 'Timed out' };
  const timeout = {
    url: moma,
    status,
    kind: classifyLink(status, true),
    timedOut: true,
  };
  expect(auditOutcome('full', [...result.failed, timeout]).failed).toBe(true);
});

it('keeps the exact Instagram 429 rate limit visible for manual review', () => {
  const entry = { url: instagram, status: { code: 429, text: 'Too Many Requests' } };
  const report = {
    total: 1,
    successful: 0,
    errors: 1,
    timeouts: 0,
    excludes: 0,
    unknown: 0,
    unsupported: 0,
    error_map: { stdin: [entry] },
    timeout_map: {},
    excluded_map: {},
  };
  const { failed } = classifyReport(report, 1, 2);
  expect(failed).toEqual([{ ...entry, kind: 'transient', timedOut: false }]);
  expect(auditOutcome('full', failed)).toEqual({
    broken: 0,
    inconclusive: 1,
    review: failed,
    failed: false,
  });
  const timeout = classifyReport(
    {
      ...report,
      errors: 0,
      timeouts: 1,
      error_map: {},
      timeout_map: report.error_map,
    },
    1,
    2,
  );
  expect(auditOutcome('full', [...failed, ...timeout.failed])).toEqual({
    broken: 0,
    inconclusive: 2,
    review: failed,
    failed: true,
  });
});

it.each([
  [instagram, 403],
  [instagram, 503],
  [instagram + '?other=1', 429],
  ['https://www.instagram.com/another-person/', 429],
  [linkedin, 403],
  [moma, 999],
  [linkedin + '/', 999],
  [moma + '?other=1', 403],
  ['https://www.linkedin.com/in/another-person', 999],
  ['https://www.moma.org/collection/works/79803', 403],
  ['https://example.org/', 403],
  [moma, 429],
  [linkedin, 503],
] as const)('keeps full audits strict for %s with HTTP %i', (url, code) => {
  const status = { code, text: 'Unresolved' };
  const findings = [{ url, status, kind: classifyLink(status), timedOut: false }];
  expect(auditOutcome('full', findings)).toEqual({
    broken: 0,
    inconclusive: 1,
    review: [],
    failed: true,
  });
  expect(auditOutcome('pr', findings).failed).toBe(false);
  expect(auditOutcome('daily', findings).failed).toBe(false);
});

it.each(['pr', 'daily', 'full'] as const)(
  'fails missing destinations in %s even with a manual check',
  (mode) => {
    const findings = [
      [instagram, 404],
      [instagram, 410],
      [linkedin, 404],
      [moma, 410],
      [linkedin, 999],
    ] as const;
    const result = auditOutcome(
      mode,
      findings.map(([url, code]) => {
        const status = { code, text: 'Error' };
        return { url, status, kind: classifyLink(status), timedOut: false };
      }),
    );
    expect(result).toMatchObject({ broken: 4, inconclusive: 1, failed: true });
    expect(result.review).toHaveLength(1);
  },
);

it('fails incomplete or crashed scans without classifying them as broken destinations', () => {
  const url = 'https://example.org/path';
  const result = {
    total: 2,
    successful: 0,
    errors: 1,
    timeouts: 1,
    excludes: 0,
    unknown: 0,
    unsupported: 0,
    error_map: { stdin: [{ url, status: { code: 410, text: 'Gone' } }] },
    timeout_map: { stdin: [{ url: url + '/slow', status: { text: 'Timeout' } }] },
    excluded_map: {},
  };
  expect(classifyReport(result, 2, 2).failed.map(({ kind }) => kind)).toEqual([
    'broken',
    'transient',
  ]);
  expect(() => classifyReport(result, 3, 2)).toThrow('account for the supplied links');
  expect(() => classifyReport(result, 2, 1)).toThrow('scanner failed');
  expect(() => classifyReport(result, 2, 0)).toThrow('account for the supplied links');
});

it('runs a replacement link job after any PR edit and keeps scheduled and manual audits independent', async () => {
  const workflow = async (name: string): Promise<unknown> =>
    parse(
      await readFile(
        new URL(`../../../../.github/workflows/${name}.yml`, import.meta.url),
        'utf8',
      ),
    );
  const quality = z
    .object({
      on: z.object({ pull_request: z.object({ types: z.array(z.string()) }) }),
      concurrency: z.object({ 'cancel-in-progress': z.string() }),
      jobs: z.object({
        'external-links': z.object({
          if: z.string(),
          needs: z.string(),
          with: z.object({ authored_only: z.boolean() }),
          uses: z.string(),
        }),
      }),
    })
    .parse(await workflow('quality'));
  expect(quality.on.pull_request.types).toEqual([
    'opened',
    'synchronize',
    'reopened',
    'edited',
  ]);
  expect(quality.concurrency['cancel-in-progress']).toBe(
    "${{ github.event_name == 'pull_request' }}",
  );
  expect(quality.jobs['external-links']).toEqual({
    if: "github.event_name == 'pull_request' && needs.scope.outputs.checks != 'full'",
    needs: 'scope',
    with: { authored_only: true },
    uses: './.github/workflows/links.yml',
  });
  const verification = z
    .object({
      jobs: z.object({
        'external-links': z.object({
          if: z.string(),
          needs: z.string(),
          uses: z.string(),
          with: z.never().optional(),
        }),
      }),
    })
    .parse(await workflow('verify'));
  expect(verification.jobs['external-links']).toEqual({
    if: "${{ !cancelled() && github.event_name == 'pull_request' }}",
    needs: 'site',
    uses: './.github/workflows/links.yml',
  });
  const links = z
    .object({
      on: z.object({
        workflow_call: z.object({
          inputs: z.object({
            authored_only: z.object({
              type: z.literal('boolean'),
              default: z.literal(false),
            }),
          }),
        }),
        workflow_dispatch: z.null(),
        schedule: z.array(z.object({ cron: z.string() })),
      }),
      jobs: z.object({
        lychee: z.object({
          concurrency: z.object({
            group: z.string(),
            'cancel-in-progress': z.literal(false),
          }),
        }),
      }),
    })
    .parse(await workflow('links'));
  expect(links.jobs.lychee.concurrency.group).toContain('github.event_name');
  expect(links.jobs.lychee.concurrency.group).toContain(
    'github.event.schedule || github.ref',
  );
  expect(links.on.schedule.map(({ cron }) => cron)).toEqual([
    '37 4 * * 1',
    '37 4 * * 0,2-6',
  ]);
  const production = z
    .object({
      on: z.object({ schedule: z.array(z.object({ cron: z.string() })) }),
    })
    .parse(await workflow('quality'));
  expect(production.on.schedule).toEqual([{ cron: '23 3 * * *' }]);
});
