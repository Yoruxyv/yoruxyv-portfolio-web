// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners, onAbort } from '@/shared/listen';

const duration = 1460;
type Point = [number, number];

// Keep the four beats of the original flight as guides for the spline.
function route(x: number, y: number) {
  const w = innerWidth / 2,
    h = innerHeight / 2;
  const s = Math.min(1.35, w / 245, h / 265);
  const sign = x < w ? 1 : -1;
  const dx = sign * s,
    dy = y < h * 0.53 ? -s : s;
  // When the pane sits close to the destination the original crossing can
  // double back on itself. Widen the turn gradually as clearance shrinks.
  const near = s
    ? Math.max(
        0,
        Math.min(1, (100 - Math.abs(x - w) / s) / 54, (188 - Math.abs(y - h) / s) / 60),
      )
    : 0;
  const lift: Point = [x + 32 * dx, y - 66 * dy];
  const crest: Point = [w + 48 * dx, h - 56 * dy];
  const curl: Point = [w - 17 * dx, h - 24 * dy];
  const at = (
    t: number,
    start: number,
    end: number,
    a: Point,
    b: Point,
    c: Point,
    d: Point,
  ) => {
    const u = Math.max(0, Math.min(1, (t - start) / (end - start))),
      v = 1 - u;
    const axis = (k: 0 | 1) =>
      v * v * v * a[k] + 3 * v * v * u * b[k] + 3 * v * u * u * c[k] + u * u * u * d[k];
    return [axis(0), axis(1)] as Point;
  };
  return (t: number): Point => {
    if (t < 465)
      return at(t, 155, 465, [x, y], [x, y - 13 * dy], [x - 8 * dx, y - 37 * dy], lift);
    if (t < 940)
      return at(
        t,
        465,
        940,
        lift,
        [x + (93 + 28 * near) * dx, y - 110 * dy],
        [w + (29 + 42 * near) * dx, h - (139 - 20 * near) * dy],
        crest,
      );
    if (t < 1160)
      return at(
        t,
        940,
        1160,
        crest,
        [w + 57 * dx, h - 18 * dy],
        [w - 12 * dx, h - 49 * dy],
        curl,
      );
    return at(t, 1160, 1340, curl, [w - 21 * dx, h - 4 * dy], [w - 3 * dx, h], [w, h]);
  };
}

// Re-space a fraction of the journey by distance. Keeping most of the
// original timing preserves the hook and the gentle turn into the bloom.
// Uniform cubic B-spline spans share velocity and acceleration at every knot.
function path(x: number, y: number) {
  const guide = route(x, y);
  const start = guide(140),
    end = guide(1340);
  let total = 0,
    last = start;
  const distance = Array.from({ length: 21 }, (_, i) => {
    const p = guide(140 + i * 60);
    total += Math.hypot(p[0] - last[0], p[1] - last[1]);
    last = p;
    return total;
  });
  const lengthAt = (i: number) => distance[i] ?? total;
  const controls = distance.map((arc, i) => {
    if (i < 2) return start;
    if (i > 18) return end;
    const u = i / 20;
    const target = arc * 0.76 + total * 0.24 * u * u * (3 - 2 * u);
    let j = 1;
    while (j < 20 && lengthAt(j) < target) j++;
    const prior = lengthAt(j - 1);
    return guide(140 + 60 * (j - 1 + (target - prior) / (lengthAt(j) - prior || 1)));
  });
  const control = (i: number) => controls[i] ?? (i < 0 ? start : end);
  return (t: number): Point => {
    const k = Math.min(20, Math.max(0, (t - 140) / 60)),
      i = Math.min(19, Math.floor(k)),
      u = k - i,
      v = 1 - u;
    const axis = (n: 0 | 1) =>
      (v ** 3 * control(i - 1)[n] +
        (4 - 6 * u * u + 3 * u ** 3) * control(i)[n] +
        (4 - 6 * v * v + 3 * v ** 3) * control(i + 1)[n] +
        u ** 3 * control(i + 2)[n]) /
      6;
    return [axis(0), axis(1)];
  };
}

