// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Bundled history uses URLs, GitHub uses opaque node IDs. Escape each part
// separately so the same pull stays selected even when its observation changes.
export function uidForPull(slug, number) {
  return (
    'pr-' +
    slug
      .toLowerCase()
      .replaceAll('_', '_u')
      .replaceAll('.', '_d')
      .replaceAll('/', '_r') +
    '-' +
    number
  );
}
export const uidForStory = (story) => uidForPull(story.repository, story.number);
