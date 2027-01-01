// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// First Light integration, 25 December 2026.
import { listeners } from '@/shared/listen';

// Revised 26 December 2026. A tab consumes its
// opportunity on navigation. Only actual playback or Escape sets the week.
const key = 'first-light.entered';
const played = 'first-light.played';

function recent(now: number) {
  const raw = localStorage.getItem(played);
  const t = Number(raw);
  return (
    Number.isSafeInteger(t) &&
    t > 0 &&
    String(t) === raw &&
    now >= t &&
    now - t < 604_800_000
  );
}

function opportunity() {
  let tab = false;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    tab = true;
  } catch {
    // A usable origin store still remembers independent navigations.
  }
  const entry = performance.getEntriesByType('navigation')[0];
  if (!(entry instanceof PerformanceNavigationTiming) || entry.type !== 'navigate')
    return;
  try {
    if (recent(Date.now())) return;
  } catch {
    if (!tab) return;
  }
  let started = false;
  return () => {
    if (started) return true;
    const now = Date.now();
    try {
      // A second tab may have started while the module was in flight.
      if (recent(now)) return false;
      localStorage.setItem(played, String(now));
    } catch {
      if (!tab) return false;
    }
    started = true;
    return true;
  };
}

function eligible() {
  return (
    !location.hash &&
    !document.hidden &&
    scrollY <= 1 &&
    innerWidth >= 275 &&
    innerHeight >= 258 &&
    document.activeElement === document.body &&
    !document.querySelector('dialog[open],body.motion-off') &&
    'inert' in HTMLElement.prototype &&
    CSS.supports('scrollbar-gutter:stable') &&
    'animate' in Element.prototype &&
    !('prerendering' in document && document.prerendering)
  );
}

function block(e: Event) {
  e.preventDefault();
}
function keys(event: KeyboardEvent, finish: (reason: string) => void) {
  if (event.key === 'Escape') {
    block(event);
    finish('escape');
  } else if (
    event.key === 'Tab' ||
    (event.altKey &&
      event.shiftKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      ['KeyS', 'KeyV'].includes(event.code)) ||
    (!event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      [
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
        'PageUp',
        'PageDown',
        'Home',
        'End',
        ' ',
        'Enter',
      ].includes(event.key))
  )
    block(event);
}

export function enter() {
  const remember = opportunity();
  if (!remember || !eligible()) return;
  const preference = matchMedia(
    '(prefers-reduced-motion:reduce),(forced-colors:active),(prefers-reduced-transparency:reduce),print',
  );
  const label = document.body.dataset.firstLight;
  if (preference.matches || !label) return;
  const owner = new AbortController();
  const { signal } = owner;
  const on = listeners(signal);
  const portal = document.createElement('div');
  const root = document.documentElement;
  const protectedNodes = new Set<HTMLElement>();
  function protect(node: Node) {
    if (
      node instanceof HTMLElement &&
      node !== portal &&
      !node.inert &&
      !node.matches('style,script,template,link,meta')
    ) {
      node.inert = true;
      protectedNodes.add(node);
    }
  }
  const watch = new MutationObserver((records) => {
    if (!portal.isConnected) {
      finish('detached');
      return;
    }
    for (const record of records) for (const node of record.addedNodes) protect(node);
  });
  const deadline = performance.now() + 5000;
  let timer = 0;
  function finish(reason: string) {
    if (signal.aborted) return;
    if (reason === 'escape') remember?.();
    clearTimeout(timer);
    watch.disconnect();
    owner.abort(reason);
    for (const node of protectedNodes) node.inert = false;
    root.classList.remove('first-light-lock', 'first-light-gutter');
    portal.remove();
    performance.mark('first-light-end', { detail: reason });
  }
  const limit = (ms: number) => {
    clearTimeout(timer);
    timer = window.setTimeout(
      () => {
        finish('timeout');
      },
      Math.min(ms, deadline - performance.now()),
    );
  };
  try {
    limit(1800);
    portal.id = 'first-light';
    portal.dataset.noSky = '';
    portal.tabIndex = -1;
    portal.setAttribute('role', 'dialog');
    portal.setAttribute('aria-modal', 'true');
    portal.setAttribute('aria-label', label);
    portal.setAttribute('aria-keyshortcuts', 'Escape');
    const shadow = portal.attachShadow({ mode: 'open' });
    if (root.clientWidth < innerWidth) root.classList.add('first-light-gutter');
    root.classList.add('first-light-lock');
    on(portal, 'keydown', (event) => {
      keys(event, finish);
    });
    on(portal, 'mousedown', block);
    on(portal, 'click', block);
    on(document, 'visibilitychange', () => {
      if (document.hidden) finish('hidden');
    });
    on(preference, 'change', () => {
      finish('preference');
    });
    for (const name of ['pagehide', 'hashchange', 'popstate'] as const)
      on(window, name, () => {
        finish(name);
      });
    document.body.prepend(portal);
    for (const node of document.body.children) protect(node);
    watch.observe(document.body, { childList: true });
    portal.focus({ preventScroll: true });
    if (document.activeElement !== portal) {
      finish('focus');
      return;
    }
    import('./stage')
      .then(async ({ mount }) => {
        if (!signal.aborted)
          await mount({ portal, shadow, signal, finish, limit, remember });
      })
      .catch(() => {
        finish('initialization');
      });
  } catch {
    finish('initialization');
  }
}
