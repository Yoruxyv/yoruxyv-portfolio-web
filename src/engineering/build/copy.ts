// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { interpolate } from '@/i18n/index';
import type { Locale } from '@/i18n/locales';
import { facts, replays } from './evidence';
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
    repository +
    'a7ff0849c350d2409fa3b681610bead61cb8adde/docs/operations/verification-and-release.md#browser-scheduling-and-evidence',
};

export const reading = {
  painting: ['architecture', 'windows', 'scenes'],
  fairy: ['raster', 'light', 'trials'],
  railway: ['runs', 'shards', 'tradeoff'],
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
  runs: replays.map(({ id, pr }) => ({
    href: project + `actions/runs/${id}`,
    label: `#${pr}`,
  })),
  shards: [112, 146].map((pr) => ({
    href: project + `pull/${pr}`,
    label: `PR #${pr}`,
  })),
} as const;

export function storyCopy(locale: Locale): Copy {
  const copy = catalogs[locale];
  const expand = (text: string) => interpolate(text, facts);
  const { runs, shards, tradeoff } = copy.notes;
  return {
    ...copy,
    'railway.fallback': expand(copy['railway.fallback']),
    journey: copy.journey.map(({ title, text }) => ({ title, text: expand(text) })),
    notes: {
      ...copy.notes,
      runs: { ...runs, body: expand(runs.body) },
      shards: { ...shards, body: expand(shards.body) },
      tradeoff: { ...tradeoff, body: expand(tradeoff.body) },
    },
  };
}
