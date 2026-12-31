// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { formatTime, schedules } from '../measurements';
import type { Schedule } from '../measurements';

// Validate the recorded dependency order during the static build, including
// the separate link check which only ran after verification in the first run.
export function validateSchedule(run: Schedule) {
  const { select, build, jobs, links, verify, gate } = run;
  for (const [start, end] of [select, build, ...jobs, links, verify, gate]) {
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < 0 ||
      start >= end
    )
      throw new Error(`Invalid interval for #${run.pr}`);
  }
  if (
    ![2, 4, 8].includes(jobs.length) ||
    select[1] > build[0] ||
    (run.pr === 111 ? verify[1] : build[1]) > links[0] ||
    jobs.some(([a, b]) => a < build[1] || b > verify[0]) ||
    Math.max(verify[1], links[1]) > gate[0]
  )
    throw new Error(`Contradictory schedule for #${run.pr}`);
}

const records = {
  111: { id: 52447306828, runner: 2112, total: 541, skipped: 5 },
  112: { id: 52448033056, runner: 2202, total: 541, skipped: 5 },
  137: { id: 52731137852, runner: 2588, total: 601, skipped: 5 },
  146: { id: 52740139771, runner: 2890, total: 601, skipped: 5 },
};
export const replays = schedules.map((run) => {
  validateSchedule(run);
  const { pr, jobs, gate } = run;
  const record = records[pr];
  return {
    pr,
    count: jobs.length,
    finish: gate[1],
    ...record,
    passed: record.total - record.skipped,
  };
});
export const capacity = Math.max(...replays.map((run) => run.count));

// Successful full PR first attempts before and after #146. See the selection
// and refresh procedure in docs/engineering/behind-the-engineering.md.
type Observation = readonly [id: number, gate: number, span: number, runner: number];
const before: Observation[] = [
  [52710665999, 681, 535, 2644],
  [52720044829, 644, 547, 2698],
  [52720055836, 565, 454, 2296],
  [52720638047, 580, 475, 2408],
  [52720646522, 592, 508, 2440],
  [52721479890, 660, 563, 2417],
  [52721492001, 539, 435, 2437],
  [52722547102, 639, 536, 2350],
  [52722794055, 663, 526, 2547],
  [52722800129, 640, 552, 2419],
  [52723532661, 1049, 956, 2987],
  [52723543499, 580, 498, 2370],
  [52726437841, 667, 561, 2690],
  [52726475822, 823, 716, 2790],
  [52726487266, 596, 501, 2533],
  [52726490173, 621, 526, 2455],
  [52726699315, 619, 530, 2541],
  [52726926114, 669, 575, 2630],
  [52726934081, 633, 503, 2451],
  [52727330667, 726, 606, 2432],
  [52727486396, 869, 697, 2779],
  [52727498112, 755, 556, 2474],
  // The last observation is also the four-job replay.
  [
    records[137].id,
    schedules[2].gate[1],
    Math.max(...schedules[2].jobs.map((j) => j[1])) -
      Math.min(...schedules[2].jobs.map((j) => j[0])),
    records[137].runner,
  ],
];
const after: Observation[] = [
  [52744996148, 440, 349, 2859],
  [52746545837, 437, 342, 2804],
  [52749689535, 477, 372, 2769],
  [52751125538, 402, 290, 2590],
  [52752285659, 376, 276, 2650],
  [52753837588, 402, 310, 2852],
  [52755054444, 444, 352, 2865],
  [52768018995, 451, 361, 2788],
  [52770574659, 386, 294, 2933],
  [52782751392, 430, 333, 2979],
  [52786890742, 473, 382, 2931],
];
function median(rows: Observation[], column: 1 | 2 | 3) {
  const sorted = rows.map((row) => row[column]).sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const a = sorted[middle],
    b = sorted[Math.floor((sorted.length - 1) / 2)];
  if (a === undefined || b === undefined) throw new Error('Empty verification sample');
  return (a + b) / 2;
}
function comparison(column: 1 | 2 | 3) {
  return [before, after].map((rows) => formatTime(median(rows, column))).join(' → ');
}

const [first, split, growth, balanced] = schedules;
const [, , small, large] = split.jobs;
export const facts = {
  old: records[first.pr].total,
  new: records[growth.pr].total,
  firstSave: formatTime(first.gate[1] - split.gate[1]),
  save: formatTime(growth.gate[1] - balanced.gate[1]),
  extra: formatTime(records[balanced.pr].runner - records[growth.pr].runner),
  // #112 compatibility-1 and compatibility-2 Playwright inventories.
  small: 90,
  large: 124,
  difference: small[1] - small[0] - (large[1] - large[0]),
  pre: before.length,
  post: after.length,
  gate: comparison(1),
  span: comparison(2),
  runner: comparison(3),
  t0: formatTime(first.gate[1]),
  t1: formatTime(split.gate[1]),
  t2: formatTime(growth.gate[1]),
  t3: formatTime(balanced.gate[1]),
};
