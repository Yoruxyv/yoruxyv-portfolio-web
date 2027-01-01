// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import {
  mergePlaywright,
  requireSpecFiles,
  selectReports,
} from '../../../scripts/ci/merge-playwright';
import { shardName } from '../../../scripts/ci/playwright-report';

const lists = [1, 2, 3].map((part) =>
  readFileSync(
    new URL(`../../../scripts/ci/playwright/${part}.txt`, import.meta.url),
    'utf8',
  )
    .trim()
    .split(/\r?\n/),
);

function shard(name: string, project: string, file = 'new.spec.ts') {
  return {
    status: 'passed',
    shard: name,
    tests: [
      {
        id: name,
        title: [project, file, 'example'],
        attempts: 1,
        duration: 42,
        status: 'passed',
      },
    ],
  };
}
function pair(part: number, file = 'new.spec.ts') {
  const report = shard('compatibility-' + String(part), 'firefox', file);
  report.tests.push(
    ...shard('webkit-' + String(part), 'webkit', file.replaceAll('/', '\\')).tests,
  );
  return report;
}
const first = shard('chromium-1', 'chromium', lists[0]?.[0]);
const second = shard('chromium-4', 'chromium');
const third = pair(1, lists[0]?.[0]);
const last = pair(4);
const middle = [2, 3].flatMap((part) => [
  shard('chromium-' + String(part), 'chromium', lists[part - 1]?.[0]),
  pair(part, lists[part - 1]?.[0]),
]);
const reports = [first, second, third, ...middle, last];
const inventory = {
  status: 'passed',
  shard: null,
  tests: reports.flatMap((report) => report.tests),
};

it('distinguishes unfiltered discovery from complete group and part identities', () => {
  expect(shardName()).toBeNull();
  for (const { shard } of reports) {
    const [group, part] = shard.split('-');
    expect(shardName(group, part)).toBe(shard);
  }
  expect(() => shardName('chromium')).toThrow('shard');
  expect(() => shardName(undefined, '1')).toThrow('shard');
  expect(() => shardName('compatibility', '5')).toThrow('shard');
  expect(() => shardName('../chromium', '1')).toThrow('shard');
});

it('requires every listed and new file in unfiltered Chromium discovery', () => {
  const tests = [...lists.flat(), 'new.spec.ts'].map((file) => ({
    id: file,
    title: ['chromium', file, 'opens'],
  }));
  const check = () => {
    requireSpecFiles({ ...inventory, tests }, ['new.spec.ts']);
  };
  expect(check).not.toThrow();
  tests.pop();
  expect(check).toThrow('Missing Playwright spec: new.spec.ts');
  expect(() => {
    requireSpecFiles(inventory, []);
  }).toThrow('Missing Playwright spec');
});

it('retains timings and permits only reviewed conditional skips', () => {
  const skipped = {
    ...first.tests[0],
    id: 'conditional',
    status: 'skipped',
    title: [
      'chromium',
      'portfolio/portfolio.spec.ts',
      'benchmark evidence, story comparison, and modal keyboard control',
    ],
  };
  const discovery = { ...inventory, tests: [...inventory.tests, skipped] };
  const mixed = reports.map((r) =>
    r.shard === 'chromium-2' ? { ...r, tests: [...r.tests, skipped] } : r,
  );
  const result = mergePlaywright(discovery, mixed);
  expect(result).toContainEqual({ ...skipped, shard: 'chromium-2' });
  expect(result).toHaveLength(13);
  skipped.title[2] = 'unexpected';
  expect(() => mergePlaywright(discovery, mixed)).toThrow('Unexpected Playwright skip');
});

