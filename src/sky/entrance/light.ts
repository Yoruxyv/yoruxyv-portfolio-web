// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import {
  compose,
  lift,
  settle,
  clamp,
  ease,
  bell,
  mix,
  windowCues,
  type Crop,
  type Point,
} from './motion';

type Brush = CanvasRenderingContext2D;
type Route = ReturnType<typeof compose>;
type Glow = ReturnType<typeof lamps>;
interface Layers {
  sky: HTMLCanvasElement;
  fire: HTMLCanvasElement;
  atlas: HTMLCanvasElement;
  width: number;
  height: number;
  rect: Crop;
  windows: Record<string, Point>;
}

const { PI, sin, cos, max, min, sqrt, abs } = Math,
  tau = 2 * PI;
const rays = new Path2D(
  'M0 -1 C.055 -.121 .105 -.058 1 0 C.11 .05 .055 .112 0 1 C-.055 .115 -.11 .059 -1 0 C-.112 -.053 -.056 -.114 0 -1Z',
);
// The seeds and sample order fix the position of every painted dash and spark.
function randomSource(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function paint(
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  density: number,
  limit: number,
  opaque = false,
) {
  const d = min(devicePixelRatio, density, sqrt(limit / (w * h)));
  canvas.width = max(1, Math.round(w * d));
  canvas.height = max(1, Math.round(h * d));
  const ctx = canvas.getContext('2d', { alpha: !opaque });
  if (!ctx) throw Error('2D unavailable');
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  return ctx;
}
function star(
  c: Brush,
  x: number,
  y: number,
  r: number,
  alpha: number,
  color = '#fff1bd',
  angle = 0,
  width = 0.8,
) {
  if (alpha <= 0.002 || r <= 0) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(r * width, r);
  c.globalAlpha = alpha;
  c.fillStyle = color;
  c.fill(rays);
  c.restore();
}
function wash(
  c: Brush,
  x: number,
  y: number,
  r: number,
  opacity: number,
  color: string,
  aspect = 1,
) {
  c.save();
  c.translate(x, y);
  c.scale(1, aspect);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color + '00');
  c.fillStyle = g;
  c.globalAlpha = opacity;
  c.fillRect(-r, -r, 2 * r, 2 * r);
  c.restore();
}
// A single small atlas for soft light of different temperatures and falloffs.
function lamps(canvas: HTMLCanvasElement) {
  const n = 128;
  canvas.width = 4 * n;
  canvas.height = n;
  const c = canvas.getContext('2d');
  if (!c) throw Error('No light atlas');
  for (const [i, col] of ['#ff9c32', '#ffda79', '#a3d7ff', '#fff5cd'].entries()) {
    const x = i * n + n / 2;
    const g = c.createRadialGradient(x, 64, 0, x, 64, 64);
    for (const [t, a] of [
      [0, 'ff'],
      [0.13, 'ca'],
      [0.37, '68'],
      [0.72, '16'],
      [1, '00'],
    ] as const)
      g.addColorStop(t, col + a);
    c.fillStyle = g;
    c.fillRect(i * n, 0, n, n);
  }
  return (
    ctx: Brush,
    x: number,
    y: number,
    r: number,
    alpha: number,
    hue = 0,
    aspect = 1,
  ) => {
    if (alpha < 0.002 || r < 0.2) return;
    ctx.globalAlpha = alpha;
    ctx.drawImage(
      canvas,
      hue * n,
      0,
      n,
      n,
      x - r,
      y - r * aspect,
      r * 2,
      r * 2 * aspect,
    );
  };
}

