// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners, onAbort } from '@/shared/listen';
import type { Setup, Package } from './experience';
import type { LaunchStar } from '@/sky/painting/painting';
import { journey } from './journey';
import { desktop } from './preparation';
import { verified } from '@/sky/core/verified';

type Module = {
  mount: Setup;
};
const loadTrain = () => import('@/sky/train/train');
// The document module map already retains the imported code. A subsequent
// trusted dwell borrows it without a second speculative network transaction.
const prepared = new WeakMap<
  HTMLDialogElement,
  Awaited<ReturnType<typeof loadTrain>>
>();
const scenes: Record<string, () => Promise<Module>> = {
  'atlas-dialog': () => import('@/sky/atlas/atlas'),
  'nursery-dialog': () => import('@/sky/nursery/nursery'),
  'visitor-dialog': () => import('@/sky/visitor/visitor'),
  'train-dialog': loadTrain,
  'wind-dialog': () => import('@/sky/wind/wind'),
  'moonkeeper-dialog': () => import('@/sky/moonkeeper/moonkeeper'),
};

// Share the same integrity preflight and literal import. The module contains
// no scene template, audio, styles or side effects that start a live visit.
export async function warmTrain(
  dialog: HTMLDialogElement,
  signal: AbortSignal,
  eligible: () => boolean,
) {
  const { prepare, prepareIntegrity } = dialog.dataset;
  const root = dialog.dataset.scene?.match(
    /^(\/(?:(?!\.{1,2}\/)[\w.-]+\/)*_astro\/)train\.[\w-]{8}\.txt$/,
  )?.[1];
  if (
    !root ||
    !prepare?.startsWith(root) ||
    !/^train\.[\w-]{8}\.js$/.test(prepare.slice(root.length)) ||
    !prepareIntegrity ||
    !/^sha256-[\w+/]{43}=$/.test(prepareIntegrity)
  )
    return;
  const ready = prepared.get(dialog);
  if (ready) return !signal.aborted && eligible() ? ready : undefined;
  const response = await verified(prepare, prepareIntegrity, signal);
  const cache = response.headers.get('cache-control') ?? '';
  if (
    !/(^|,)\s*immutable\s*(,|$)/i.test(cache) ||
    !/(^|,)\s*max-age=[1-9]\d*\s*(,|$)/i.test(cache) ||
    /no-store|no-cache/i.test(cache) ||
    response.url !== location.origin + prepare ||
    response.status !== 200 ||
    !/^(text|application)\/javascript\s*(?:;|$)/i.test(
      response.headers.get('content-type') ?? '',
    ) ||
    !eligible()
  )
    return;
  const module = await loadTrain();
  prepared.set(dialog, module);
  return module;
}

// One attempt per document. Only the exact pane and a trusted mouse can
// start the dwell. Selection never waits for this optional preparation.
function intent(
  button: HTMLButtonElement,
  dialog: HTMLDialogElement,
  lifetime: AbortSignal,
) {
  const { prepare } = dialog.dataset;
  const pane = button.querySelector('.pane');
  if (!prepare || !pane) return;
  const gate = desktop(lifetime, 'train');
  if (!gate) return;
  let spent = false;
  listeners(lifetime)(pane, 'pointerenter', (event) => {
    if (
      spent ||
      button.dataset.found ||
      event.pointerType !== 'mouse' ||
      !event.isTrusted ||
      event.buttons ||
      !gate.media.matches
    )
      return;
    const { owner, signal, on, stop } = gate.claim();
    const eligible = () =>
      !signal.aborted &&
      gate.available() &&
      [1, 1.25, 2].includes(devicePixelRatio) &&
      (devicePixelRatio !== 2 || innerWidth * innerHeight <= 600000) &&
      !button.dataset.found &&
      pane.matches(':hover');
    const timer = window.setTimeout(() => {
      if (!eligible()) {
        stop();
        return;
      }
      spent = true;
      // A rejected speculative import can poison the document module map.
      // Check the immutable response before using the same literal import.
      warmTrain(dialog, signal, eligible)
        .then((module) => {
          if (module && eligible()) module.prepare(dialog, owner);
          else stop();
        })
        .catch(stop);
    }, 450);
    onAbort(signal, () => {
      clearTimeout(timer);
    });
    on(dialog, 'close', stop);
    on(pane, 'pointerleave', () => {
      if (!dialog.open) stop();
    });
    on(
      window,
      'pointerdown',
      (e) => {
        if (
          !spent ||
          e.pointerType !== 'mouse' ||
          e.button ||
          !e.composedPath().includes(button)
        )
          stop();
      },
      { capture: true },
    );
    on(window, 'click', (e) => {
      if (!dialog.open || !e.isTrusted || !e.detail) stop();
    });
  });
}
/**
 * Wire the localized shell's close, progress and retry controls in DOM order.
 * @param dialog - Supplies the scene ID, localized resource URLs and integrity metadata.
 * @param button - Village trigger passed to every new visit.
 * @param close - Focus destination when retry hides its own button.
 * @param launch - Hands released artwork to the longer-lived painting.
 * @param lifetime - Page signal owning listeners, clone cleanup and stylesheet removal.
 * @returns A starter to call after opening, or undefined for an unsupported shell.
 * Each start aborts the old visit. Active failures and the eight-second timeout
 * expose the retry control.
 */