it.each(reports)(
  'rejects a skipped $shard even with a successful run status',
  (input) => {
    const skipped = input.tests.map((test) => ({ ...test, status: 'skipped' }));
    const replace = (changes: object) =>
      mergePlaywright(
        inventory,
        reports.map((r) => (r.shard === input.shard ? { ...r, ...changes } : r)),
      );
    expect(() => replace({ status: 'skipped' })).toThrow();
    expect(() => replace({ status: 'failed' })).toThrow();
    expect(() => replace({ tests: skipped })).toThrow('No passing tests');
  },
);

it.each(['firefox', 'webkit'])(
  'requires %s even if missing from discovery or entirely skipped',
  (project) => {
    const others = last.tests.filter((t) => t.title[0] !== project);
    const check = (tests: typeof last.tests) => {
      const inputs = [...reports.slice(0, -1), { ...last, tests }];
      return mergePlaywright(
        { ...inventory, tests: inputs.flatMap((r) => r.tests) },
        inputs,
      );
    };
    expect(() => check(others)).toThrow('No passing tests for ' + project);
    expect(() =>
      check(
        last.tests.map((t) =>
          t.title[0] === project ? { ...t, status: 'skipped' } : t,
        ),
      ),
    ).toThrow('No passing tests for ' + project);
  },
);

it('rejects incomplete, duplicate, unexpected and failed shard results', () => {
  const merge = (replacement: unknown) =>
    mergePlaywright(inventory, [...reports.slice(0, -1), replacement]);
  for (const missing of reports)
    expect(() =>
      mergePlaywright(
        inventory,
        reports.filter((r) => r !== missing),
      ),
    ).toThrow('shard');
  expect(() => merge(first)).toThrow('shard');
  expect(() => merge({ ...last, tests: first.tests })).toThrow('Misassigned');
  expect(() => merge({ ...last, tests: third.tests })).toThrow(
    'Misassigned Playwright file',
  );
  expect(() => merge({ ...last, shard: 'compatibility' })).toThrow();
  expect(() => merge({ ...last, tests: [] })).toThrow();
  expect(() => merge({ ...last, tests: [...last.tests, ...last.tests] })).toThrow(
    'Duplicate',
  );
  const extra = shard('extra', 'firefox').tests;
  expect(() => merge({ ...last, tests: extra })).toThrow('unknown');
  expect(() => merge({ ...last, status: 'failed' })).toThrow();
  expect(() =>
    merge({
      ...last,
      tests: [{ ...last.tests[0], title: ['webkit', 'example.spec.ts', 'different'] }],
    }),
  ).toThrow('Mismatched');
  expect(mergePlaywright(inventory, [...reports].reverse())).toHaveLength(12);
  for (const changes of [
    { attempts: 0 },
    { attempts: 2 },
    { status: 'failed' },
    { status: 'timedOut' },
    { status: 'interrupted' },
  ])
    expect(() =>
      merge({ ...last, tests: [{ ...last.tests[0], ...changes }] }),
    ).toThrow();
  expect(() =>
    mergePlaywright({ ...inventory, tests: [...inventory.tests, ...extra] }, reports),
  ).toThrow('Missing');
});

it('requires exact current IDs and nested paths even with matching leaf names', () => {
  const nested = ['chromium', 'sky/village/example.spec.ts', 'touch', 'opens'];
  const other = ['chromium', 'portfolio/example.spec.ts', 'touch', 'opens'];
  const tests = [nested, other].map((title, index) => ({
    ...first.tests[0],
    id: 'new-' + String(index),
    title,
  }));
  const discovery = {
    ...inventory,
    tests: [...inventory.tests.filter((t) => t.id !== second.shard), ...tests],
  };
  const merge = (rows: unknown[]) =>
    mergePlaywright(discovery, [
      first,
      { ...second, tests: rows },
      third,
      ...middle,
      last,
    ]);
  expect(merge(tests)).toHaveLength(13);
  expect(() => merge([{ ...tests[0], id: 'old' }, tests[1]])).toThrow('unknown');
  expect(() => merge([{ ...tests[0], title: other }, tests[1]])).toThrow('Mismatched');
  expect(() => merge([tests[0]])).toThrow('Missing');
  expect(() => merge([tests[0], tests[0]])).toThrow('Duplicate');
  expect(() =>
    mergePlaywright(discovery, [
      first,
      { ...second, tests: [tests[0]] },
      third,
      ...middle,
      { ...last, tests: [...last.tests, tests[1]] },
    ]),
  ).toThrow('Misassigned');
});

