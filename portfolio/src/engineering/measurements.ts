// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Browser presentation intervals in ms. Four paired phone visits per condition.
// See docs/engineering/portrait-openings.md, Phase 9. Rows are takeoff and turn.
export const gaps = [
  [108.32, 54.98],
  [29.6, 79.2],
] as const;

export const initialPace = 120;
// Shared order for the localized stage labels in the static document.
export const phases = [
  'queued',
  'select',
  'build',
  'verify',
  'wait',
  'waiting',
  'gate',
  'passed',
  'checkLinks',
  'parallel',
] as const;

export type Interval = readonly [number, number];
export interface Schedule {
  readonly pr: number;
  readonly select: Interval;
  readonly build: Interval;
  readonly jobs: readonly Interval[];
  readonly links: Interval;
  readonly verify: Interval;
  readonly gate: Interval;
}

// Seconds from Actions workflow creation, [start, end). In bridge order,
// Chromium partitions first, then Firefox + WebKit, each in numeric order.
// Run IDs, workloads and aggregate observations stay in build/evidence.ts.
export const schedules = [
  {
    pr: 111,
    select: [2, 13],
    build: [15, 42],
    jobs: [
      [45, 747],
      [45, 767],
    ],
    links: [796, 806],
    verify: [772, 794],
    gate: [812, 815],
  },
  {
    pr: 112,
    select: [38, 52],
    build: [54, 80],
    jobs: [
      [82, 454],
      [83, 450],
      [82, 503],
      [82, 465],
    ],
    links: [82, 94],
    verify: [509, 528],
    gate: [545, 548],
  },
  {
    pr: 137,
    select: [2, 13],
    build: [16, 54],
    jobs: [
      [55, 557],
      [56, 613],
      [56, 428],
      [56, 487],
    ],
    links: [55, 85],
    verify: [618, 642],
    gate: [648, 650],
  },
  {
    pr: 146,
    select: [2, 13],
    build: [16, 57],
    jobs: [
      [59, 267],
      [60, 315],
      [60, 347],
      [59, 362],
      [60, 295],
      [59, 421],
      [59, 290],
      [59, 347],
    ],
    links: [59, 73],
    verify: [442, 468],
    gate: [487, 491],
  },
] as const satisfies readonly Schedule[];

export function formatTime(seconds: number) {
  return (
    String(Math.floor(seconds / 60)) +
    ':' +
    String(Math.floor(seconds % 60)).padStart(2, '0')
  );
}
