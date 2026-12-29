// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { APIRoute } from 'astro';
import { projectSelections } from '@/projects/definition';
import { resolveTechnologyIcon } from '@/projects/technology-icon';

/** Keep the same 24-unit marks in one cacheable, local, decorative image. */
export const GET: APIRoute = () => {
  const icons = new Map<string, string>();
  for (const { card } of projectSelections.highlighted) {
    for (const name of card.tech) {
      const icon = resolveTechnologyIcon(name);
      if (icon && !['dart', 'flutter'].includes(icon.slug))
        icons.set(icon.slug, icon.path);
    }
  }
  const shapes = Array.from(icons, ([slug, path], i) => {
    const x = i * 24;
    return `<view id="${slug}" viewBox="${x} 0 24 24"/><path transform="translate(${x})" d="${path}"/>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" fill="#b0bddc" viewBox="0 0 ${Math.max(1, shapes.length) * 24} 24">${shapes.join('')}</svg>`;
  return new Response(svg, { headers: { 'content-type': 'image/svg+xml' } });
};
