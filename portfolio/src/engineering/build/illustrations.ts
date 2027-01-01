// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import {
  atlasWindow,
  moonkeeperWindow,
  nurseryWindow,
  trainWindow,
  visitorWindow,
  windWindow,
} from '@/sky/build/artwork';

// These six painted windows open scenes. The desk has its own interaction.
export const targets = [
  nurseryWindow,
  visitorWindow,
  moonkeeperWindow,
  windWindow,
  trainWindow,
  atlasWindow,
] as const;
export const star = 'M0-12Q1-1 8 0Q1 1 0 12Q-1 1-8 0Q-1-1 0-12';
