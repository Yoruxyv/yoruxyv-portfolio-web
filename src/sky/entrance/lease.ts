// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// First Light integration, 25 December 2026.
import { listeners, onAbort } from '@/shared/listen';

/** Only an exact-size drawing can cross into the next visit. This owner does
 * no additional work after the portal is gone. All input remains native. */
export function reserve(
  dialog: HTMLDialogElement,
  button: HTMLElement,
  signal: AbortSignal,
) {
  const owner = new AbortController();
  const on = listeners(owner.signal);
  const stop = (event: Event) => {
    owner.abort(event.type);
  };
  function hold() {
    if (owner.signal.aborted) return;
    if (signal.reason !== 'complete') {
      owner.abort('cancel');
      return;
    }
    const duration = 35000;
    const timer = window.setTimeout(() => {
      owner.abort('expired');
    }, duration);
    onAbort(owner.signal, () => {
      clearTimeout(timer);
      performance.mark('first-light-release', {
        detail:
          typeof owner.signal.reason === 'string' ? owner.signal.reason : 'handoff',
      });
    });
    const capture = { passive: true, capture: true };
    const outside = (e: Event) => {
      const path = e.composedPath();
      if (!path.includes(button) && !path.includes(dialog)) stop(e);
    };
    for (const name of ['pointerdown', 'focusin', 'click', 'keydown'] as const)
      on(window, name, outside, capture);
    const y = scrollY,
      h = innerHeight,
      w = innerWidth,
      d = devicePixelRatio;
    const position = (e: Event & { ctrlKey?: boolean }) => {
      if (
        e.ctrlKey ||
        innerHeight !== h ||
        innerWidth !== w ||
        d !== devicePixelRatio ||
        Math.abs(scrollY - y) > h * 0.55 ||
        (e.type === 'scroll' && e.target !== document && e.target !== window)
      )
        stop(e);
    };
    on(window, 'wheel', position, capture);
    on(window, 'scroll', position, capture);
    for (const name of ['blur', 'resize', 'pagehide', 'beforeprint'] as const)
      on(window, name, stop);
    on(document, 'visibilitychange', stop, capture);
    on(document, 'webglcontextlost', stop, capture);
    document.addEventListener('freeze', stop, { ...capture, signal: owner.signal });
    on(dialog, 'close', stop);
    const source: Navigator & { connection?: EventTarget } = navigator;
    const net = source.connection;
    if (net instanceof EventTarget) on(net, 'change', stop);
    for (const q of [
      '(prefers-reduced-motion:reduce)',
      '(forced-colors:active)',
      '(prefers-reduced-data:reduce)',
      '(pointer:fine)',
      `(resolution:${d}dppx)`,
    ])
      on(matchMedia(q), 'change', stop);
    performance.mark('first-light-held', { detail: duration });
  }
  if (signal.aborted) owner.abort('cancel');
  else signal.addEventListener('abort', hold, { signal: owner.signal, once: true });
  return owner;
}
