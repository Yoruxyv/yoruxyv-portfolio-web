// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../../../scripts/build/static-server';
import { summarize } from '../../../scripts/performance/midnight-frequencies';

function event(name: string, ms: number) {
  return { name, ts: ms * 1000, ph: 'I', pid: 1 };
}

function frame(start: number, end: number, state = 'PRESENTED_ALL', pid = 1) {
  const key = { name: 'PipelineReporter', pid, id2: { local: String(start) } };
  return [
    {
      ...key,
      ph: 'b',
      ts: start * 1000,
      args: { frame_reporter: { state: 'STATE_' + state } },
    },
    { ...key, ph: 'e', ts: end * 1000 },
  ];
}

const trace = [
  { ...event('Scheduler::BeginFrame', 0), args: { args: { interval_us: 6944 } } },
  event('mf-intent', 10),
  event('mf-click', 100),
  event('mf-ready', 140),
  event('mf-reveal', 175),
  event('mf-flight', 200),
  ...frame(0, 5),
  ...frame(45, 60),
  ...frame(95, 105),
  ...frame(101, 110, 'PRESENTED_PARTIAL'),
  ...frame(110, 125, 'DROPPED'),
  ...frame(105, 140, 'PRESENTED_ALL', 2),
  ...frame(107, 170),
  ...frame(108, 170),
  ...frame(170, 260),
];

it('clips the hover and opening gaps and distinguishes full delivery from partial updates', () => {
  expect(summarize([...trace, event('mf-unlock', 182)].reverse(), true)).toEqual({
    periodMs: 6.944,
    firstFullMs: 70,
    usableMs: 82,
    hoverPeakMs: 50,
    openingPeakMs: 60,
  });
});

it('includes a late reveal and accepts a short historical entrance without a lock', () => {
  expect(summarize([...trace, event('mf-short', 200)], false)).toMatchObject({
    usableMs: 75,
    hoverPeakMs: null,
  });
  expect(summarize([...trace, event('mf-unlock', 250)], false).openingPeakMs).toBe(80);
});

it('rejects incomplete or ambiguous traces', () => {
  expect(() => summarize(trace, false)).toThrow('unlock');
  expect(() => summarize([...trace, event('mf-click', 104)], false)).toThrow('click');
  expect(() =>
    summarize([...trace.filter((e) => e.ph !== 'b'), event('mf-unlock', 190)], false),
  ).toThrow('full presentation');
});

it('opts in to immutable caching only for fingerprinted scripts', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'train-server-'));
  try {
    const file = 'train.Abc_d-01.js';
    await writeFile(join(folder, file), '');
    await writeFile(join(folder, 'train.js'), '');
    for (const enabled of [false, true]) {
      const server = await startServer(
        folder,
        0,
        '/',
        enabled ? { immutableScripts: true } : undefined,
      );
      try {
        const response = await fetch(server.url + file);
        expect(response.status).toBe(200);
        expect(response.headers.get('cache-control')).toBe(
          enabled ? 'public, max-age=31536000, immutable' : null,
        );
        expect(
          (await fetch(server.url + 'train.js')).headers.get('cache-control'),
        ).toBeNull();
      } finally {
        await server.close();
      }
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
