// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { interpolate } from '@/i18n/index';
import type { Locale } from '@/i18n/locales';
import { schedules } from '../measurements';
import en from '../locales/en.json';
import id from '../locales/id.json';
import zh from '../locales/zh.json';

export type Copy = typeof en;
const catalogs = { en, id, 'zh-Hans': zh } satisfies Record<Locale, Copy>;
export const chapters = ['painting', 'fairy', 'railway'] as const;

// Anchor references to the versions that describe the illustrated decisions.
const project = 'https://github.com/Yoruxyv/yoruxyv-portfolio-web/';
const repository = project + 'blob/';
const revision = repository + 'a307fab8e4a2adad806945e29d3b6c675415396d/';
const merged = revision + 'docs/';
export const evidence = {
  painting: merged + 'architecture/sky.md#rendering-surfaces',
  fairy:
    repository +
    '873a4be3f7748e71cc6e0968ff0a5b3cc64848ec/docs/engineering/portrait-openings.md#phase-9-qualification-on-desktop-and-phone',
  railway:
    merged + 'operations/verification-and-release.md#hosted-checks-and-maintenance',
};

export const reading = {
  painting: ['architecture', 'windows', 'scenes'],
  fairy: ['raster', 'light', 'trials'],
  railway: ['shards', 'runs', 'parity'],
} as const satisfies Record<
  (typeof chapters)[number],
  readonly (keyof Copy['notes'])[]
>;
export const references = {
  architecture: merged + 'architecture/overview.md#entry-points-and-ownership',
  windows: revision + 'src/sky/build/artwork.ts',
  scenes: merged + 'architecture/boundaries.md#scene-changes',
  raster: merged + 'engineering/portrait-openings.md#visitor-during-the-fairy-flight',
  light: merged + 'engineering/first-light.md#bounded-graphics-work',
  trials: merged + 'engineering/cinematic-arrivals.md#rendering-isolation',
  shards: project + 'pull/112',
  parity: project + 'pull/111',
  runs: [project + 'actions/runs/52447306828', project + 'actions/runs/52448033056'],
} as const;

// The first Firefox/WebKit partition finished last in both observed runs.
const [before, after] = schedules;
const seconds = before.finish - after.finish;
export function storyCopy(locale: Locale): Copy {
  const copy = catalogs[locale];
  return {
    ...copy,
    'railway.hint': interpolate(copy['railway.hint'], {
      minutes: Math.floor(seconds / 60),
      seconds: seconds % 60,
      extra: 2202 - 2112,
    }),
    'railway.caption': interpolate(copy['railway.caption'], {
      passed: 536,
      skipped: 5,
    }),
    notes: {
      ...copy.notes,
      shards: {
        ...copy.notes.shards,
        body: interpolate(copy.notes.shards.body, {
          slow: before.f1[1] - before.f1[0],
          fast: after.f1[1] - after.f1[0],
        }),
      },
    },
  };
}
