// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { describe, expect, it } from 'vitest';
import { formatTime, railStart } from '@/engineering/measurements';
import { flightGap, flightWindow, timetable, travel } from '@/engineering/timeline';

describe('Lantern Bay workflow clock', () => {
  const pair = timetable(0);
  const four = timetable(1);
  it('uses PR quality gate elapsed times and starts at a shared preview point', () => {
    expect([pair.finish, four.finish, pair.finish - four.finish]).toEqual([
      815, 548, 267,
    ]);
    expect([pair.finish, four.finish, railStart].map(formatTime)).toEqual([
      '13:35',
      '9:08',
      '4:48',
    ]);
    expect(pair.at(railStart).active).toBe(2);
    expect(four.at(railStart).active).toBe(4);
  });

  it('shows each job starting and ending at its own second on #112', () => {
    expect(four.at(81)).toEqual({ groups: [0, 0, 0, 0], active: 0, phase: 5, link: 0 });
    expect(four.at(82)).toEqual({ groups: [1, 0, 1, 1], active: 3, phase: 3, link: 1 });
    expect(four.at(83)).toEqual({ groups: [1, 1, 1, 1], active: 4, phase: 3, link: 1 });
    expect(four.at(94)).toEqual({ groups: [1, 1, 1, 1], active: 4, phase: 3, link: 2 });
    expect(four.at(450).groups).toEqual([1, 2, 1, 1]);
    expect(four.at(454).groups).toEqual([2, 2, 1, 1]);
    expect(four.at(465).groups).toEqual([2, 2, 2, 1]);
    expect(four.at(503)).toEqual({
      groups: [2, 2, 2, 2],
      active: 0,
      phase: 5,
      link: 2,
    });
  });

  it('keeps link checks separate after both browser jobs finish on #111', () => {
    expect(pair.at(45)).toEqual({ groups: [1, 1], active: 2, phase: 3, link: 0 });
    expect(pair.at(747).groups).toEqual([2, 1]);
    expect(pair.at(767).groups).toEqual([2, 2]);
    expect(pair.at(796)).toEqual({ groups: [2, 2], active: 0, phase: 8, link: 1 });
    expect(pair.at(806)).toEqual({ groups: [2, 2], active: 0, phase: 5, link: 2 });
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
    expect(four.train(81)).toBeNull();
    expect(four.train(82)).toBe(0);
    expect(four.train(502)).toBeLessThan(1);
    expect(four.train(503)).toBe(1);
    expect(pair.train(766)).toBeLessThan(1);
    expect(pair.train(767)).toBe(1);
    expect(
      [0, 38, 52, 54, 80, 509, 528, 545, 547, 548].map((t) => four.at(t).phase),
    ).toEqual([0, 1, 5, 2, 5, 4, 5, 6, 6, 7]);
    expect([772, 794, 812, 814, 815].map((t) => pair.at(t).phase)).toEqual([
      4, 5, 6, 6, 7,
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
