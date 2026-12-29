// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { schedules, gaps } from './measurements';

type Interval = readonly [number, number];
type Schedule = (typeof schedules)[number];
export type Variant = 0 | 1;

export function clamp(value: number) {
  return Math.min(1, Math.max(0, value));
}

// A drawing of 560 ms replayed at one sixth speed. Only the gap lengths
// represent measured medians. Their placement along the path is illustrative.
export const flightWindow = 560;
export function flightGap(lens: Variant, side: Variant) {
  const duration = gaps[lens][side];
  const begin = lens ? 0.53 : 0.22;
  return { duration, begin, finish: begin + duration / flightWindow };
}

function status([begin, end]: Interval, t: number) {
  return t < begin ? 0 : t < end ? 1 : 2;
}

// Indices correspond to the localized stage labels inside the timeline panel.
function stage(s: Schedule, t: number, active: number) {
  if (t >= s.finish) return 7;
  if (status(s.gate, t) === 1) return 6;
  if (status(s.verify, t) === 1) return 4;
  if (active) return 3;
  if (status(s.links, t) === 1) return 8;
  if (status(s.build, t) === 1) return 2;
  if (status(s.select, t) === 1) return 1;
  return t < s.select[0] ? 0 : 5;
}

export function timetable(index: Variant) {
  const s = schedules[index];
  // Match the four indicators to the legend, leaving the last finisher last.
  const jobs = 'c2' in s ? [s.c1, s.c2, s.f2, s.f1] : [s.c1, s.f1];
  const [begin, end] = jobs.reduce((last, job) => (job[1] > last[1] ? job : last));
  const stops = [s.select, s.build, ...jobs, s.verify, s.links, s.gate]
    .flat()
    .sort((a, b) => a - b);
  return {
    finish: s.finish,
    next(second: number) {
      return stops.find((x) => x > second) ?? 0;
    },
    train(second: number) {
      return second < begin ? null : clamp((second - begin) / (end - begin));
    },
    at(second: number) {
      const groups = jobs.map((job) => status(job, second));
      const active = groups.filter((state) => state === 1).length;
      return {
        groups,
        active,
        phase: stage(s, second, active),
        link: status(s.links, second),
      };
    },
  };
}

// The locomotive eases at each station. Placing the train never advances the clock.
export function travel(progress: number) {
  const ease = 0.23;
  const distance = 1 - ease;
  const x = Math.min(progress, 1 - progress);
  const position = (x < ease ? (x * x) / (2 * ease) : x - ease / 2) / distance;
  return {
    fraction: progress < 0.5 ? position : 1 - position,
    glide: Math.min(1, x / ease),
  };
}
