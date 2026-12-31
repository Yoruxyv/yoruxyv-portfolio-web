// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { describe, expect, it } from 'vitest';
import { facts, replays, validateSchedule } from '@/engineering/build/evidence';
import { formatTime, initialPace, schedules } from '@/engineering/measurements';
import type { Schedule } from '@/engineering/measurements';
import {
  flightGap,
  flightWindow,
  journey,
  timetable,
  travel,
} from '@/engineering/timeline';

describe('Lantern Bay workflow clock', () => {
  const pair = timetable(schedules[0]),
    four = timetable(schedules[1]);
  it('retains the matched workloads and distinguishes replays from successful PR medians', () => {
    expect(
      replays.map((r) => [
        r.pr,
        r.id,
        r.count,
        r.total,
        r.passed,
        r.skipped,
        formatTime(r.finish),
        r.runner,
      ]),
    ).toEqual([
      [111, 52447306828, 2, 541, 536, 5, '13:35', 2112],
      [112, 52448033056, 4, 541, 536, 5, '9:08', 2202],
      [137, 52731137852, 4, 601, 596, 5, '10:50', 2588],
      [146, 52740139771, 8, 601, 596, 5, '8:11', 2890],
    ]);
    expect(facts).toMatchObject({
      firstSave: '4:27',
      save: '2:39',
      extra: '5:02',
      small: 90,
      large: 124,
      difference: 38,
      pre: 23,
      post: 11,
      gate: '10:44 → 7:17',
      span: '8:56 → 5:42',
      runner: '41:14 → 47:32',
    });
    expect(pair.at(288).active).toBe(2);
    expect(four.at(288).active).toBe(4);
  });

  it('rejects invalid boundaries and contradictions in the recorded dependency order', () => {
    const bad: Partial<Schedule>[] = [
      { select: [-1, 1] },
      { gate: [810, 810] },
      { build: [1.5, 2] },
      { links: [1, NaN] },
      { verify: [794, 772] },
      { jobs: [] },
      { jobs: [[45, 767]] },
      {
        jobs: [
          [41, 747],
          [45, 767],
        ],
      },
      { build: [12, 42] },
      { links: [40, 70] },
      { links: [45, 70] },
      { links: [796, 813] },
      { verify: [766, 794] },
      { gate: [790, 815] },
    ];
    for (const change of bad)
      expect(() => {
        validateSchedule({ ...schedules[0], ...change });
      }).toThrow(/#111/);
  });

  it('keeps each browser light in bridge order across every start, end and gate', () => {
    for (const s of schedules) {
      const replay = timetable(s);
      const last = Math.max(...s.jobs.map((j) => j[1]));
      for (const [i, [start, end]] of s.jobs.entries()) {
        expect(
          [start - 1, start, end - 1, end].map((t) => replay.at(t).groups[i]),
        ).toEqual([0, 1, 1, 2]);
      }
      expect(replay.train(last - 1)).toBeLessThan(1);
      expect(replay.train(last)).toBe(1);
      expect(replay.at(last).active).toBe(0);
      expect(replay.at(last).phase).toBe('waiting');
      expect(replay.at(s.gate[0] - 1).gate).toBe(0);
      expect(replay.at(s.gate[1] - 1).gate).toBe(1);
      expect(replay.at(s.gate[1]).gate).toBe(2);
    }
    expect(timetable(schedules[2]).at(55)).toMatchObject({ active: 1, last: -1 });
    expect(timetable(schedules[2]).at(557).last).toBe(1);
    expect(timetable(schedules[3]).at(362)).toMatchObject({
      groups: [2, 2, 2, 2, 2, 1, 2, 2],
      last: 5,
    });
  });
  it('uses one clock for speed changes, two-second holds, steps and chapter boundaries', () => {
    const clock = journey(initialPace);
    expect(clock.limit / initialPace).toBeCloseTo(26.8667, 3);
    for (const pace of [1, 60, initialPace]) {
      const guide = journey(pace);
      for (const [i, r] of replays.entries()) {
        const finish = guide.position(i, r.finish);
        expect(guide.locate(guide.step(finish))).toMatchObject({
          index: (i + 1) % 4,
          second: 0,
        });
        if (i === 3) continue;
        const mid = guide.locate(guide.position(i, r.finish, 1));
        expect(mid.second).toBe(r.finish);
        expect(mid.hold).toBeCloseTo(1);
        const retimed = clock.position(i, mid.elapsed, mid.hold);
        expect(clock.locate(retimed).hold).toBeCloseTo(1);
        expect(guide.locate(guide.position(i + 1))).toMatchObject({
          index: i + 1,
          second: 0,
        });
      }
    }
  });

  it('shows each job starting and ending at its own second on #112', () => {
    expect(four.at(81)).toMatchObject({
      groups: [0, 0, 0, 0],
      active: 0,
      phase: 'wait',
      link: 0,
    });
    expect(four.at(82)).toMatchObject({
      groups: [1, 0, 1, 1],
      active: 3,
      phase: 'parallel',
      link: 1,
    });
    expect(four.at(83)).toMatchObject({
      groups: [1, 1, 1, 1],
      active: 4,
      phase: 'parallel',
      link: 1,
    });
    expect(four.at(94)).toMatchObject({
      groups: [1, 1, 1, 1],
      active: 4,
      phase: 'parallel',
      link: 2,
    });
    expect(four.at(450).groups).toEqual([1, 2, 1, 1]);
    expect(four.at(454).groups).toEqual([2, 2, 1, 1]);
    expect(four.at(465).groups).toEqual([2, 2, 1, 2]);
    expect(four.at(503)).toMatchObject({
      groups: [2, 2, 2, 2],
      active: 0,
      phase: 'waiting',
      link: 2,
    });
  });

  it('keeps link checks separate after both browser jobs finish on #111', () => {
    expect(pair.at(45)).toMatchObject({
      groups: [1, 1],
      active: 2,
      phase: 'parallel',
      link: 0,
    });
    expect(pair.at(747).groups).toEqual([2, 1]);
    expect(pair.at(767).groups).toEqual([2, 2]);
    expect(pair.at(796)).toMatchObject({
      groups: [2, 2],
      active: 0,
      phase: 'checkLinks',
      link: 1,
    });
    expect(pair.at(806)).toMatchObject({
      groups: [2, 2],
      active: 0,
      phase: 'waiting',
      link: 2,
    });
  });

  it('steps once per unique recorded boundary including waits and resets on the next step', () => {
    function stops(schedule: ReturnType<typeof timetable>, count: number) {
      let second = 0;
      return Array.from({ length: count }, () => {
        second = schedule.next(second);
        return second;
      });
    }
    expect(stops(four, 16)).toEqual([
      38, 52, 54, 80, 82, 83, 94, 450, 454, 465, 503, 509, 528, 545, 548, 0,
    ]);
    expect(stops(pair, 14)).toEqual([
      2, 13, 15, 42, 45, 747, 767, 772, 794, 796, 806, 812, 815, 0,
    ]);
  });

  it('parks the train before verification and only signals success after the gate', () => {
    expect(four.train(81)).toBe(0);
    expect(four.train(82)).toBe(0);
    expect(four.train(502)).toBeLessThan(1);
    expect(four.train(503)).toBe(1);
    expect(pair.train(766)).toBeLessThan(1);
    expect(pair.train(767)).toBe(1);
    expect(
      [0, 38, 52, 54, 80, 509, 528, 545, 547, 548].map((t) => four.at(t).phase),
    ).toEqual([
      'queued',
      'select',
      'wait',
      'build',
      'wait',
      'verify',
      'waiting',
      'gate',
      'gate',
      'passed',
    ]);
    expect([772, 794, 812, 814, 815].map((t) => pair.at(t).phase)).toEqual([
      'verify',
      'waiting',
      'gate',
      'gate',
      'passed',
    ]);
  });

  it('uses a monotone illustration with stopped wheels at both ends', () => {
    expect(travel(0)).toEqual({ fraction: 0, glide: 0 });
    expect(travel(1)).toEqual({ fraction: 1, glide: 0 });
    expect(travel(0.5).fraction).toBeCloseTo(0.5);
    const points = Array.from({ length: 101 }, (_, i) => travel(i / 100).fraction);
    expect(points).toEqual([...points].sort((a, b) => a - b));
  });
});

it('scales each phone median to the same illustrative 560 ms flight', () => {
  expect(flightWindow).toBe(560);
  const values = [
    [108.32, 54.98],
    [29.6, 79.2],
  ];
  for (const lens of [0, 1] as const) {
    for (const side of [0, 1] as const) {
      const { begin, finish, duration } = flightGap(lens, side);
      expect(duration).toBe(values[lens]?.[side]);
      expect((finish - begin) * flightWindow).toBeCloseTo(duration);
      expect(finish).toBeLessThan(1);
    }
  }
});
