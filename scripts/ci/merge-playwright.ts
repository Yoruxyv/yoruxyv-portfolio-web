// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { browserShards } from './playwright-report.ts';

const firstPart = new Set(
  readFileSync(new URL('./playwright-files.txt', import.meta.url), 'utf8')
    .trim()
    .split(/\r?\n/),
);

const identity = z.object({ id: z.string().min(1), title: z.array(z.string()).min(3) });
const inventory = z.object({
  shard: z.null(),
  status: z.literal('passed'),
  tests: z.array(identity).min(1),
});
const report = z.object({
  shard: z.enum(browserShards),
  status: z.literal('passed'),
  tests: z
    .array(
      identity.extend({
        attempts: z.literal(1),
        status: z.enum(['passed', 'skipped']),
        duration: z.number().nonnegative(),
      }),
    )
    .min(1),
});

function requireAssignment(shard: string, [project, file]: string[]) {
  if (
    shard.startsWith('chromium-')
      ? project !== 'chromium'
      : project !== 'firefox' && project !== 'webkit'
  )
    throw new Error('Misassigned browser project');
  if (!file || firstPart.has(file.replaceAll('\\', '/')) !== shard.endsWith('-1'))
    throw new Error('Misassigned Playwright file');
}

/**
 * Match unfiltered discovery to both halves of each group from the same revision.
 * @returns Results annotated with the reporting shard, including recorded skips.
 * @throws For invalid reports, entirely skipped projects, repeated attempts,
 * incorrect assignments or missing, duplicate or mismatched ID and title pairs.
 */
export function mergePlaywright(discovery: unknown, reports: unknown[]) {
  const expected = inventory.parse(discovery).tests;
  const remaining = new Map(expected.map((test) => [test.id, test.title]));
  if (remaining.size !== expected.length) throw new Error('Duplicate discovered test');
  const shards = new Set(report.shape.shard.options);
  const tests = reports.flatMap((input) => {
    const { shard, tests } = report.parse(input);
    if (!shards.delete(shard)) throw new Error('Unexpected Playwright shard');
    // Playwright can report a successful run even if every test was skipped.
    const unverified = new Set(tests.map((test) => test.title[0]));
    for (const test of tests) {
      requireAssignment(shard, test.title);
      const title = remaining.get(test.id);
      if (!title) throw new Error('Duplicate or unknown test');
      if (JSON.stringify(title) !== JSON.stringify(test.title))
        throw new Error('Mismatched test identity');
      remaining.delete(test.id);
      if (test.status === 'passed') unverified.delete(test.title[0]);
    }
    if (unverified.size)
      throw new Error(`No passing tests for ${[...unverified].join(', ')} on ${shard}`);
    return tests.map((test) => ({ ...test, shard }));
  });
  if (shards.size) throw new Error('Missing Playwright shard');
  if (remaining.size) throw new Error('Missing Playwright results');
  return tests;
}

// Partial workflow reruns leave successful shards on their earlier attempts.
// Select by attempt number before inspecting any outcome. A newer failure or
// malformed report is terminal even if an older attempt passed.
export function selectReports(
  paths: string[],
  current: number,
  build: string,
  revision: string,
  read: (path: string) => unknown,
) {
  if (
    !Number.isSafeInteger(current) ||
    current < 1 ||
    !/^[a-f0-9]{64}$/.test(build) ||
    !/^[a-f0-9]{40}$/.test(revision)
  )
    throw new Error('Missing Playwright build identity');
  const selected = new Map<string, { attempt: number; path: string }>();
  const seen = new Set<string>();
  for (const path of paths) {
    const folder = basename(dirname(path));
    const match = /^playwright-shard-(.+)-attempt-([1-9]\d*)$/.exec(folder);
    const shard = report.shape.shard.parse(match?.[1]);
    const attempt = Number(match?.[2]);
    if (
      attempt > current ||
      seen.has(folder) ||
      basename(path) !== 'playwright-' + shard + '.json'
    )
      throw new Error('Unexpected Playwright artifact');
    seen.add(folder);
    if (attempt > (selected.get(shard)?.attempt ?? 0))
      selected.set(shard, { attempt, path });
  }
  return browserShards.map((shard) => {
    const entry = selected.get(shard);
    if (!entry) throw new Error('Missing Playwright shard');
    const input = read(entry.path);
    z.object({
      shard: z.literal(shard),
      revision: z.literal(revision),
      build: z.literal(build),
      attempt: z.literal(entry.attempt),
    }).parse(input);
    console.log(`Selected ${shard} from workflow attempt ${entry.attempt}.`);
    return input;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
  const tests = mergePlaywright(
    read('playwright-inventory.json'),
    selectReports(
      process.argv.slice(2),
      Number(process.env.GITHUB_RUN_ATTEMPT),
      process.env.BUILD_SHA ?? '',
      process.env.PORTFOLIO_SOURCE_REVISION ?? '',
      read,
    ),
  );
  const skipped = tests.filter((test) => test.status === 'skipped').length;
  console.log(
    `Playwright: ${tests.length - skipped} passed, ${skipped} skipped, ${tests.length} discovered`,
  );
  writeFileSync('playwright-results.json', JSON.stringify(tests, null, 2));
}