// Sample once for all eight lights. Halve the step only where linear
// compositor interpolation would noticeably cut the corner.
function samples(at: ReturnType<typeof path>) {
  const stops: number[] = [0, 80, 140];
  function span(t: number, dt: number, p: Point, q: Point) {
    const m = at(t + dt / 2);
    if (
      dt > 15 &&
      Math.hypot(m[0] - (p[0] + q[0]) / 2, m[1] - (p[1] + q[1]) / 2) > 0.38
    ) {
      span(t, dt / 2, p, m);
      span(t + dt / 2, dt / 2, m, q);
    } else stops.push(t + dt);
  }
  for (let t = 140; t < 1340; t += 60) span(t, 60, at(t), at(t + 60));
  stops.push(1400, duration);
  return stops.map((t) => ({ t, p: at(t) }));
}

const pose = (
  t: number,
  x: number,
  y: number,
  size: number,
  opacity: number,
  angle = 0,
) => ({
  offset: t / duration,
  opacity,
  transform: `translate3d(${x}px,${y}px,0) rotate(${angle}deg) scale(${size})`,
});
function trailFrames(stops: ReturnType<typeof samples>, i: number) {
  const frames: Keyframe[] = [];
  const lag = i * 24;
  for (const {
    t: s,
    p: [px, py],
  } of stops) {
    const t = s ? Math.min(duration, s + lag) : 0;
    const rise = Math.min(1, Math.max(0, (t - 92 - lag) / 188));
    const fade = Math.min(1, Math.max(0, (duration - t) / (i ? 145 : 183)));
    const glow = rise * fade,
      flicker = Math.sin(t * 0.021 - i * 1.8);
    const size = i
      ? (0.97 - i * 0.065) * (0.92 + 0.19 * flicker)
      : 1 + 0.06 * flicker + Math.max(0, 1 - Math.abs(t - 1280) / 110) * 0.35;
    frames.push(
      pose(
        t,
        px + i * 0.29 * flicker,
        py + i * 0.36 * Math.cos(t * 0.018 + i * 0.86),
        size * glow,
        glow * (i ? 1 - i * 0.077 : 1),
        i ? 0 : 13 * flicker,
      ),
    );
    if (t === duration) break;
  }
  return frames;
}

// Each small painted element keeps the same pixels. The compositor can
// sample its transforms while the main thread builds the selected scene.
function light(layer: HTMLElement, x: number, y: number) {
  const position = path(x, y);
  function animate(name: string, frames: Keyframe[]) {
    const node = document.createElement('i');
    node.className = name;
    layer.append(node);
    return node.animate(frames, { duration, fill: 'both' });
  }
  animate('kindle', [
    pose(0, x, y, 0.28, 0),
    pose(105, x, y, 0.7, 0.86),
    pose(205, x, y, 1, 1),
    pose(365, x, y, 1.14, 0.39),
    pose(610, x, y, 1.35, 0),
  ]);
  const w = innerWidth / 2,
    h = innerHeight / 2;
  for (let i = 0; i < 10; i++) {
    const angle = i * 2.4;
    const a = Math.cos(angle),
      b = Math.sin(angle);
    const r = 29 + (i % 4) * 10;
    const start = 32 + i * 14;
    const scale = i % 3 === 0 ? 1 : 0.61;
    const trail = 418 + 49 * i;
    const [tx, ty] = position(trail);
    const motes =
      i % 2
        ? []
        : [
            pose(trail, tx, ty, 0, 0),
            pose(trail + 80, tx + a * 5, ty + 5, 0.69, 0.98),
            pose(trail + 290, tx + 16 * a, ty + 22 + 7 * b, 0, 0, 60),
          ];
    animate('spark', [
      pose(start, x, y, 0, 0),
      pose(start + 118, x + 13 * a, y + 10 * b - 7, scale, 0.95),
      pose(start + 350, x + r * a * 0.72, y + r * b * 0.5 - 33, 0.2, 0),
      ...motes,
      pose(1160 + i * 10, w, h, 0, 0),
      pose(1300 + i * 5, w + r * a * 0.63, h + r * b * 0.52, scale * 1.18, 1, 26),
      pose(duration, w + r * a * 1.48, h + r * b * 1.18 - 8, 0, 0, 68),
    ]);
  }
  animate('bloom', [
    pose(1100, w, h, 0.1, 0),
    pose(1280, w, h, 0.84, 0.97),
    pose(1370, w, h, 1.23, 0.46),
    pose(duration, w, h, 1.65, 0),
  ]);
  const stops = samples(position);
  for (let i = 7; i > 0; i--) animate('gold-tail', trailFrames(stops, i));
  return animate('wisp', trailFrames(stops, 0));
}

