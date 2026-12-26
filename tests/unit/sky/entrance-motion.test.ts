// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, it } from 'vitest';
import {
  compose,
  lift,
  settle,
  duration,
  windowCues,
  type Point,
} from '@/sky/entrance/motion';

const fixtures = [
  [320, 568, -55, 84, 387, 309, 169, 341],
  [390, 844, -20.9, 83.22, 423.85, 338.36, 223.4, 365.4],
  [844, 390, -110, -34, 1003, 801, 468, 302],
  [1200, 750, 220, -34, 1016, 811, 806, 643],
  [1366, 810, 337.51, -34.05, 1065.19, 850.35, 951.44, 675.13],
  [1920, 1080, 740, -34, 1220, 973, 1444, 777],
  [2560, 1080, 1370, -34, 1220, 973, 2074, 777],
] as const;

for (const [w, h, left, top, width, height, x, y] of fixtures) {
  it(`follows a continuous route to the painted Train pane at ${w} × ${h}`, () => {
    const { at, start } = compose(w, h, { left, top, width, height }, [x, y]);
    const point = (t: number) => {
      const p = at(t);
      return [p.x, p.y];
    };
    expect(Math.hypot(at(lift).x - start[0], at(lift).y - start[1])).toBeLessThan(1e-6);
    expect(Math.hypot(at(settle).x - x, at(settle).y - y)).toBeLessThan(1e-6);
    expect(point(0.1)).toEqual(point(lift));
    expect(point(0.91)).toEqual(point(settle));

    let last = at(0),
      speed = 0,
      turn = 0,
      change = 0;
    let margin = Infinity,
      minimumSpeed = Infinity;
    for (let i = 1; i <= duration; i++) {
      const p = at(i / duration);
      if (!Number.isFinite(p.angle)) throw new Error(`Invalid angle at ${i} ms`);
      margin = Math.min(margin, p.x, w - p.x, p.y, h - p.y);
      const v = p.s - last.s;
      minimumSpeed = Math.min(minimumSpeed, v);
      change = Math.max(change, Math.abs(v - speed));
      if (v > 0.1 && speed > 0.1) {
        const d = p.angle - last.angle;
        turn = Math.max(turn, Math.abs(Math.atan2(Math.sin(d), Math.cos(d))));
      }
      last = p;
      speed = v;
    }
    expect(margin).toBeGreaterThan(12);
    expect(minimumSpeed).toBeGreaterThanOrEqual(0);
    expect(turn).toBeLessThan(0.17);
    expect(change).toBeLessThan(0.035);
  });
}

it('preserves the entrance timing and the approved bend, spiral and descent', () => {
  expect([duration, lift, settle]).toEqual([3640, 0.132, 0.791]);
  const { at } = compose(
    1366,
    810,
    { left: 337.51, top: -34.05, width: 1065.19, height: 850.35 },
    [951.44, 675.13],
  );
  // Reference poses at fractions of the full entrance, in CSS pixels.
  for (const [t, x, y] of [
    [0.29, 460.247276955, 340.709344309],
    [0.48, 978.388622342, 332.845052566],
    [0.66, 1052.380225059, 463.343372959],
    [0.741, 954.19935345, 658.76808909],
  ] as const) {
    const p = at(t);
    expect(p.x).toBeCloseTo(x, 6);
    expect(p.y).toBeCloseTo(y, 6);
  }
});

it('kindles Train first, follows the pane order, and keeps Atlas distinct', () => {
  const coords: Record<string, Point> = {
    atlas: [1, 1],
    train: [223, 365],
    nursery: [186, 368],
    wind: [301, 372],
    visitor: [288, 356],
    moonkeeper: [236, 390],
    desk: [351, 386],
  };
  const cues = windowCues(coords);
  expect(cues.map((x) => x.name)).toEqual([
    'train',
    'nursery',
    'moonkeeper',
    'visitor',
    'wind',
    'desk',
  ]);
  let prior = 0;
  for (const cue of cues) {
    expect((cue.on - prior) * duration).toBeGreaterThan(95);
    expect(cue.point).toBe(coords[cue.name]);
    prior = cue.on;
  }
  expect(cues[0]?.on).toBe(0.731);
  expect(prior + 0.105).toBeLessThan(1);
  expect(windowCues({ ...coords, desk: [253, 381] })[3]?.name).toBe('desk');
  expect(windowCues({ atlas: [1, 1] })).toEqual([]);
});
