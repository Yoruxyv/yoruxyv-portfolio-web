// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { invitation, railwayLayers } from '@/engineering/build/media';
import { manrope, engineeringAssets } from './performance-ownership';
import type { performanceReport } from './performance-report';

type Report = ReturnType<typeof performanceReport>;
type Route = Report['routes'][number];

const painting = 'media/starry-night-1080.avif';
const fallback = 'media/starry-night.jpg';
const icons = new Set(['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png']);

/** Charge these pre-existing homepage assets to a cold Engineering visit too. */
export function sharedWithEngineering(path: string) {
  return (
    manrope.test(path) || path === painting || path === fallback || icons.has(path)
  );
}

/** The invitation is below the fold. Everything else has a separate document. */
export function checkInvitation(route: Route, base: string) {
  const path = base + 'media/' + invitation.file;
  const matches = route.images.filter(({ attrs }) => attrs.src === path);
  const [image] = matches;
  if (
    matches.length !== 1 ||
    image?.tag !== 'img' ||
    image.attrs.loading !== 'lazy' ||
    image.attrs.fetchpriority !== 'low' ||
    image.attrs.srcset !== undefined
  )
    throw new Error('Expected one low-priority lazy invitation in ' + route.file);
}

/** Refuse speculative hints, unrelated bundles, eagerly loaded layers and unreviewed media. */
export function checkEngineeringRoute(route: Route, base: string) {
  if (
    route.shells.length ||
    route.preloads.length ||
    route.eager.length !== 2 ||
    route.entry.length !== 3 ||
    engineeringAssets.some(
      (rule) =>
        !route.entry.some(
          (path) => rule.test(path) && route.eager.includes(base + path),
        ),
    )
  )
    throw new Error('Unexpected Engineering entry or preload for ' + route.file);

  const layers = new Set(railwayLayers.map(({ file }) => base + 'media/' + file));
  let poster = false;
  for (const { tag, attrs } of route.images) {
    if (
      tag === 'image' &&
      attrs.href === base + painting &&
      attrs['data-fallback'] === base + fallback
    ) {
      poster = true;
    } else if (
      tag !== 'img' ||
      attrs.src !== undefined ||
      attrs.srcset !== undefined ||
      !layers.delete(attrs['data-src'] ?? '')
    ) {
      throw new Error('Unexpected Engineering image in ' + route.file);
    }
  }
  if (!poster || layers.size)
    throw new Error('Missing Engineering image in ' + route.file);
}

/** The three stories have independent caps. Never lend unused homepage headroom. */
export function engineeringBudgetIssues(routes: Route[]) {
  const issues: string[] = [];
  for (const route of routes) {
    const check = (label: string, value: number, kib: number) => {
      if (!Number.isSafeInteger(value) || value <= 0 || value > kib * 1024)
        issues.push(`${route.file} ${label} ${value} / ${kib * 1024} bytes`);
    };
    check('initial text', route.text.brotli, 24);
    check('HTML', route.html.brotli, 12);
    check('JS', route.javascript.brotli, 8);
    check('CSS', route.stylesheets.brotli, 8);
    check('decoded JS', route.javascript.raw, 24);
    check('decoded CSS', route.stylesheets.raw, 32);
  }
  return issues;
}
