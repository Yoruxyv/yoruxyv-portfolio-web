// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.

export type Point = [x: number, y: number];
export type Crop = Pick<DOMRectReadOnly, 'left' | 'top' | 'width' | 'height'>;
export const duration = 3640;
export const lift = 0.132,
  settle = 0.791;
const { sin, cos, PI, min, max, hypot } = Math;
export const clamp = (x: number) => min(1, max(0, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function ease(a: number, b: number, x: number) {
  const u = clamp((x - a) / (b - a));
  return u * u * (3 - 2 * u);
}
export const bell = (a: number, b: number, t: number) => sin(PI * ease(a, b, t)) ** 2;

// Uniform cubic spans share position, tangent and acceleration at their joins.
// The same route supplies the core, filaments and all delayed particle births.
function spline(knots: Point[]) {
  function knot(i: number) {
    const point = knots[i];
    if (!point) throw new Error('Missing flight control');
    return point;
  }
  const n = knots.length - 3;
  return (p: number): Point => {
    const s = n * clamp(p),
      i = min(n - 1, Math.floor(s)),
      u = s - i,
      v = 1 - u;
    const a = v ** 3,
      b = 4 - 6 * u * u + 3 * u ** 3,
      c = 4 - 6 * v * v + 3 * v ** 3,
      d = u ** 3;
    const axis = (j: 0 | 1) =>
      (a * knot(i)[j] + b * knot(i + 1)[j] + c * knot(i + 2)[j] + d * knot(i + 3)[j]) /
      6;
    return [axis(0), axis(1)];
  };
}

function flightSamples(curve: (t: number) => Point, n: number) {
  const points = Array.from({ length: n + 1 }, (_, i) => ({
    point: curve(i / n),
    cost: 0,
    arc: 0,
    time: 0,
  }));
  return function sample(i: number) {
    const entry = points[i];
    if (!entry) throw new Error('Missing flight sample');
    return entry;
  };
}

type ReadSample = ReturnType<typeof flightSamples>;
const angle = (a: Point, b: Point) => Math.atan2(b[1] - a[1], b[0] - a[0]);

function measureBends(sample: ReadSample, n: number, scale: number) {
  const dist = (a: Point, b: Point) => hypot(b[0] - a[0], b[1] - a[1]);
  for (let i = 1; i <= n; i++) {
    const prior = sample(i - 1),
      current = sample(i);
    const a = prior.point,
      b = current.point;
    const d = dist(a, b);
    const left = sample(max(0, i - 6)).point,
      right = sample(min(n, i + 5)).point;
    const da = angle(b, right) - angle(left, a);
    const turn = i < 3 || i > n - 3 ? 0 : Math.abs(Math.atan2(sin(da), cos(da)));
    const curvature = turn / max(0.001, dist(left, a) + dist(b, right));
    current.cost = d * (1 + 0.54 * clamp(curvature * 53 * scale));
    current.arc = prior.arc + d;
  }
}

function smoothTiming(sample: ReadSample, n: number) {
  for (let i = 1; i <= n; i++) {
    let sum = 0,
      weight = 0;
    for (let j = max(i - 8, 1); j <= min(i + 8, n); j++) {
      const w = 9 - Math.abs(j - i);
      sum += sample(j).cost * w;
      weight += w;
    }
    sample(i).time = sample(i - 1).time + sum / weight;
  }
}

// Time costs more per painted pixel on a bend. Smooth those costs before
// inversion so the fairy banks into the spiral and gathers speed on its exit.
function flightClock(curve: (t: number) => Point, scale: number) {
  const n = 480;
  const sample = flightSamples(curve, n);
  measureBends(sample, n, scale);
  smoothTiming(sample, n);
  const total = sample(n).time;
  return (u: number) => {
    const target = clamp(u) * total;
    let i = 0,
      j = n;
    while (j - i > 1) {
      const k = (i + j) >> 1;
      if (sample(k).time < target) i = k;
      else j = k;
    }
    const lo = sample(i),
      hi = sample(j);
    const f = (target - lo.time) / (hi.time - lo.time || 1);
    const a = lo.point,
      b = hi.point;
    return {
      x: mix(a[0], b[0], f),
      y: mix(a[1], b[1], f),
      angle: angle(a, b),
      s: mix(lo.arc, hi.arc, f),
    };
  };
}

/** Compose the entrance in viewport CSS pixels. The landing is the painted Train pane. */
export function compose(width: number, height: number, rect: Crop, landing: Point) {
  const small = width <= 800;
  const unit = max(0.69, min(1.28, width / 1060, height / 710));
  const pane = (u: number, v: number): Point => [
    rect.left + rect.width * u,
    rect.top + rect.height * v,
  ];
  const start: Point = [
    width * (small ? 0.498 : 0.488),
    min(height * 0.503, landing[1] + (small ? min(48, height * 0.06) : -74)),
  ];
  const [sx, sy] = start,
    [lx, ly] = landing;
  const anchor = pane(0.503, 0.342);
  const x = max(width * 0.38, min(width * 0.767, anchor[0]));
  const y = max(96, min(ly * 0.56, anchor[1]));
  const a = min(rect.width * 0.127, width * 0.145, (width - x) * 0.43);
  const b = min(a * 0.94, (ly - y) * 0.42, (y - 34) * 0.73);
  const orbit = (u: number, v: number): Point => [x + u * a, y + v * b];
  const bowX = max(
    width * 0.082,
    min(sx - width * (small ? 0.33 : 0.16), x - a * 1.72),
  );
  const bowY = min(height * 0.72, max(sy + height * 0.096, y + b * 0.83));
  const stem = landing;
  const knots: Point[] = [
    start,
    start,
    start,
    [sx - (sx - bowX) * 0.33, sy + (bowY - sy) * 0.72],
    [bowX + (sx - bowX) * 0.29, bowY + (bowY - sy) * 0.16],
    [bowX, bowY - 0.21 * b],
    [bowX - 0.07 * a, mix(bowY, y, 0.56)],
    [mix(bowX, x, 0.205), y - 0.31 * b],
    orbit(-1.14, -0.9),
    orbit(-0.44, -1.19),
    orbit(0.53, -1.09),
    orbit(1.11, -0.2),
    orbit(0.87, 0.71),
    orbit(0.08, 0.94),
    orbit(-0.53, 0.44),
    orbit(-0.27, -0.19),
    orbit(0.48, -0.36),
    orbit(1.27, -0.08),
    orbit(1.67, 0.6),
    orbit(1.49, 1.3),
    [mix(x + 1.24 * a, lx, 0.4), mix(y, ly, 0.72)],
    [lx + 0.05 * a, ly - 0.34 * b],
    stem,
    stem,
    stem,
  ];
  const track = flightClock(spline(knots), unit);
  // Integrated half-cosine ramps. No speed discontinuity into the coast.
  const accel = 0.205,
    brake = 0.235,
    norm = 1 - 0.5 * (accel + brake);
  const ramp = (q: number, r: number) => (q - (r * sin((PI * q) / r)) / PI) * 0.5;
  function at(t: number) {
    const u = clamp((t - lift) / (settle - lift));
    const distance =
      u < accel
        ? ramp(u, accel)
        : u > 1 - brake
          ? norm - ramp(1 - u, brake)
          : u - 0.5 * accel;
    return track(distance / norm);
  }
  const lead = small ? 0.038 : 0;
  const stars = (
    [
      [0.36, 0.53, 0.268 + lead, 1],
      [0.335, 0.337, 0.32 + lead, 0.78],
      [0.25, 0.19, 0.379 + lead, 0.86],
      [0.702, 0.244, 0.508, 1.02],
      [0.895, 0.19, 0.562, 1.13],
    ] as const
  ).map(([u, v, t, size]) => ({ pos: pane(u, v), t, size }));
  const center: Point = [x, y];
  return { at, unit, start, stars, center, a, b };
}

/** Light Train first, then follow the actual pane order. Atlas has a separate glint. */
export function windowCues(windows: Record<string, Point>) {
  return Object.entries(windows)
    .filter(([k]) => k !== 'atlas')
    .sort(([k, [x]], [l, [u]]) => (k === 'train' ? -1 : l === 'train' ? 1 : x - u))
    .map(([name, point], i) => ({
      name,
      point,
      on: i === 0 ? 0.731 : 0.759 + (i - 1) * 0.03,
    }));
}
