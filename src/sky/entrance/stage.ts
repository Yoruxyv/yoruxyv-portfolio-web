// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners, onAbort } from '@/shared/listen';
import { duration, ease, lift, windowCues, type Point } from './motion';
import { attach } from './start';
import { illuminate } from './light';
import css from './stage.css?inline';

/** The gate owns the cover, focus, inert state and an independent deadline. */
export interface Entrance {
  portal: HTMLElement;
  shadow: ShadowRoot;
  signal: AbortSignal;
  finish: (reason: string) => void;
  limit: (ms: number) => void;
  remember: () => boolean;
}

function geometry(height: number) {
  const surface = document.querySelector('.painting-surface');
  const village = document.getElementById('village');
  const map = village?.parentElement;
  if (
    !surface ||
    !village ||
    !map ||
    map.hidden ||
    !document.querySelector('.painted-hero')
  )
    throw new Error('No painting');
  const rect = surface.getBoundingClientRect();
  if (!rect.width || !rect.height) throw new Error('No geometry');
  // Read once for the compact desk and displaced touch targets. During the
  // animation the renderer's inline translation gives us parallax without layout.
  const shift = (): Point => {
    const [x, y] = village.style.translate.split(' ').map(parseFloat);
    return [((x || 0) * rect.width) / 100, ((y || 0) * rect.height) / 100];
  };
  const [x0, y0] = shift();
  const windows: Record<string, Point> = {};
  const buttons = new Map<string, HTMLElement>();
  for (const button of village.querySelectorAll<HTMLElement>('[aria-controls]')) {
    const id = button.getAttribute('aria-controls');
    if (!id || !/^[a-z]+-dialog$/.test(id)) continue;
    const name = id.slice(0, -7);
    const pane = button.querySelector('.pane');
    const r = (pane ?? button).getBoundingClientRect();
    if (!r.width || !r.height) continue;
    let x = r.width / 2,
      y = r.height / 2;
    if (!pane) {
      const style = getComputedStyle(button, '::before');
      x = (parseFloat(style.left) * r.width) / button.offsetWidth;
      y = (parseFloat(style.top) * r.height) / button.offsetHeight;
    }
    if (!Number.isFinite(x + y)) continue;
    windows[name] = [r.left + x - x0, r.top + y - y0];
    buttons.set(name, button);
  }
  // Short landscape screens frame the village higher and return to the
  // original crop. The painting's backing size stays constant.
  const points = Object.values(windows);
  const dy = Math.min(0, height - 30 - Math.max(...points.map((p) => p[1])));
  const art = [document.querySelector('.painted-scene'), map];
  if (dy < 0) for (const point of points) point[1] += dy;
  return { art, crop: rect, windows, buttons, dy, shift };
}

function intercept({ portal, signal, finish }: Entrance) {
  const on = listeners(signal);
  const block = (e: Event) => {
    if (e.cancelable) e.preventDefault();
  };
  on(
    portal,
    'wheel',
    (e) => {
      if (!e.ctrlKey && !e.metaKey) block(e);
    },
    { passive: false },
  );
  on(
    portal,
    'touchmove',
    (e) => {
      if (e.touches.length === 1 && (window.visualViewport?.scale ?? 1) <= 1) block(e);
    },
    { passive: false },
  );
  on(window, 'beforeprint', () => {
    finish('beforeprint');
  });
  document.addEventListener(
    'freeze',
    () => {
      finish('freeze');
    },
    { signal },
  );
  const width = innerWidth,
    height = innerHeight;
  on(window, 'resize', () => {
    if (Math.abs(innerWidth - width) > 3 || Math.abs(innerHeight - height) > 4)
      finish('resize');
  });
}

/** Mount only while the gate still owns a live entrance. Setup failures
 * reject to the gate. Its signal also owns every animation and surface. */
export async function mount(ctx: Entrance) {
  if (ctx.signal.aborted) return;
  const { portal, shadow, signal, finish } = ctx;
  if (getComputedStyle(portal).position !== 'fixed') {
    finish('missing-style');
    return;
  }
  intercept(ctx);
  const style = document.createElement('style');
  style.textContent = css;
  shadow.prepend(style);
  // The document can become interactive before the deferred portfolio
  // script binds the village. The initial deadline still runs while we wait.
  if (
    document.readyState === 'loading' ||
    (document.readyState === 'interactive' &&
      document.querySelector<HTMLElement>('.painting-map')?.hidden)
  ) {
    await new Promise<void>((resolve) => {
      const ready = () => {
        resolve();
      };
      document.addEventListener('DOMContentLoaded', ready, { signal, once: true });
      window.addEventListener('load', ready, { signal, once: true });
      onAbort(signal, ready);
    });
  }
  if (signal.aborted) return;
  if (
    !portal.isConnected ||
    document.hidden ||
    scrollY > 1 ||
    location.hash ||
    document.body.classList.contains('motion-off')
  ) {
    finish('bypass');
    return;
  }
  begin(ctx);
}

