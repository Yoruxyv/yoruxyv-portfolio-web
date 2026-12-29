// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { fairy } from './fairy';
import { Motion, required } from './motion';
import { navigation } from './navigation';
import { painting } from './painting';
import { railway } from './railway';

const lifetime = new AbortController();
const { signal } = lifetime;
const motion = new Motion();
const stop = () => {
  motion.suspend();
};
window.addEventListener(
  'pagehide',
  (event) => {
    stop();
    // Preserve listeners for a document restored from the back/forward cache.
    if (!event.persisted) lifetime.abort();
  },
  { signal },
);
document.addEventListener(
  'visibilitychange',
  () => {
    if (document.hidden) stop();
  },
  { signal },
);
motion.reduced.addEventListener('change', stop, { signal });

const panels = (
  [
    ['painting', painting],
    ['fairy', fairy],
    ['railway', railway],
  ] as const
).map(([id, mount]) => {
  const section = required(document, '#' + id, HTMLElement);
  return { section, ...mount(section, motion, signal) };
});
navigation(panels, motion, signal);
