// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Cinematic arrivals, 28 December 2026.
import { listeners } from '@/shared/listen';

const duration = 1460;
const { abs, cos, hypot, max, min, sin } = Math;
type Point = [number, number];

// Keep the four beats of the original flight as guides for the spline.
function route(x: number, y: number) {
  const w = innerWidth / 2,
    h = innerHeight / 2;
  const s = min(1.35, w / 245, h / 265);
  const sign = x < w ? 1 : -1;
  const dx = sign * s,
    dy = y < h * 0.53 ? -s : s;
  // When the pane sits close to the destination the original crossing can
  // double back on itself. Widen the turn gradually as clearance shrinks.
  const near = s
    ? max(0, min(1, (100 - abs(x - w) / s) / 54, (188 - abs(y - h) / s) / 60))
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
    const u = max(0, min(1, (t - start) / (end - start))),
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
    total += hypot(p[0] - last[0], p[1] - last[1]);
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
    const k = min(20, max(0, (t - 140) / 60)),
      i = min(19, Math.floor(k)),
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
    if (dt > 15 && hypot(m[0] - (p[0] + q[0]) / 2, m[1] - (p[1] + q[1]) / 2) > 0.38) {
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
    const t = s ? min(duration, s + lag) : 0;
    const rise = min(1, max(0, (t - 92 - lag) / 188));
    const fade = min(1, max(0, (duration - t) / (i ? 145 : 183)));
    const glow = rise * fade,
      flicker = sin(t * 0.021 - i * 1.8);
    const size = i
      ? (0.97 - i * 0.065) * (0.92 + 0.19 * flicker)
      : 1 + 0.06 * flicker + max(0, 1 - abs(t - 1280) / 110) * 0.35;
    frames.push(
      pose(
        t,
        px + i * 0.29 * flicker,
        py + i * 0.36 * cos(t * 0.018 + i * 0.86),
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
    const flight = node.animate(frames, { duration, fill: 'both' });
    // A slow response can outlive these lights. Only the drawing keeps playing.
    flight.onfinish = () => {
      node.remove();
    };
    return flight;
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
    const a = cos(angle),
      b = sin(angle);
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
      pose(start, x + r * a, y + r * b, 0, 0),
      pose(start + 118, x + 13 * a, y + 10 * b - 7, scale, 0.95),
      pose(start + 272, x, y - 17, 0, 0),
      ...motes,
      pose(1160 + i * 10, w, h, 0, 0),
      pose(1300 + i * 5, w + r * a * 0.63, h + r * b * 0.52, scale * 1.18, 1, 26),
      pose(duration, w + r * a * 1.48, h + r * b * 1.18 - 33, 0, 0, 68),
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
 * The modal remains the focus owner. Six painted endings can wait for the loader.
 * Its 8 s timeout still owns failure. The last timer also bounds the fade. */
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
  const { classList } = dialog;
  const layer = document.createElement('div');
  // The creation block below removes the layer on missing popover or animation support.
  // Compact hit targets move independently of the original painted pane.
  const { x, y, width, height } = button.getBoundingClientRect();
  const pane = getComputedStyle(button, '::before');
  const offset = (css: string, span: number) => {
    const n = parseFloat(css);
    return Number.isFinite(n) ? n : span / 2;
  };
  layer.popover = 'manual';
  layer.className = 'gold-flight';
  layer.inert = true;
  layer.setAttribute('aria-hidden', 'true');
  dialog.append(layer);
  // Overlap the last 100 ms of the original bloom with the scene reveal.
  const arrival = 1360;
  let clock: Animation;
  try {
    const ink = dialog.querySelector('.afterglow');
    if (ink) layer.append(ink.cloneNode(true));
    layer.showPopover();
    clock = light(layer, x + offset(pane.left, width), y + offset(pane.top, height));
  } catch {
    layer.remove();
    return;
  }
  dialog.dataset.windowFlight = 'journey';
  classList.add('boarding');
  const owner = new AbortController();
  const on = listeners(owner.signal);
  // One signal from the aligned flight clock, one from the verified mount.
  // The loader calls its continuation once while this visit still owns boarding.
  let pending = 2;
  const later = setTimeout;
  const cancel = clearTimeout;
  let enter: ReturnType<typeof later> | undefined;
  function reveal() {
    if (--pending === 0) {
      classList.add('landing');
      // A late paint can start the waves after the normal cleanup deadline.
      // Keep the hard bound for a suppressed animation. Input never waits for it.
      const finale = layer.querySelector('[data-finale]');
      if (finale) on(finale, 'animationend', done);
      else {
        cancel(end);
        end = later(done, 370);
      }
      enter = later(allow, 310);
    }
  }
  // WAAPI may start on a later frame than the click. Align the onset
  // to the actual star once, with a hard bound if its clock is suspended.
  let land = later(() => {
    const wait = min(64, arrival - Number(clock.currentTime));
    if (wait > 4) land = later(reveal, wait);
    else reveal();
  }, arrival);
  // Release interaction at the end of the crossfade even if animation
  // events are unavailable, suppressed or delivered late.
  let release!: () => void;
  const usable = new Promise<void>((resolve) => {
    release = resolve;
  });
  function allow() {
    classList.remove('boarding');
    release();
  }

  let end = later(done, 8450);
  function done() {
    if (owner.signal.aborted) return;
    cancel(land);
    cancel(enter);
    cancel(end);
    owner.abort();
    layer.remove();
    allow();
  }
  const skipFlight = () => {
    done();
    classList.remove('landing');
    delete dialog.dataset.windowFlight;
  };
  on(signal, 'abort', skipFlight);
  on(motion, 'change', skipFlight);
  on(window, 'resize', skipFlight);
  on(window, 'pagehide', skipFlight);
  on(document, 'visibilitychange', skipFlight);
  on(dialog, 'keydown', (e) => {
    if (e.key !== 'Escape') skipFlight();
  });
  return () => {
    reveal();
    return usable;
  };
}