export function bindExperience(
  dialog: HTMLDialogElement,
  button: HTMLButtonElement,
  close: HTMLElement,
  launch: LaunchStar,
  lifetime: AbortSignal,
) {
  const load = scenes[dialog.id];
  const [, progress, retry] = dialog.children;
  if (!load || !(progress instanceof HTMLElement) || !(retry instanceof HTMLElement))
    return;
  const train = dialog.id === 'train-dialog';
  if (train) intent(button, dialog, lifetime);
  const data = dialog.dataset;
  let cached: Package | undefined;
  let style: HTMLLinkElement | undefined;
  const loadStyle = (signal: AbortSignal) => {
    if (style) return;
    // Never reuse a pending link. Its late load event belongs to the old visit.
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = data.stylesheet ?? '';
    return new Promise<void>((resolve, reject) => {
      link.onload = () => {
        signal.onabort = link.onload = link.onerror = null;
        style = link;
        resolve();
      };
      link.onerror = signal.onabort = () => {
        link.onload = null;
        link.remove();
        reject(new Error('Scene unavailable'));
      };
      document.head.append(link);
    });
  };

  let arrived = false;
  let visit: AbortController | undefined;
  let timer = 0;
  const stop = () => {
    clearTimeout(timer);
    dialog.removeAttribute('data-window-flight');
    dialog.classList.remove('landing');
    visit?.abort();
    visit = undefined;
  };
  const open = (pointer = false) => {
    stop();
    cached?.clear?.();
    visit = new AbortController();
    const { signal } = visit;
    // Imports can finish after close and reopen. The signal distinguishes two visits to the same open dialog.
    const active = () => !signal.aborted && dialog.open;
    const fail = () => {
      if (!active()) return;
      stop();
      progress.textContent = progress.dataset.error ?? '';
      retry.hidden = false;
      retry.focus({ preventScroll: true });
    };
    if (!retry.hidden) close.focus({ preventScroll: true });
    retry.hidden = true;
    progress.textContent = progress.dataset.loading ?? '';
    timer = window.setTimeout(fail, 8000);
    // Only an active selection reaches this point. Start its transfers before
    // measuring the pane and generating keyframes. Mount stays asynchronous.
    const delivery = Promise.all([
      import('./experience'),
      load(),
      cached ?? verified(data.scene, data.integrity, signal),
      data.texture && !cached ? verified(data.texture, data.digest, signal) : undefined,
      data.sound ? import('@/sky/audio/sound') : undefined,
      loadStyle(signal),
    ]);
    let show: ReturnType<typeof journey>;
    try {
      if (pointer && !arrived) show = journey(dialog, button, signal);
    } catch {
      // Failure to create the optional overlay must not strand a live visit.
    }
    if (!show && pointer) dialog.setAttribute('data-window-flight', '');
    delivery
      .then(async ([{ present }, { mount }, resource, texture, sound]) => {
        if (!active()) return;
        const ready = await present(
          mount,
          dialog,
          button,
          launch,
          signal,
          resource,
          texture,
          sound?.soundControl,
        );
        if (!active() || !ready) return;
        cached = ready;
        clearTimeout(timer);
        progress.textContent = '';
        if (show && dialog.classList.contains('boarding')) {
          const scene = dialog.lastElementChild;
          if (scene instanceof HTMLElement) {
            scene.inert = true;
            await show();
            if (!active()) return;
            scene.inert = false;
          }
        }
        arrived = true;
      })
      .catch(fail);
  };
  const on = listeners(lifetime);
  on(retry, 'click', () => {
    open();
  });
  on(dialog, 'close', () => {
    if (!dialog.open) stop();
  });
  on(window, 'pagehide', () => {
    if (progress.textContent) stop();
  });
  on(window, 'pageshow', () => {
    if (dialog.open && !visit && retry.hidden) open();
  });
  onAbort(lifetime, () => {
    stop();
    cached?.clear?.();
    style?.remove();
  });
  return open;
}
