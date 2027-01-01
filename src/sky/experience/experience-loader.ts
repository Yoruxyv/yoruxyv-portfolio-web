// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Cinematic arrivals, 28 December 2026.
import { listeners, onAbort } from '@/shared/listen';
import { focusInPlace } from '@/browser/dialogs';
import type { SceneName } from '@/sky/build/scene-content';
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
  Awaited<ReturnType<typeof loadTrain>> | null
>();
type Loader = () => Promise<Module>;
// Runtime IDs can be unknown. Every build-owned scene must still have a loader.
const scenes: Record<string, Loader> = {
  'atlas-dialog': () => import('@/sky/atlas/atlas'),
  'nursery-dialog': () => import('@/sky/nursery/nursery'),
  'visitor-dialog': () => import('@/sky/visitor/visitor'),
  'train-dialog': loadTrain,
  'wind-dialog': () => import('@/sky/wind/wind'),
  'moonkeeper-dialog': () => import('@/sky/moonkeeper/moonkeeper'),
} satisfies Record<`${SceneName}-dialog`, Loader>;

/**
 * Check the Train program before its literal import. A pending or rejected
 * preflight leaves the dialog marked for verification on the next selection.
 * @param dialog - Owns the build-selected URL and integrity metadata.
 * @param signal - Cancels this caller's transfer. An import can finish after abort.
 * @param eligible - Checks that this caller can still start the import.
 * @param selection - A real visit rechecks suspect bytes without waiting for speculation.
 * @returns The reusable module, or undefined if the check cannot authorize import.
 * @throws On transfer, integrity, body consumption or module loading failures.
 */
export async function warmTrain(
  dialog: HTMLDialogElement,
  signal: AbortSignal,
  eligible: () => boolean,
  selection = false,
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
  // Until verified, this URL can have an incomplete or rejected immutable
  // response in the HTTP cache. Selection owns its own fresh check in that
  // case. Never pass a suspect cached script straight to the module map.
  prepared.set(dialog, null);
  const response = await verified(prepare, prepareIntegrity, signal, selection);
  await response.arrayBuffer();
  const cache = response.headers.get('cache-control') ?? '';
  if (
    response.url !== location.origin + prepare ||
    response.status !== 200 ||
    !/^(text|application)\/javascript\s*(?:;|$)/i.test(
      response.headers.get('content-type') ?? '',
    ) ||
    signal.aborted
  )
    return;
  // Only speculation requires a reusable cache policy. Local previews and
  // revalidated responses may still supply valid code for a real selection.
  if (
    !selection &&
    (!/(^|,)\s*immutable\s*(,|$)/i.test(cache) ||
      !/(^|,)\s*max-age=[1-9]\d*\s*(,|$)/i.test(cache) ||
      /no-store|no-cache/i.test(cache))
  ) {
    prepared.delete(dialog);
    return;
  }
  if (!eligible()) return;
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
  const train = load === loadTrain;
  if (train) intent(button, dialog, lifetime);
  const { dataset: data, classList } = dialog;
  let cached: Package | undefined;
  let style: HTMLLinkElement | undefined;
  const loadStyle = (signal: AbortSignal) => {
    // CSS d:path is unavailable on WebKit. Copy only the selected geometry
    // into the local SVG before the bloom, even when a previous visit closed
    // after loading its stylesheet but before reaching the scene.
    const draw = () => {
      const layer = dialog.querySelector<HTMLElement>('.gold-flight');
      if (!layer || signal.aborted) return;
      for (const path of layer.querySelectorAll('path:not([d])'))
        path.setAttribute(
          'd',
          getComputedStyle(path).getPropertyValue('--curve').slice(1, -1),
        );
      if (!style)
        layer.style.setProperty('--ink-lag', `${performance.now() - start}ms`);
    };
    if (style) {
      queueMicrotask(draw);
      return;
    }
    // Never reuse a pending link. Its late load event belongs to the old visit.
    const start = performance.now();
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = data.stylesheet ?? '';
    return new Promise<void>((resolve, reject) => {
      link.onload = () => {
        signal.onabort = link.onload = link.onerror = null;
        draw();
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
  let refresh = false;
  let visit: AbortController | undefined;
  let timer = 0;
  const stop = () => {
    clearTimeout(timer);
    delete data.windowFlight;
    classList.remove('landing');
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
      refresh = true;
      retry.hidden = false;
      focusInPlace(retry);
    };
    if (!retry.hidden) focusInPlace(close);
    retry.hidden = true;
    progress.textContent = progress.dataset.loading ?? '';
    timer = window.setTimeout(fail, 8000);
    // A failed immutable response can outlive this visit in the HTTP cache.
    // A new attempt still uses the original URLs, digests and deadline.
    const { scene, integrity } = data;
    // Consume the verified body within the recovery boundary. Some engines
    // can report a transport failure here after returning a successful status.
    const fragment = (fresh: boolean) =>
      verified(scene, integrity, signal, fresh).then((response) => response.blob());
    const content =
      cached ??
      fragment(refresh).catch((error: unknown) => {
        // A prepared Train script still needs its fragment. Fetch cannot
        // distinguish interrupted bytes from an integrity mismatch. Allow
        // one fresh verified GET only while the original wisp is flying.
        // Boarding may continue through a much longer wait for the scene.
        if (
          train &&
          error instanceof TypeError &&
          active() &&
          dialog.querySelector('.wisp')
        )
          return fragment(true);
        throw error;
      });
    // Start the independent transfers before measuring the pane and generating
    // keyframes. Mount stays asynchronous.
    const delivery = Promise.all([
      import('./experience'),
      train && prepared.get(dialog) === null
        ? warmTrain(dialog, signal, active, true)
        : load(),
      content,
      data.texture && !cached
        ? verified(data.texture, data.digest, signal, refresh)
        : undefined,
      data.sound ? import('@/sky/audio/sound') : undefined,
      loadStyle(signal),
    ]);
    let show: ReturnType<typeof journey>;
    try {
      if (pointer && !arrived) show = journey(dialog, button, signal);
    } catch {
      // Failure to create the optional overlay must not strand a live visit.
    }
    if (!show && pointer) data.windowFlight = '';
    delivery
      .then(async ([{ present }, module, resource, texture, sound]) => {
        if (!active()) return;
        if (!module) {
          fail();
          return;
        }
        const ready = await present(
          module.mount,
          dialog,
          button,
          launch,
          signal,
          resource,
          texture,
          sound?.soundControl,
        );
        if (!active() || !ready) return;
        const [source, scene] = ready;
        cached = source;
        refresh = false;
        clearTimeout(timer);
        progress.textContent = '';
        if (show && classList.contains('boarding')) {
          scene.inert = true;
          await show();
          if (!active()) return;
          scene.inert = false;
          // A completed backed arrival earns reuse for this dialog, even from the keyboard.
          if (data.windowFlight && scene.dataset.paced === '2') data.backed = '';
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
    if (dialog.open) return;
    stop();
    // WebKit can leave focus on the body after a pointer retry followed
    // by Escape. Preserve native restoration and any newer focus owner.
    if (progress.textContent && document.activeElement === document.body)
      focusInPlace(button);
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
