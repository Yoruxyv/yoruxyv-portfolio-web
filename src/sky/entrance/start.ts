// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// First Light integration, 25 December 2026.
import { desktop, visitorPass } from '@/sky/experience/preparation';
import { warmTrain } from '@/sky/experience/experience-loader';
import { listeners } from '@/shared/listen';
import { admission } from './admission';
import { reserve } from './lease';
import { sample } from './sample';

/** Check independent, fresh, same-origin responses for a conservative
 * delivery floor. Local caches and optional content are not evidence. */
export function delivered(entries: PerformanceEntry[], origin: string) {
  const seen = new Set<string>();
  let bytes = 0,
    elapsed = 0;
  for (const row of entries) {
    if (
      !(row instanceof PerformanceResourceTiming) ||
      !row.name.startsWith(origin + '/') ||
      // Resource Timing reports 0 for local hits and 300 for validation.
      !Number.isFinite(row.transferSize) ||
      row.transferSize <= 300 ||
      !Number.isFinite(row.encodedBodySize) ||
      row.encodedBodySize < 7000
    )
      continue;
    const type =
      row.entryType === 'navigation'
        ? 'html'
        : /\/_astro\/(?:Portfolio|stage)\.[\w.]*[\w-]{8}\.(css|js)$/.exec(
            row.name,
          )?.[1];
    if (!type || seen.has(type)) continue;
    const time = row.responseEnd - row.requestStart;
    if (!(time > 0 && time <= 120) || row.requestStart <= 0) return false;
    seen.add(type);
    bytes += row.encodedBodySize;
    elapsed += time;
  }
  return seen.size >= 2 && bytes >= 24000 && bytes * 8 >= 3000 * elapsed;
}

function jobs(
  dialog: HTMLDialogElement,
  button: HTMLElement,
  signal: AbortSignal,
  available: () => boolean,
) {
  const strokes = sample(signal);
  let pending = false,
    finished = false,
    stamped = false,
    count = 0,
    last = -Infinity,
    lastStroke = -Infinity;
  let advance: (() => boolean) | undefined;
  let code: Awaited<ReturnType<typeof warmTrain>>;
  function arm() {
    if (!code || advance || finished) return;
    const owner = reserve(dialog, button, signal);
    try {
      advance = code.prepare(dialog, owner, true);
    } finally {
      if (!advance) {
        owner.abort();
        finished = true;
      }
    }
  }
  const begin = () => {
    pending = true;
    warmTrain(dialog, signal, available)
      .then((module) => {
        if (module && available()) code = module;
        else finished = true;
      })
      .catch(() => {
        finished = true;
        /* Dwell and normal activation can still retry. */
      });
  };
  return (now: number) => {
    if (button.dataset.found || (finished && stamped)) return false;
    if (!pending) {
      begin();
      return 32;
    }
    const { group, removed, last: paint } = visitorPass;
    const clear = removed > 0 && now - removed >= 94;
    const early =
      group > 0 && group <= 5 && count < 4 && now - paint >= 30 && now - paint <= 53;
    if ((!clear && !early) || now - last < 23) return 0;
    // Never displace a native Visitor group. Keep the first-use paints
    // apart even when the display offers many short idle slots.
    if (clear && visitorPass.complete && !stamped && now - lastStroke >= 85) {
      stamped = strokes.next().done === true;
      last = lastStroke = now;
      return 32;
    }
    arm();
    if (!advance || finished) return 0;
    finished = advance();
    last = now;
    count++;
    return 18;
  };
}

interface Network extends EventTarget {
  downlink: number;
  saveData?: boolean;
  effectiveType?: string;
}
function guard(portal: HTMLElement, film: AbortSignal) {
  const source: Navigator & { connection?: Network } = navigator;
  const net = source.connection;
  const gate = desktop(film, 'visitor');
  if (
    !net ||
    !gate?.available() ||
    ![1, 1.25].includes(devicePixelRatio) ||
    innerWidth * innerHeight * devicePixelRatio ** 2 > 3500000
  )
    return;
  const speed = net.downlink;
  if (
    !Number.isFinite(speed) ||
    speed <= 0 ||
    (speed < 3 &&
      !delivered(
        [
          ...performance.getEntriesByType('navigation'),
          ...performance.getEntriesByType('resource'),
        ],
        location.origin,
      ))
  )
    return;
  const scene = document.querySelector<HTMLElement>('.painted-scene');
  const task = new AbortController();
  const { signal } = task;
  const on = listeners(signal);
  const stop = () => {
    task.abort('cancel');
  };
  film.addEventListener(
    'abort',
    () => {
      task.abort(film.reason);
    },
    { once: true, signal },
  );
  for (const name of ['blur', 'scroll', 'pagehide', 'webglcontextlost'] as const)
    on(window, name, stop, { capture: true });
  on(matchMedia(`(resolution:${devicePixelRatio}dppx)`), 'change', stop);
  on(gate.media, 'change', stop);
  on(matchMedia('(prefers-reduced-data:reduce)'), 'change', stop);
  on(net, 'change', () => {
    if (!gate.available() || net.downlink < (speed < 3 ? speed * 0.5 : 3)) stop();
  });
  const available = () =>
    !signal.aborted &&
    portal.isConnected &&
    gate.available() &&
    scene?.dataset.paintingRenderer === 'webgl';
  return { signal, available, stop };
}

/** Reuse the entrance's animation clock. Optional work cannot stop or delay it. */
export function attach(portal: HTMLElement, film: AbortSignal) {
  try {
    const state = guard(portal, film);
    const train = document.getElementById('train-dialog');
    const button = document.querySelector<HTMLElement>(
      '#village [aria-controls="train-dialog"]',
    );
    if (!state || !(train instanceof HTMLDialogElement) || !button) return;
    const { signal, available, stop } = state;
    const offer = admission(signal, available, jobs(train, button, signal, available));
    let started = false;
    return (t: number, time: number) => {
      try {
        if (!started) {
          if (
            t < 0.075 ||
            t > 0.49 ||
            document.readyState !== 'complete' ||
            !available()
          )
            return;
          started = true;
        }
        offer(t, time);
      } catch {
        stop();
      }
    };
  } catch {
    /* Optional browser capabilities may be blocked by privacy settings. */
    return;
  }
}
