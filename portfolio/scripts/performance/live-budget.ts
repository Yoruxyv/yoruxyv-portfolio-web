// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { canonicalHome, releaseBase } from '@/seo/site';
import { htmlLimit } from './performance-contract';
import { sizes, type performanceReport } from './performance-report';

const digest = (text: string) => createHash('sha256').update(text).digest('hex');
const revision = z.string().regex(/^[a-f0-9]{40}$/);
const repository = 'https://github.com/Yoruxyv/yoruxyv-portfolio-web';

/** Separate observation-clock churn from changes to the rest of the snapshot. */
export function fingerprint(json: string) {
  const { observedAt, ...payload } = z
    .looseObject({ observedAt: z.iso.datetime() })
    .parse(JSON.parse(json));
  return {
    observedAt,
    sha256: digest(json),
    payloadSha256: digest(JSON.stringify(payload)),
  };
}

/** Vary only the two release links. Never modify the packaged HTML or the observations. */
export function revisionSample(html: string, source: string, sample: string) {
  revision.parse(source);
  revision.parse(sample);
  for (const [kind, suffix] of [
    ['tree', ''],
    ['blob', '/docs/licensing.md'],
  ] as const) {
    const link = (sha: string) => `href="${repository}/${kind}/${sha}${suffix}"`;
    if (!html.includes(link(source)))
      throw new Error('Missing pinned ' + kind + ' link');
    html = html.replaceAll(link(source), link(sample));
  }
  return sizes(Buffer.from(html)).brotli;
}

/** Retain evidence on a failed budget check, before live reconciliation or packaging. */
export function recordLiveBudget(
  report: ReturnType<typeof performanceReport>,
  root = '.',
) {
  const source = revision.parse(process.env.PORTFOLIO_SOURCE_REVISION);
  const samples =
    process.env.GITHUB_EVENT_NAME === 'pull_request'
      ? {
          base: revision.parse(process.env.PORTFOLIO_PR_BASE),
          merge: revision.parse(process.env.GITHUB_SHA),
        }
      : {};
  const snapshots = Object.fromEntries(
    ['contributions', 'activity', 'profile'].map((name) => [
      name,
      fingerprint(readFileSync(join(root, 'src', name, 'live.json'), 'utf8')),
    ]),
  );
  const issues: string[] = [];
  const pages = report.routes.map(({ file, html }) => {
    const body = readFileSync(join(root, 'dist', file), 'utf8');
    const sha256 = digest(body);
    if (!report.files.some((f) => f.path === file && f.sha256 === sha256))
      throw new Error('HTML changed after measurement: ' + file);
    const probes = Object.fromEntries(
      Object.entries(samples).map(([key, sha]) => {
        const bytes = revisionSample(body, source, sha);
        if (bytes > htmlLimit)
          issues.push(
            `${file} HTML with ${key} revision ${bytes} / ${htmlLimit} bytes`,
          );
        return [key, bytes];
      }),
    );
    return { file, sha256, ...html, remaining: htmlLimit - html.brotli, probes };
  });
  const evidence = {
    source,
    samples,
    snapshots,
    pages,
    htmlLimit,
    node: process.version,
    brotli: process.versions.brotli,
    lockfileSha256: digest(readFileSync(join(root, '..', 'package-lock.json'), 'utf8')),
    base: releaseBase(),
    canonical: canonicalHome().href,
    edge: process.env.PORTFOLIO_INDEXING_AT_EDGE === '1',
    indexing: process.env.PORTFOLIO_ALLOW_INDEXING === '1',
  };
  writeFileSync(
    join(root, '.quality/live-budget.json'),
    JSON.stringify(evidence, null, 2),
  );
  console.table(
    pages.map(({ file, brotli, remaining, probes }) => ({
      file,
      brotli,
      remaining,
      ...probes,
    })),
  );
  return issues;
}