// An indigo underpainting. The eddy and the path share a centre. The broken
// brush dashes are placed once. No per-frame texture generation or readbacks.
function night(c: Brush, w: number, h: number, route: Route, glow: Glow) {
  const random = randomSource(21701);
  const {
    unit,
    center: [cx, cy],
    a,
    b,
  } = route;
  c.fillStyle = '#04091c';
  c.fillRect(0, 0, w, h);
  wash(c, 0.49 * w, 0.48 * h, max(w, h) * 0.65, 0.79, '#193a64', 0.85);
  wash(c, 0.28 * w, 0.86 * h, max(w, h) * 0.6, 0.31, '#104267', 0.4);
  wash(c, cx + a, cy - b * 0.25, max(2.5 * a, 0.36 * w), 0.23, '#4b497c', 0.85);
  wash(c, 0.49 * w, h * 0.52, 230 * unit, 0.24, '#1f4d74', 0.6);
  c.lineCap = 'round';
  const inks = [
    '#79a0ce',
    '#8dced5',
    '#b7beee',
    '#739acf',
    '#020e28',
    '#c1ad81',
  ] as const;
  const count = min(5800, Math.round(1650 + w * h * 0.0035));
  for (let i = 0; i < count; i++) {
    const u = random() * 1.1 - 0.05,
      f = random() + random() + random() - 1.5;
    const lane = i % 5;
    const band = (q: number) =>
      lane === 0
        ? 0.5 + 0.134 * sin(q * 7.9) + 0.068 * sin(q * 12 + 1) + f * 0.093
        : lane === 1
          ? 0.34 + 0.118 * sin(q * 6 + 0.9) - 0.03 * cos(q * 10) + f * 0.13
          : 0.77 + 0.068 * sin(q * 8 - 1.5) + f * 0.07;
    let x: number, y: number, dx: number, dy: number;
    if (lane < 3) {
      const v = u + (0.001 + random() ** 2 * 0.019) * (w <= 800 ? 1.65 : 1);
      x = w * u;
      y = h * band(u);
      dx = w * (v - u);
      dy = h * band(v) - y;
    } else {
      const theta = u * 8.4 - 3.6,
        r = 1.65 - u * 1.24 + f * 0.42;
      x = cx + cos(theta) * r * a * 1.25;
      y = cy + sin(theta) * r * b * 0.93;
      const l = random() ** 2 * 0.128 + 0.01;
      dx = -l * a * (1.16 * sin(theta) + 0.17 * cos(theta));
      dy = l * b * (cos(theta) - 0.17 * sin(theta));
    }
    c.strokeStyle = inks[i % 17 === 0 ? 5 : i % 5] ?? inks[0];
    c.globalAlpha = (1 - clamp(abs(f))) * (0.016 + 0.128 * random() ** 2.5);
    c.lineWidth = (0.44 + random() ** 2 * 2.36) * unit;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + dx, y + dy);
    c.stroke();
  }
  // Keep the very same stream after the brushwork, including skipped stars.
  starField(c, w, h, route, glow, random);
}

function distantStars(
  c: Brush,
  w: number,
  h: number,
  glow: Glow,
  random: () => number,
) {
  for (let i = 0; i < min(1550, (w * h) / 1050); i++) {
    const x = w * random(),
      y = h * random(),
      r = 0.19 + random() ** 5 * 1.06;
    if (r > 0.92) glow(c, x, y, 7 * r, 0.35, 2);
    c.globalAlpha = 0.24 + random() ** 2 * 0.55;
    c.fillStyle = i % 4 ? '#b3ceee' : '#fce3ad';
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.fill();
  }
}

function starField(
  c: Brush,
  w: number,
  h: number,
  route: Route,
  glow: Glow,
  random: () => number,
) {
  const { unit } = route;
  distantStars(c, w, h, glow, random);
  for (let i = 0; i < (w <= 800 ? 11 : 22); i++) {
    const x = w * random(),
      y = h * random(),
      r = (2 + random() ** 2 * 5) * unit;
    if (Math.hypot(x - route.start[0], y - route.start[1]) < 100 * unit) continue;
    glow(c, x, y, r * 3, 0.35, i % 3 ? 1 : 2);
    star(c, x, y, r, 0.67, i % 3 ? '#ffe5b2' : '#d0e8ff', 0.16);
  }
  c.globalAlpha = 1;
}

// Hairlines follow the history of the same light. Fade and width taper in
// time, keeping the fast crossings long and the tight turn easy to read.
function filament(
  c: Brush,
  at: Route['at'],
  t: number,
  unit: number,
  fade: number,
  head: ReturnType<Route['at']>,
) {
  if (t <= lift || t >= settle + 0.232) return;
  const n = 48,
    first = at(t - 0.232),
    trail = [first];
  for (let i = 1; i <= n; i++) trail.push(at(t - (1 - i / n) * 0.232));
  const amount = clamp((head.s - first.s) / (unit * 81));
  if (amount < 0.001) return;
  c.lineCap = 'round';
  for (const side of [0, -1, 1, -2, 2]) {
    c.strokeStyle = side === 0 ? '#ffda84' : side > 0 ? '#ffdfaa' : '#ffb252';
    strand(c, trail, t, unit, fade * amount, side);
  }
}

