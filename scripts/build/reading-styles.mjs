// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.

import { basename } from 'node:path';

// Only standalone, inline documents need a subset of the portfolio styles.
// Keep the actual declarations, nested media conditions and cascade in their
// owning files. Never transform a homepage stylesheet or its imports.
/** @type {Record<string, RegExp>} */
const shared = {
  'base.css':
    /^(?:\*|:root|body|a\b|summary\b|h[12]\b|p\b|svg\b|\.(?:skip-link|shell|text-link)\b)/,
  'site-frame.css':
    /^\.(?:header-inner|brand|nav|header-right|github-link|language-selector|footer-legal|site-footer)\b/,
  'chinese.css': /^:root:lang\(zh-Hans\)$/,
};
/** @param {import('postcss').Node} node */
const source = (node) => basename(node.source?.input.file?.split('?')[0] ?? '');

/** @type {import('postcss').Plugin} */
export const readingStyles = {
  postcssPlugin: 'portfolio-reading-styles',
  Once(root) {
    if (source(root) !== 'privacy.css') return;
    root.walkAtRules('keyframes', (rule) => {
      if (shared[source(rule)]) rule.remove();
    });
    // The second Chinese font is only used by interactive detail dialogs.
    root.walkAtRules('font-face', (rule) => {
      if (
        source(rule) === 'chinese.css' &&
        rule.nodes?.some(
          (node) => node.type === 'decl' && node.prop === 'unicode-range',
        )
      )
        rule.remove();
    });
    root.walkRules((rule) => {
      const file = source(rule);
      const include = shared[file];
      if (!include) return;
      const used = rule.selectors.filter((selector) => {
        if (!include.test(selector)) return false;
        if (selector.startsWith('.site-footer ')) return selector === '.site-footer a';
        return !/motion-off|modal-gutter|::-webkit-scrollbar/.test(selector);
      });
      if (used.length) rule.selectors = used;
      else rule.remove();
    });
  },
};
