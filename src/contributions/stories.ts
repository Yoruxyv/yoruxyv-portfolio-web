// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import authored from '@/content/stories.json';
import { parseContributionStories } from './story-schema';
export {
  parseContributionStories,
  contributionStoriesSchema,
  type LocalizationShowcase,
} from './story-schema';

export const { subtitle: storySubtitle, stories } = parseContributionStories(authored);
