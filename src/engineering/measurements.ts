// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Browser presentation intervals in ms. Four paired phone visits per condition.
// See docs/engineering/portrait-openings.md, Phase 9. Rows are takeoff and turn.
export const gaps = [
  [108.32, 54.98],
  [29.6, 79.2],
] as const;

// GitHub Actions seconds since workflow creation. Finish is the end of the PR
// quality gate, not a deployment time or the sum of runner seconds.
export const schedules = [
  // #111 d1be9542, run 52447306828
  {
    finish: 815,
    select: [2, 13],
    build: [15, 42],
    c1: [45, 747],
    f1: [45, 767],
    verify: [772, 794],
    links: [796, 806],
    gate: [812, 815],
  },
  // #112 f98c74af, run 52448033056
  {
    finish: 548,
    select: [38, 52],
    build: [54, 80],
    c1: [82, 454],
    c2: [83, 450],
    f1: [82, 503],
    f2: [82, 465],
    verify: [509, 528],
    links: [82, 94],
    gate: [545, 548],
  },
] as const;

// The illustration opens in the middle of an active browser check.
export const railStart = 288;

export function formatTime(seconds: number) {
  return (
    String(Math.floor(seconds / 60)) +
    ':' +
    String(Math.floor(seconds % 60)).padStart(2, '0')
  );
}