const build = 'c'.repeat(64),
  revision = 'f'.repeat(40);
const run = '52539892845';
function entry(input: typeof first, attempt: number) {
  const path = `playwright-shard-${input.shard}-attempt-${attempt}/playwright-${input.shard}.json`;
  return { path, data: { ...input, build, revision, attempt, run } };
}
function metadata(attempts: number[]) {
  return {
    total_count: reports.length,
    jobs: reports.map(({ shard }, i) => ({
      name: `verification / Browser checks (${shard})`,
      run_id: Number(run),
      run_attempt: 10,
      head_sha: revision,
      conclusion: 'success',
      steps: [
        {
          name: `Preserve shard results (attempt ${attempts[i] ?? 1})`,
          conclusion: 'success',
        },
      ],
    })),
  };
}
function selected(inputs: ReturnType<typeof entry>[], jobs: unknown = metadata([2])) {
  const paths = inputs.map((item) => item.path);
  return mergePlaywright(
    inventory,
    selectReports(
      paths,
      { current: 10, build, revision, run, jobs },
      (path) => inputs.find((item) => item.path === path)?.data,
    ),
  );
}
it('reconciles partial run 52539892845 regardless of artifact order or ID', () => {
  const failed = (item: typeof first) => entry({ ...item, status: 'failed' }, 1);
  const evidence = [
    entry(first, 10),
    failed(first),
    entry(second, 1),
    entry(third, 2),
    ...middle.map((r) => entry(r, 1)),
    failed(last),
    entry(last, 2),
  ];
  const jobs = metadata([10, 1, 2, 1, 1, 1, 1, 2]);
  expect(selected(evidence, jobs)).toHaveLength(12);
  expect(selected(evidence.reverse(), jobs)).toHaveLength(12);
});
it('rejects incomplete rerun evidence even when every old report passed', () => {
  const old = reports.map((r) => entry(r, 1));
  expect(selected(old, metadata([]))).toHaveLength(12);
  expect(() => selected(old, metadata([2]))).toThrow('stale upload');
  const jobs = metadata([]);
  expect(() => selected(old, { ...jobs, total_count: 9 })).toThrow('Incomplete');
  expect(() => selected(old, {})).toThrow();
  for (const change of [
    { conclusion: 'cancelled' },
    { steps: [] },
    { run_attempt: 9 },
    { run_id: 1 },
    { head_sha: 'a'.repeat(40) },
    { name: jobs.jobs[1]?.name },
  ]) {
    expect(() =>
      selected(old, {
        ...jobs,
        jobs: [{ ...jobs.jobs[0], ...change }, ...jobs.jobs.slice(1)],
      }),
    ).toThrow();
  }
});
it('never uses an older pass to hide bad, duplicate, future or mismatched evidence', () => {
  const old = reports.map((item) => entry(item, 1));
  const newer = entry(first, 2);
  for (const change of [
    { status: 'failed' },
    { build: 'e'.repeat(64) },
    { revision: '1'.repeat(40) },
    { run: '123' },
    { attempt: 1 },
    { shard: second.shard },
    { tests: [] },
  ]) {
    expect(() =>
      selected([...old, { ...newer, data: { ...newer.data, ...change } }]),
    ).toThrow();
  }
  expect(() => selected([...old, newer, newer])).toThrow();
  expect(() => selected([...old, entry(first, 11)])).toThrow();
  expect(() => selected(old.slice(1), metadata([]))).toThrow(
    'Missing Playwright shard',
  );
});
