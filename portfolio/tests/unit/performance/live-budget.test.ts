// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { brotliCompressSync } from 'node:zlib';
import { afterEach, expect, it, vi } from 'vitest';
import {
  fingerprint,
  recordLiveBudget,
  revisionSample,
} from '../../../scripts/performance/live-budget';
import { performanceReport } from '../../../scripts/performance/performance-report';
import { engineeringPages, localizedPages } from '@/seo/site';

const source = '1'.repeat(40);
const base = '2'.repeat(40);
const merge = '3'.repeat(40);
const repository = 'https://github.com/Yoruxyv/yoruxyv-portfolio-web';
const body = (sha: string) =>
  `<a href="${repository}/tree/${sha}">Source</a><a href="${repository}/blob/${sha}/docs/licensing.md">License</a><p>${source}</p>`;
const observedAt = '2026-12-28T16:25:06.288Z';

afterEach(() => {
  vi.unstubAllEnvs();
});

it('distinguishes observation time from payload drift without disclosing contents', () => {
  const snapshot = (time: string, count: number) =>
    fingerprint(JSON.stringify({ observedAt: time, count, title: 'private marker' }));
  const original = snapshot(observedAt, 1);
  const later = snapshot('2026-12-28T16:42:02.017Z', 1);
  expect(later.sha256).not.toBe(original.sha256);
  expect(later.payloadSha256).toBe(original.payloadSha256);
  expect(snapshot(observedAt, 2).payloadSha256).not.toBe(original.payloadSha256);
  expect(JSON.stringify(original)).not.toContain('private marker');
  expect(() => fingerprint('{}')).toThrow();
});

it('varies both pinned links only and refuses missing or malformed revisions', () => {
  expect(revisionSample(body(source), source, base)).toBe(
    brotliCompressSync(body(base)).length,
  );
  expect(() => revisionSample(body(source), source, 'main')).toThrow();
  expect(() => revisionSample(body(source), merge, base)).toThrow('tree');
  expect(() =>
    revisionSample(body(source).replace('/blob/', '/bad/'), source, base),
  ).toThrow('blob');
});

it('keeps per-locale diagnostics on overflow and checks the very same files', () => {
  const outside = mkdtempSync(join(tmpdir(), 'portfolio-live-budget-'));
  const root = join(outside, 'portfolio');
  function write(file: string, contents: string) {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents);
  }
  try {
    vi.stubEnv('PORTFOLIO_SOURCE_REVISION', source);
    vi.stubEnv('GITHUB_EVENT_NAME', 'pull_request');
    vi.stubEnv('PORTFOLIO_PR_BASE', base);
    vi.stubEnv('GITHUB_SHA', merge);
    const overflow = Array.from({ length: 1024 }, (_, n) =>
      createHash('sha256').update(String(n)).digest('hex'),
    ).join('');
    for (const { file, locale } of localizedPages)
      write('dist/' + file, body(source) + (locale === 'zh-Hans' ? overflow : ''));
    // Story documents do not contain these homepage-only revision probes.
    for (const { file, locale } of engineeringPages) write('dist/' + file, locale);
    for (const name of ['contributions', 'profile', 'activity'])
      write('src/' + name + '/live.json', JSON.stringify({ observedAt }));
    write('../package-lock.json', '{}');
    mkdirSync(join(root, '.quality'));
    const report = performanceReport(join(root, 'dist'));
    const evidence = () =>
      readFileSync(join(root, '.quality/live-budget.json'), 'utf8');
    expect(recordLiveBudget(report, root)).toEqual([
      expect.stringMatching(
        /^zh\/index.html HTML with base revision \d+ \/ 29696 bytes$/,
      ),
      expect.stringMatching(
        /^zh\/index.html HTML with merge revision \d+ \/ 29696 bytes$/,
      ),
    ]);
    expect(JSON.parse(evidence())).toMatchObject({
      source,
      samples: { base, merge },
      pages: localizedPages.map(({ file }) => ({ file })),
    });
    expect(readFileSync(join(root, 'dist/zh/index.html'), 'utf8')).toBe(
      body(source) + overflow,
    );
    vi.stubEnv('GITHUB_SHA', undefined);
    expect(() => recordLiveBudget(report, root)).toThrow();
    vi.stubEnv('GITHUB_EVENT_NAME', 'push');
    expect(recordLiveBudget(report, root)).toEqual([]);
    expect(evidence()).not.toContain('"merge"');
    write('dist/zh/index.html', body(merge));
    expect(() => recordLiveBudget(report, root)).toThrow('changed after measurement');
  } finally {
    rmSync(outside, { recursive: true, force: true });
  }
});