/** A first pointer visit owns a temporary top-layer light and a bounded reveal.
 * The modal remains the focus owner. A slow request falls through to the
 * existing status and retry behavior once the light has dispersed. */
export function journey(
  dialog: HTMLDialogElement,
  button: HTMLButtonElement,
  signal: AbortSignal,
) {
  const motion = matchMedia(
    '(prefers-reduced-motion: no-preference) and (forced-colors: none)',
  );
  if (
    !motion.matches ||
    document.hidden ||
    document.body.classList.contains('motion-off')
  )
    return;
  const layer = document.createElement('div');
  if (typeof layer.showPopover !== 'function' || typeof layer.animate !== 'function')
    return;
  // Compact hit targets move independently of the original painted pane.
  const { x, y, width, height } = button.getBoundingClientRect();
  const pane = getComputedStyle(button, '::before');
  const left = parseFloat(pane.left),
    top = parseFloat(pane.top);
  layer.popover = 'manual';
  layer.className = 'gold-flight';
  layer.inert = true;
  layer.setAttribute('aria-hidden', 'true');
  dialog.append(layer);
  let clock: Animation;
  try {
    layer.showPopover();
    clock = light(
      layer,
      x + (Number.isFinite(left) ? left : width / 2),
      y + (Number.isFinite(top) ? top : height / 2),
    );
  } catch {
    layer.remove();
    return;
  }
  dialog.dataset.windowFlight = 'journey';
  dialog.classList.add('boarding');
  const owner = new AbortController();
  const on = listeners(owner.signal);
  let ready = false,
    falling = false,
    finished = false;
  let enter = 0;
  function reveal() {
    if (ready && falling && !finished) {
      dialog.classList.add('landing');
      enter = window.setTimeout(allow, 310);
    }
  }
  // WAAPI may start on a later frame than the click. Align the onset
  // to the actual star once, with a hard bound if its clock is suspended.
  let land = window.setTimeout(() => {
    const wait = Math.min(64, 1130 - Number(clock.currentTime));
    if (wait > 4) land = window.setTimeout(arrive, wait);
    else arrive();
  }, 1130);
  function arrive() {
    falling = true;
    reveal();
  }
  // Release interaction at the end of the crossfade even if animation
  // events are unavailable, suppressed or delivered late.
  let release!: () => void;
  const usable = new Promise<void>((resolve) => {
    release = resolve;
  });
  function allow() {
    dialog.classList.remove('boarding');
    release();
  }

  const end = window.setTimeout(() => {
    finish(false);
  }, duration + 80);
  function finish(skip = true) {
    if (finished) return;
    finished = true;
    clearTimeout(land);
    clearTimeout(enter);
    clearTimeout(end);
    owner.abort();
    signal.removeEventListener('abort', skipFlight);
    layer.remove();
    allow();
    if (skip) {
      dialog.classList.remove('landing');
      dialog.removeAttribute('data-window-flight');
    }
  }
  const skipFlight = () => {
    finish();
  };
  onAbort(signal, skipFlight);
  on(motion, 'change', skipFlight);
  on(window, 'resize', skipFlight);
  on(window, 'pagehide', skipFlight);
  on(document, 'visibilitychange', skipFlight);
  on(dialog, 'keydown', (e) => {
    if (e.key !== 'Escape') skipFlight();
  });
  return () => {
    ready = true;
    reveal();
    return usable;
  };
}
