// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { schedules, gaps } from './measurements';

import type { Interval, phases, Schedule } from './measurements';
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

// The browser interval can end well before the final quality gate.
function stage(
  s: Schedule,
  t: number,
  active: number,
  end: number,
): (typeof phases)[number] {
  if (t >= s.gate[1]) return 'passed';
  if (t >= s.gate[0]) return 'gate';
  if (status(s.verify, t) === 1) return 'verify';
  if (active) return 'parallel';
  if (status(s.links, t) === 1) return 'checkLinks';
  if (status(s.build, t) === 1) return 'build';
  if (status(s.select, t) === 1) return 'select';
  if (t < s.select[0]) return 'queued';
  return t >= end ? 'waiting' : 'wait';
}

export function timetable(s: Schedule) {
  const { jobs } = s;
  const [begin, end] = jobs.reduce((a, b) => (a[1] > b[1] ? a : b));
  const stops = [s.select, s.build, ...jobs, s.verify, s.links, s.gate]
    .flat()
    .sort((a, b) => a - b);
  return {
    pr: s.pr,
    jobs,
    finish: s.gate[1],
    next(second: number) {
      return stops.find((x) => x > second) ?? 0;
    },
    train(second: number) {
      return clamp((second - begin) / (end - begin));
    },
    at(second: number) {
      const groups = jobs.map((job) => status(job, second));
      const active = groups.filter((state) => state === 1).length;
      return {
        groups,
        active,
        last: active === 1 && groups.every(Boolean) ? groups.indexOf(1) : -1,
        phase: stage(s, second, active, end),
        link: status(s.links, second),
        gate: status(s.gate, second),
      };
    },
  };
}

const runs = schedules.map(timetable);
// Holds last two presentation seconds at every pace. They belong to the
// full scrubber but never advance a recorded verification clock.
export function journey(pace: number) {
  let limit = 0;
  const chapters = runs.map((run, index) => {
    const start = limit;
    limit += run.finish;
    if (index < runs.length - 1) limit += 2 * pace;
    return { run, index, start };
  });
  function locate(position: number) {
    const world = clamp(position) * limit;
    const chapter = chapters.findLast((c) => world + 1e-7 >= c.start);
    if (!chapter) throw new Error('Invalid journey position');
    const offset = Math.max(0, world - chapter.start);
    const elapsed = Math.min(offset, chapter.run.finish);
    return {
      ...chapter,
      world,
      elapsed,
      second: Math.floor(elapsed + 1e-7),
      hold: (offset - elapsed) / pace,
    };
  }
  return {
    limit,
    pace,
    locate,
    position(index: number, elapsed = 0, hold = 0) {
      return ((chapters[index]?.start ?? 0) + elapsed + hold * pace) / limit;
    },
    step(position: number) {
      const { run, index, start, second } = locate(position);
      const next = run.next(second);
      return (next ? start + next : (chapters[index + 1]?.start ?? 0)) / limit;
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
