// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Phase 9D study, 28 December 2026.
import { translate } from '@/i18n/index';
import { languages } from '@/i18n/locales';
import { entries } from './pages';

// Resolve editorial keys at build time. Keep all prose and clues with the book.
export const captions = Object.fromEntries(
  languages.map(
    (locale) =>
      [
        locale,
        {
          found: translate(locale, 'home.atlasDiscovery'),
          close: translate(locale, 'home.atlasDismiss'),
          book: translate(locale, 'home.atlasTitle'),
          ending: [
            translate(locale, 'home.atlasUntil'),
            translate(locale, 'home.atlasLastLight'),
            translate(locale, 'home.atlasComplete'),
          ],
          leaves: entries.map(
            (id) =>
              [
                id,
                translate(locale, `home.atlas${id}First`),
                translate(locale, `home.atlas${id}Last`),
              ] as const,
          ),
        },
      ] as const,
  ),
);
