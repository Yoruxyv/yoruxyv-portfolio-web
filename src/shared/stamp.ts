// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// The same edges are used by the live ticket and a tiny, masked raster sample.
export const stamp = {
  view: '0 0 48 48',
  rim: { cx: '24', cy: '24', r: '21' },
  dash: { cx: '24', cy: '24', r: '18', 'stroke-dasharray': '1 2' },
  wave: {
    d: 'M7 27Q14 24 18 27T30 27T41 27M10 31Q14 28 18 31T30 31T38 31M14 35Q16 34 19 35T30 35T34 35M16 26A8 8 0 0 1 32 26M24 11V15M12 21L15 22M33 22L36 21M15 15L18 18M30 18L33 15',
  },
};
