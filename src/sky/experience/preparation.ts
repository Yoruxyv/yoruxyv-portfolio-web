// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { sample as ticket } from '@/sky/entrance/sample';
import { listeners, onAbort } from '@/shared/listen';

// First Light, 2026-12-25. Shadow input is retargeted
// to the locked host. A detached host cannot shield late or subsequent input.
function insideEntrance(event: Event) {
  // The target can also be a document or window.
  const target:
    (EventTarget & Partial<Pick<HTMLElement, 'id' | 'isConnected'>>) | null =
    event.target;
  return target?.id === 'first-light' && target.isConnected;
}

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
  function claim(navigation?: (e: Event) => void) {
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
    const input = (event: Event & { key?: string }) => {
      if (!visitor || event.key === 'Escape' || !insideEntrance(event)) stop();
    };
    on(window, 'keydown', navigation ?? input);
    for (const type of ['pagehide', 'blur', 'resize'] as const) on(window, type, stop);
    on(window, 'scroll', navigation ?? stop, { capture: true });
    on(document, 'visibilitychange', stop);
    on(media, 'change', stop);
    on(saving, 'change', stop);
    if (connection instanceof EventTarget) on(connection, 'change', stop);
    return { owner, signal, on, stop, input };
  }
  return { media, available, claim };
}

// Updated by the original pass. Never infer readiness from elapsed time or
// observe the sample's private subtree. A partial pass cannot admit a stamp.
const initialPass = { group: 0, last: 0, removed: 0, complete: false };
export const visitorPass = { ...initialPass };

type Painting = { afterPaint?: ((now: number) => void) | undefined };

/**
 * One pass per document. Only a real WebGL draw may offer an idle slot.
 * The page never awaits this work and starting a visit always relinquishes it.
 */
export function prepareVisitor(painting: Painting, lifetime: AbortSignal) {
  Object.assign(visitorPass, initialPass);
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

  // Reuse the pass after dismissal without renewing its original deadline.
  let cover = document.querySelector('#first-light');
  const { signal, on, stop, input } = gate.claim(rest);
  function rest(e: Event & { ctrlKey?: boolean; key?: string }) {
    // The gate releases focus, cancels the film and removes its host before
    // the handled Escape bubbles here. No other key can reopen a pass.
    if (e.type === 'keydown') {
      if (
        e.key !== 'Escape' ||
        !e.defaultPrevented ||
        !cover ||
        e.target !== cover ||
        cover.isConnected
      ) {
        input(e);
        return;
      }
      cover = null;
    }
    if (e.type === 'wheel' && insideEntrance(e)) return;
    if (
      cover ||
      !e.isTrusted ||
      e.ctrlKey ||
      (e.type === 'scroll' && e.target !== document && e.target !== window) ||
      scrollY > innerHeight * 0.55
    ) {
      stop();
      return;
    }
    next = Math.max(next, performance.now() + 320);
    cancelIdleCallback(idle);
    idle = 0;
  }
  let strokes: ReturnType<typeof ticket> | undefined;
  let idle = 0,
    step = 0,
    next = 0;
  onAbort(signal, () => {
    painting.afterPaint = undefined;
    cancelIdleCallback(idle);
    sample.remove();
    visitorPass.removed = performance.now();
  });
  const capture = { capture: true, passive: true };
  on(window, 'webglcontextlost', stop, capture);
  on(window, 'wheel', rest, capture);
  for (const name of ['pointerdown', 'click', 'focusin'] as const)
    on(window, name, input, capture);
  on(window, 'pointermove', (event) => {
    // A moving mouse can otherwise postpone every slot until the pass expires.
    // Outside the locked entrance, presses still cancel synchronously.
    if ((event.pointerType === 'mouse' && event.buttons === 0) || insideEntrance(event))
      return;
    next = Math.max(next, performance.now() + 410);
  });
  // Release the room before the same pass can paint the stamp.
  const finishRoom = (now: number) => {
    visitorPass.complete = step > 1;
    if (
      !cover &&
      visitorPass.complete &&
      scrollY > 0 &&
      scrollY <= innerHeight * 0.55
    ) {
      sample.remove();
      strokes = ticket(signal, true);
      next = now + 94;
      return;
    }
    stop();
  };
  // Mutate after this draw. The browser can pick it up at its next frame
  // without a second animation loop, forced layout or a synchronous flush.
  const paint = (deadline: IdleDeadline) => {
    idle = 0;
    if (signal.aborted || !eligible()) {
      stop();
      return;
    }
    const now = performance.now();
    if (now < next || deadline.didTimeout) return;
    const fits = deadline.timeRemaining() > 2;
    if (!fits) return;
    if (strokes) {
      try {
        if (strokes.next().done) stop();
        else next = now + 85;
      } catch {
        stop();
      }
      return;
    }
    const group = sample.querySelectorAll(`[data-v="${++step}"]`);
    if (!group.length) {
      finishRoom(now);
      return;
    }
    if (step === 1) document.body.append(sample);
    for (const node of group) node.removeAttribute('data-v');
    visitorPass.group = step;
    visitorPass.last = performance.now();
    next = now + 78;
  };
  on(window, 'load', () => {
    next = Math.max(next, performance.now() + 260);
    painting.afterPaint = (now) => {
      if (now >= next && !idle) idle = requestIdleCallback(paint);
    };
  });
}
