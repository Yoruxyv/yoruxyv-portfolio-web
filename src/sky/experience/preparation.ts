// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners, onAbort } from '@/shared/listen';

/** Common capability checks. Train also requires trusted pane intent. */
export function desktop(lifetime: AbortSignal, scene: 'visitor' | 'train') {
  const visitor = scene === 'visitor';
  const {
    deviceMemory,
    connection,
  }: Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  } = navigator;
  if (
    typeof requestIdleCallback !== 'function' ||
    typeof cancelIdleCallback !== 'function' ||
    lifetime.aborted ||
    !((deviceMemory ?? 0) >= 8 && navigator.hardwareConcurrency >= (visitor ? 8 : 4))
  )
    return;
  const media = matchMedia(
    '(hover:hover) and (pointer:fine) and (width > 800px) and (height >= 500px) and (prefers-reduced-motion:no-preference)' +
      (visitor ? ' and (forced-colors:none)' : ''),
  );
  const saving = matchMedia('(prefers-reduced-data:reduce)');
  const available = () =>
    media.matches &&
    !document.hidden &&
    document.hasFocus() &&
    !document.querySelector('dialog[open],body.motion-off') &&
    !saving.matches &&
    !connection?.saveData &&
    (connection?.effectiveType === '4g' || (!visitor && !connection?.effectiveType));
  function claim() {
    const owner = new AbortController();
    const { signal } = owner;
    const on = listeners(signal);
    const stop = () => {
      owner.abort();
    };
    const expiry = window.setTimeout(stop, visitor ? 4300 : 6400);
    lifetime.addEventListener('abort', stop, { signal });
    onAbort(signal, () => {
      clearTimeout(expiry);
    });
    for (const type of ['pagehide', 'blur', 'resize', 'keydown'] as const)
      on(window, type, stop);
    on(window, 'scroll', stop, { capture: true });
    on(document, 'visibilitychange', stop);
    on(media, 'change', stop);
    on(saving, 'change', stop);
    if (connection instanceof EventTarget) on(connection, 'change', stop);
    return { owner, signal, on, stop };
  }
  return { media, available, claim };
}

type Painting = { afterPaint?: ((now: number) => void) | undefined };

/**
 * One pass per document. Only a real WebGL draw may offer an idle slot.
 * The page never awaits this work and starting a visit always relinquishes it.
 */
export function prepareVisitor(painting: Painting, lifetime: AbortSignal) {
  const sample =
    document.querySelector<HTMLTemplateElement>('#vsample')?.content.firstElementChild;
  // Consume the inert source once. An ineligible page need not retain its nodes.
  sample?.remove();
  const gate = desktop(lifetime, 'visitor');
  if (!sample || !gate) return;
  const eligible = () =>
    gate.available() &&
    devicePixelRatio <= 1.25 &&
    !document.querySelector('[aria-controls=train-dialog]:hover');
  if (!eligible()) return;

  const { signal, on, stop } = gate.claim();
  let idle = 0,
    step = 0,
    next = 0;
  onAbort(signal, () => {
    painting.afterPaint = undefined;
    cancelIdleCallback(idle);
    sample.remove();
  });
  for (const name of [
    'pointerdown',
    'click',
    'focusin',
    'wheel',
    'webglcontextlost',
  ] as const)
    on(window, name, stop, { capture: true, passive: true });
  on(window, 'pointermove', (event) => {
    // A moving mouse can otherwise postpone every slot until the pass expires.
    // Presses still cancel synchronously, and only a painted frame can offer work.
    if (event.pointerType === 'mouse' && event.buttons === 0) return;
    next = Math.max(next, performance.now() + 410);
  });
  // Mutate after this draw. The browser can pick it up at its next frame
  // without a second animation loop, forced layout or a synchronous flush.
  const paint = (deadline: IdleDeadline) => {
    idle = 0;
    if (signal.aborted || !eligible()) {
      stop();
      return;
    }
    const now = performance.now();
    if (now < next || deadline.timeRemaining() <= 2) return;
    const group = sample.querySelectorAll(`[data-v="${++step}"]`);
    if (!group.length) {
      stop();
      return;
    }
    if (step === 1) document.body.append(sample);
    for (const node of group) node.removeAttribute('data-v');
    next = now + 78;
  };
  on(window, 'load', () => {
    next = Math.max(next, performance.now() + 260);
    painting.afterPaint = (now) => {
      if (now >= next && !idle) idle = requestIdleCallback(paint);
    };
  });
}