// Hold opacity on the real page elements so revealing the image does not
// double-expose the title, byline or actions. Leave all original CSS intact.
function reveal(
  layers: Animation[],
  sky: HTMLCanvasElement,
  veil: HTMLElement,
  { art, windows, buttons, dy }: ReturnType<typeof geometry>,
) {
  const track = (node: Element | null | undefined, frames: Keyframe[]) => {
    if (!node) return;
    const a = node.animate(frames, { duration, fill: 'both', easing: 'linear' });
    layers.push(a);
    a.pause();
    a.currentTime = 0;
    return a;
  };
  const fade = (node: Element | undefined, a: number, b: number, from = 0, to = 1) => {
    const frames = Array.from({ length: 16 }, (_, i) => {
      const u = i / 15;
      return { offset: a + (b - a) * u, opacity: from + (to - from) * ease(0, 1, u) };
    });
    return track(node, [
      { offset: 0, opacity: from },
      ...frames,
      { offset: 1, opacity: to },
    ]);
  };
  const skyFade = fade(sky, 0.272, 0.857, 1, 0);
  fade(veil, 0.687, 0.973, 1, 0);
  for (const { name, on } of windowCues(windows))
    fade(buttons.get(name), on, on + 0.069);
  const end = 0.737 + 0.086 * ease(0, 220, -dy);
  for (const [sel, a, b] of [
    ['.hero-eyebrow', end, 0.943],
    ['#hero-title', end + 0.014, 0.961],
    ['.hero-description', end + 0.046, 0.982],
    ['.hero-actions', end + 0.064, 0.995],
    ['.hero-proof', 0.849, 0.993],
    ['.painting-credit', 0.844, 0.978],
    ['.painting-tools', 0.86, 0.991],
    ['#site-header', 0.846, 0.994],
  ] as const)
    track(document.querySelector(sel), [
      { opacity: 0, offset: 0 },
      { opacity: 0, offset: a, easing: 'cubic-bezier(.35,0,.29,1)' },
      { opacity: 1, offset: b },
      { opacity: 1, offset: 1 },
    ]);
  if (dy < 0)
    for (const el of art) {
      const frames = Array.from({ length: 90 }, (_, i) => {
        const t = i / 89;
        return { offset: t, translate: `0 ${offset(t)}px` };
      });
      track(el, frames);
    }
  function offset(t: number) {
    return dy * (ease(0.513, 0.77, t) - ease(0.854, 1, t));
  }
  return { offset, skyFade };
}

function play(layer: Animation, first: number) {
  layer.play();
  layer.startTime = first;
}

// Split the first covered paints of the hero actions, map and sticky header.
// A late tick can cross several cues. The sky remains opaque until 0.272.
function uncover(portal: HTMLElement, t: number) {
  if (t >= lift * 0.85 && !portal.hasAttribute('data-backdrop'))
    portal.dataset.backdrop = '';
  if (t >= lift && !portal.hasAttribute('data-map')) portal.dataset.map = '';
  if (t >= 0.18 && !portal.hasAttribute('data-header')) portal.dataset.header = '';
}

function begin({ portal, shadow, signal, finish, limit, remember }: Entrance) {
  const w = portal.clientWidth,
    h = portal.clientHeight;
  if (w < 270 || h < 250) {
    finish('viewport');
    return;
  }
  const layout = geometry(h);
  const { crop, windows, dy, shift } = layout;
  const veil = document.createElement('div'),
    sky = document.createElement('canvas'),
    fire = document.createElement('canvas'),
    atlas = document.createElement('canvas');
  veil.className = 'veil';
  for (const node of [veil, sky, fire]) node.setAttribute('aria-hidden', 'true');
  const layers: Animation[] = [];
  let raf = 0,
    first: number | undefined;
  onAbort(signal, () => {
    cancelAnimationFrame(raf);
    for (const anim of layers) anim.cancel();
    for (const canvas of [sky, fire, atlas]) {
      canvas.width = 0;
      canvas.height = 0;
    }
  });
  for (const canvas of [sky, fire])
    canvas.addEventListener(
      'contextlost',
      () => {
        finish('context');
      },
      { signal },
    );
  const paint = illuminate({
    sky,
    fire,
    atlas,
    width: w,
    height: h,
    rect: crop,
    windows,
  });
  shadow.append(veil, sky, fire);
  portal.style.background = 'transparent';
  const { offset, skyFade } = reveal(layers, sky, veil, layout);
  let held = skyFade;
  const offer = attach(portal, signal);
  function tick(time: number) {
    if (signal.aborted) return;
    try {
      if (document.hidden) {
        finish('hidden');
        return;
      }
      if (first === undefined) {
        if (!remember()) {
          finish('bypass');
          return;
        }
        first = time;
        performance.mark('first-light-start');
        for (const layer of layers) if (layer !== held) play(layer, first);
      } else if (held && portal.hasAttribute('data-header')) {
        // Native opacity can advance while the stage misses every covered cue.
        // Rejoin the original clock on the tick after the last gate opened.
        play(held, first);
        held = undefined;
      }
      const t = (time - first) / duration;
      uncover(portal, t);
      if (t >= 1) {
        finish('complete');
        return;
      }
      const [x, y] = shift();
      const camera = dy ? offset(t) : 0;
      paint(t, camera - dy, x, y, camera);
      offer?.(t, time);
      raf = requestAnimationFrame(tick);
    } catch {
      finish('render');
    }
  }
  limit(duration + 850);
  raf = requestAnimationFrame(tick);
}
