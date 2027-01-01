// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { browserShards } from './playwright-report.ts';

const parts = new Map<string, number>();
for (const part of [1, 2, 3]) {
  const list = new URL(`./playwright/${part}.txt`, import.meta.url);
  for (const file of readFileSync(list, 'utf8').trim().split(/\r?\n/)) {
    if (!file || parts.has(file)) throw new Error('Invalid Playwright list: ' + file);
    parts.set(file, part);
  }
}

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

// Chromium owns every spec, including files outside the three explicit lists.
// Catch accidental omissions from discovery itself, even if every shard agrees.
export function requireSpecFiles(discovery: unknown, files: string[]) {
  const found = new Set(
    inventory
      .parse(discovery)
      .tests.flatMap(({ title: [project, file] }) =>
        project === 'chromium' && file ? [file.replaceAll('\\', '/')] : [],
      ),
  );
  for (const file of [...files, ...parts.keys()]) {
    if (!found.has(file.replaceAll('\\', '/')))
      throw new Error('Missing Playwright spec: ' + file);
  }
}

function requireAssignment(shard: string, [project, file]: string[]) {
  const group = project === 'chromium' ? 'chromium' : 'compatibility';
  if (project !== 'chromium' && project !== 'firefox' && project !== 'webkit')
    throw new Error('Unknown browser project');
  if (!shard.startsWith(group + '-')) throw new Error('Misassigned browser project');
  if (!file || shard !== `${group}-${parts.get(file.replaceAll('\\', '/')) ?? 4}`)
    throw new Error('Misassigned Playwright file');
}

// Only the frozen visual fixture and a full Chromium executable can exercise
// these cases. A new skip in an otherwise passing project needs explicit review.
function conditionalSkip([project, file, title, ...nested]: string[]) {
  if (nested.length || !title) return false;
  switch (file?.replaceAll('\\', '/')) {
    case 'portfolio/portfolio.spec.ts':
      return (
        project === 'chromium' &&
        (title === 'benchmark evidence, story comparison, and modal keyboard control' ||
          title ===
            'benchmark remembers the device and workers while switching devices and reopening')
      );
    case 'sky/experiences/nursery-loading.spec.ts':
      return (
        title ===
        'a real back/forward restoration preserves the creation and active controls'
      );
    default:
      return false;
  }
}

// Playwright can report a successful run even if every test was skipped.
function requireParticipation({ shard, tests }: z.infer<typeof report>) {
  const projects = shard.startsWith('chromium-') ? ['chromium'] : ['firefox', 'webkit'];
  const passed = new Set(
    tests.filter((test) => test.status === 'passed').map((test) => test.title[0]),
  );
  const missing = projects.filter((project) => !passed.has(project));
  if (missing.length)
    throw new Error(`No passing tests for ${missing.join(', ')} on ${shard}`);
  const skipped = tests.find(
    (test) => test.status === 'skipped' && !conditionalSkip(test.title),
  );
  if (skipped)
    throw new Error('Unexpected Playwright skip: ' + skipped.title.join(' › '));
}

function reconcileShard(
  part: z.infer<typeof report>,
  remaining: Map<string, string[]>,
) {
  for (const test of part.tests) {
    requireAssignment(part.shard, test.title);
    const title = remaining.get(test.id);
    if (!title) throw new Error('Duplicate or unknown test');
    if (JSON.stringify(title) !== JSON.stringify(test.title))
      throw new Error('Mismatched test identity');
    remaining.delete(test.id);
  }
  requireParticipation(part);
  return part.tests.map((test) => ({ ...test, shard: part.shard }));
}

/**
 * Match unfiltered discovery to every part of each group from the same revision.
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
    const part = report.parse(input);
    if (!shards.delete(part.shard)) throw new Error('Unexpected Playwright shard');
    return reconcileShard(part, remaining);
  });
  if (shards.size) throw new Error('Missing Playwright shard');
  if (remaining.size) throw new Error('Missing Playwright results');
  return tests;
}

// A copied job gets the new run_attempt, but its upload step still identifies
// the original producer. Missing evidence must not fall back to an older pass.
function requireUploads(
  input: unknown,
  run: string,
  current: number,
  revision: string,
) {
  const page = z
    .object({
      total_count: z.number().int().max(100),
      jobs: z.array(z.looseObject({ name: z.string() })),
    })
    .parse(input);
  if (page.total_count !== page.jobs.length) throw new Error('Incomplete job list');
  return (shard: string, attempt: number) => {
    const matches = page.jobs.filter((job) =>
      job.name.endsWith(` / Browser checks (${shard})`),
    );
    const [job] = z
      .array(
        z.object({
          run_id: z.literal(Number(run)),
          run_attempt: z.literal(current),
          head_sha: z.literal(revision),
          conclusion: z.literal('success'),
          steps: z.array(z.object({ name: z.string(), conclusion: z.string() })),
        }),
      )
      .length(1)
      .parse(matches);
    const uploads = job?.steps.filter((s) =>
      s.name.startsWith('Preserve shard results'),
    );
    if (
      uploads?.length !== 1 ||
      uploads[0]?.conclusion !== 'success' ||
      uploads[0].name !== `Preserve shard results (attempt ${attempt})`
    )
      throw new Error('Missing or stale upload for ' + shard);
  };
}

// Partial workflow reruns leave successful shards on their earlier attempts.
// Select by attempt number before inspecting any outcome. A newer failure or
// malformed report is terminal even if an older attempt passed.
export function selectReports(
  paths: string[],
  {
    current,
    build,
    revision,
    run,
    jobs,
  }: {
    current: number;
    build: string;
    revision: string;
    run: string;
    jobs?: unknown;
  },
  read: (path: string) => unknown,
) {
  if (
    !Number.isSafeInteger(current) ||
    current < 1 ||
    !/^[1-9]\d*$/.test(run) ||
    !/^[a-f0-9]{64}$/.test(build) ||
    !/^[a-f0-9]{40}$/.test(revision)
  )
    throw new Error('Missing Playwright build identity');
  const check = current > 1 ? requireUploads(jobs, run, current, revision) : undefined;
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
    check?.(shard, entry.attempt);
    const input = read(entry.path);
    z.object({
      run: z.literal(run),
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
  const discovery = read('playwright-inventory.json');
  requireSpecFiles(discovery, globSync('**/*.spec.ts', { cwd: 'tests/e2e' }));
  const current = Number(process.env.GITHUB_RUN_ATTEMPT);
  const tests = mergePlaywright(
    discovery,
    selectReports(
      process.argv.slice(2),
      {
        current,
        build: process.env.BUILD_SHA ?? '',
        revision: process.env.PORTFOLIO_SOURCE_REVISION ?? '',
        run: process.env.GITHUB_RUN_ID ?? '',
        jobs:
          current > 1
            ? read(join(process.env.RUNNER_TEMP ?? '', 'playwright-jobs.json'))
            : undefined,
      },
      read,
    ),
  );
  const skipped = tests.filter((test) => test.status === 'skipped').length;
  console.log(
    `Playwright: ${tests.length - skipped} passed, ${skipped} skipped, ${tests.length} discovered`,
  );
  writeFileSync('playwright-results.json', JSON.stringify(tests, null, 2));
}