function strand(
  c: Brush,
  trail: ReturnType<Route['at']>[],
  t: number,
  unit: number,
  intensity: number,
  side: number,
) {
  const n = trail.length - 1;
  const k = abs(side);
  const alpha = k === 0 ? 0.89 : k === 1 ? 0.47 : 0.3;
  let prevX = 0,
    prevY = 0;
  for (const [i, pt] of trail.entries()) {
    const u = i / n;
    const spread =
      side *
      unit *
      (1 - u) ** 0.84 *
      (4.5 + 2.9 * sin(7 * u + 17 * t + k) + 2.1 * cos(14 * u - 10 * t + side));
    const x = pt.x - sin(pt.angle) * spread,
      y = pt.y + cos(pt.angle) * spread;
    if (i % 3 === 1) {
      c.beginPath();
      c.moveTo(prevX, prevY);
    }
    if (i) c.lineTo(x, y);
    if (i && i % 3 === 0) {
      c.lineWidth = unit * (k === 0 ? 0.48 + 1.58 * u : 0.32 + 0.53 * u);
      c.globalAlpha = intensity * u ** 1.33 * alpha;
      c.stroke();
    }
    prevX = x;
    prevY = y;
  }
}

/** Paint the underlayer once and return a frame painter driven by the entrance clock. */
export function illuminate({
  sky,
  fire,
  atlas,
  width: w,
  height: h,
  rect,
  windows,
}: Layers) {
  if (!windows.train) throw new Error('Missing Train landing');
  const route = compose(w, h, rect, windows.train);
  const { at, unit, start, stars } = route;
  const glow = lamps(atlas);
  night(paint(sky, w, h, 1.1, 1350000, true), w, h, route, glow);
  const c = paint(fire, w, h, 1.65, 1850000);
  c.globalCompositeOperation = 'lighter';
  const lamp = (
    x: number,
    y: number,
    r: number,
    alpha: number,
    hue = 0,
    aspect = 1,
  ) => {
    glow(c, x, y, r * unit, alpha, hue, aspect);
  };
  const random = randomSource(9440);
  const dust = Array.from({ length: 164 }, (_, i) => {
    const birth = mix(lift + 0.018, settle - 0.028, (i + random()) / 164);
    const { x, y, angle } = at(birth);
    const direction = angle + (random() - 0.5) * PI * 1.68 + PI;
    const drift = (11 + random() ** 2 * 58) * unit;
    return {
      x,
      y,
      birth,
      life: 0.102 + random() * 0.184,
      dx: cos(direction) * drift,
      dy: sin(direction) * drift,
      size: random(),
      turn: random() * tau,
    };
  });
  const seeds = Array.from({ length: 36 }, (_, i) => ({
    r: unit * (46 + random() * 106),
    a: random() * tau,
    size: 1.46 + random() ** 2 * 4.7,
    delay: random() * 0.078,
    spin: 0.71 + random() * 1.12,
    collect: i < 24,
  }));
  const starsInDepth = Array.from({ length: w <= 800 ? 14 : 26 }, () => ({
    x: w * random(),
    y: h * random(),
    s: random(),
    phase: random() * tau,
  }));
  const village = windowCues(windows);
  function lights(t: number, pan: number, dx: number, dy: number, starOffset: number) {
    for (const {
      pos: [x, y0],
      t: on,
      size,
    } of stars) {
      const fire = bell(on - 0.063, on + 0.147, t);
      if (fire <= 0) continue;
      const y = y0 + starOffset;
      lamp(x, y, 95 * size, 0.28 * fire);
      lamp(x, y, 37 * size, 0.4 * fire, 1);
      star(c, x, y, unit * size * (5 + 13 * fire), fire * 0.93, '#ffeac1', 0.07, 1.04);
      star(c, x, y, unit * size * 9, fire * 0.61, '#fff8df', 0.8);
    }
    if (t < 0.685) return;
    if (windows.atlas) {
      const [x, y] = windows.atlas;
      const glint = bell(0.68, 0.796, t);
      lamp(x + dx, y + dy + pan, 20, 0.41 * glint, 1);
      star(c, x + dx, y + dy + pan, 13 * unit, 0.83 * glint, '#ffe1a4', 0.1, 1.35);
    }
    for (const { name: key, point: p, on } of village) {
      const x = p[0] + dx,
        y = p[1] + dy + pan;
      const wave = bell(on, on + 0.105, t),
        warm = ease(on, on + 0.052, t) * (1 - ease(0.934, 1, t));
      const k = key === 'train' ? 1.25 : 1;
      lamp(x, y, 49 * k, 0.32 * wave + 0.11 * warm);
      lamp(x, y, 16 * k, 0.56 * wave + 0.22 * warm, 1, 1.2);
      star(c, x, y, (5 + 9 * wave) * unit, 0.91 * wave, '#fff1b5', 0.04, 1.21);
    }
  }
  // The first sparks spiral inwards, then a smaller scattering accompanies lift.
  function sparks(t: number) {
    for (const d of seeds) {
      const q = clamp(
        (t - d.delay - (d.collect ? 0 : 0.083)) / (d.collect ? 0.109 : 0.188),
      );
      if (!q || q >= 1) continue;
      const r = d.r * (d.collect ? 1 - ease(0, 1, q) : 0.74 * (1 - (1 - q) ** 2));
      const a = d.a + d.spin * q;
      const px = start[0] + r * cos(a),
        py = start[1] + 0.73 * r * sin(a) - 8 * q;
      const shine = sin(PI * q);
      lamp(px, py, 9, 0.25 * shine, 1);
      star(c, px, py, d.size * unit, shine * 0.87, '#ffe2a1', d.a + 0.62 * q);
    }
  }
  return (t: number, pan = 0, dx = 0, dy = 0, starOffset = 0) => {
    c.clearRect(0, 0, w, h);
    const head = at(t),
      fade = 1 - ease(0.8, 0.943, t);
    const rise = ease(-0.016, 0.115, t),
      flare = bell(0.045, 0.192, t),
      catchLight = bell(0.713, 0.857, t);
    const shift = ease(0.57, 0.789, t);
    const x = head.x,
      y = head.y;
    const ambience = 1 - ease(0.54, 0.916, t);
    for (const d of starsInDepth) {
      const twinkle = (0.6 + 0.39 * sin(t * 12 * d.s + d.phase)) * ambience;
      const sx = d.x + unit * (8 + 12 * d.s) * sin(3 * t + d.phase),
        sy = d.y - unit * t * (18 + 50 * d.s);
      lamp(sx, sy, 8, 0.16 * twinkle, 2);
      star(
        c,
        sx,
        sy,
        unit * (1.4 + d.s * 3.4),
        0.85 * twinkle,
        '#c4deff',
        d.phase + t * 0.4,
      );
    }
    lights(t, pan, dx, dy, starOffset);
    sparks(t);
    if (fade <= 0) return;
    // During the short-screen pan the route already ends at the framed pane.
    // Move the entire light, trail and debris together only on the return.
    c.save();
    c.translate(dx * shift, (t >= settle ? pan : 0) + dy * shift);
    filament(c, at, t, unit, fade, head);
    for (const d of dust) {
      const u = (t - d.birth) / d.life;
      if (u < 0 || u >= 1) continue;
      const a = ease(0, 0.048, u) * (1 - u) ** 1.28 * fade;
      const sx = d.x + d.dx * (0.07 + u * 0.74),
        sy = d.y + d.dy * (0.07 + u * 0.64) + u * u * 14 * unit;
      if (d.size > 0.49) lamp(sx, sy, 11, 0.47 * a);
      star(c, sx, sy, unit * (1.24 + d.size ** 3 * 5.55), a, '#ffdf97', d.turn + u);
    }
    const pulse =
      (0.79 + 0.36 * flare + 0.32 * catchLight + 0.039 * sin(27 * t)) * rise * fade;
    if (pulse < 0.002) {
      c.restore();
      return;
    }
    const roll =
      0.075 * sin(t * 14) +
      0.059 * sin(head.angle) * ease(0.16, 0.21, t) * (1 - ease(0.68, 0.79, t));
    lamp(x, y, 158 * pulse, 0.15 * fade);
    lamp(x, y, 83 * pulse, 0.27 * fade);
    lamp(x, y, 39 * pulse, 0.68 * fade);
    lamp(x, y, 17 * pulse, 0.89 * fade, 3);
    lamp(x, y, 116 * pulse, 0.29 * fade, 1, 0.047);
    star(c, x, y, 31.5 * pulse * unit, fade, '#fff9db', roll, 1.16);
    star(c, x, y, 17 * pulse * unit, 0.81 * fade, '#ffe4a2', 0.71 + 0.15 * sin(t * 12));
    star(c, x, y, 10 * pulse * unit, fade, '#ffffef', 0.16);
    c.globalAlpha = fade;
    c.fillStyle = '#fffde7';
    c.beginPath();
    c.arc(x, y, 4.1 * pulse * unit, 0, tau);
    c.fill();
    c.restore();
  };
}
