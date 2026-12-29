// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { mergePlaywright, selectReports } from '../../../scripts/ci/merge-playwright';
import { shardName } from '../../../scripts/ci/playwright-report';

const [listed] = readFileSync(
  new URL('../../../scripts/ci/playwright-files.txt', import.meta.url),
  'utf8',
).split(/\r?\n/);
if (!listed) throw new Error('Missing first shard file');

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
const first = shard('chromium-1', 'chromium', listed);
const second = shard('chromium-2', 'chromium');
const third = shard('compatibility-1', 'webkit', listed.replaceAll('/', '\\'));
const last = shard('compatibility-2', 'firefox');
const reports = [first, second, third, last];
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
  expect(() => shardName('compatibility', '3')).toThrow('shard');
  expect(() => shardName('../chromium', '1')).toThrow('shard');
});

it('reconciles project-specific IDs and retains timings and runtime skips', () => {
  const skipped = { ...last.tests[0], id: 'conditional', status: 'skipped' };
  const discovery = { ...inventory, tests: [...inventory.tests, skipped] };
  const mixed = { ...last, tests: [...last.tests, skipped] };
  expect(mergePlaywright(discovery, [first, second, third, mixed])).toEqual([
    { ...first.tests[0], shard: first.shard },
    { ...second.tests[0], shard: second.shard },
    { ...third.tests[0], shard: third.shard },
    { ...last.tests[0], shard: last.shard },
    { ...skipped, shard: last.shard },
  ]);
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

it('rejects an entirely skipped engine when the other engine passed', () => {
  const webkit = shard('conditional', 'webkit').tests;
  const discovery = { ...inventory, tests: [...inventory.tests, ...webkit] };
  const mixed = {
    ...last,
    tests: [...last.tests, { ...webkit[0], status: 'skipped' }],
  };
  expect(() => mergePlaywright(discovery, [first, second, third, mixed])).toThrow(
    'No passing tests for webkit on compatibility-2',
  );
});

it('rejects incomplete, duplicate, unexpected and failed shard results', () => {
  const merge = (fourth: unknown) =>
    mergePlaywright(inventory, [first, second, third, fourth]);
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
  expect(mergePlaywright(inventory, [...reports].reverse())).toHaveLength(4);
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
    mergePlaywright(discovery, [first, { ...second, tests: rows }, third, last]);
  expect(merge(tests)).toHaveLength(5);
  expect(() => merge([{ ...tests[0], id: 'old' }, tests[1]])).toThrow('unknown');
  expect(() => merge([{ ...tests[0], title: other }, tests[1]])).toThrow('Mismatched');
  expect(() => merge([tests[0]])).toThrow('Missing');
  expect(() => merge([tests[0], tests[0]])).toThrow('Duplicate');
  expect(() =>
    mergePlaywright(discovery, [
      first,
      { ...second, tests: [tests[0]] },
      third,
      { ...last, tests: [...last.tests, tests[1]] },
    ]),
  ).toThrow('Misassigned');
});

const build = 'c'.repeat(64),
  revision = 'f'.repeat(40);
function entry(input: typeof first, attempt: number) {
  const path = `playwright-shard-${input.shard}-attempt-${attempt}/playwright-${input.shard}.json`;
  return { path, data: { ...input, build, revision, attempt } };
}
function selected(inputs: ReturnType<typeof entry>[]) {
  const paths = inputs.map((item) => item.path);
  return mergePlaywright(
    inventory,
    selectReports(
      paths,
      10,
      build,
      revision,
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
    failed(last),
    entry(last, 2),
  ];
  expect(selected(evidence)).toHaveLength(4);
  expect(selected(evidence.reverse())).toHaveLength(4);
});
it('never uses an older pass to hide bad, duplicate, future or mismatched evidence', () => {
  const old = reports.map((item) => entry(item, 1));
  const newer = entry(first, 2);
  for (const change of [
    { status: 'failed' },
    { build: 'e'.repeat(64) },
    { revision: '1'.repeat(40) },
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
  expect(() => selected(old.slice(1))).toThrow();
});
