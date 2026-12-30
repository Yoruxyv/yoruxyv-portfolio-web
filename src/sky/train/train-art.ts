// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { onAbort } from '@/shared/listen';
import {
  type Point,
  type Brush,
  type View,
  type Stop,
  paint,
  TAU,
  clamp,
  rng,
  grad,
  glow,
  star,
  mod,
  min,
  max,
  hypot,
  floor,
} from './train-paint';
import { coast } from './train-coast';
import { droplets, verge, wires } from './train-carriage';
import { effects, flock, route, trace } from './train-motion';
import { destination, zone, tapFlight, extend, loop } from './train-stroke';
interface Transition {
  art: HTMLCanvasElement;
  id: Stop;
  line: Point[];
}
function stamp(g: Brush, page: HTMLCanvasElement, id: Stop) {
  g.clearRect(0, 0, 216, 216);
  g.save();
  g.translate(108, 108);
  g.beginPath();
  g.arc(0, 0, 106, 0, TAU);
  g.clip();
  const s = min(page.width, page.height) * 0.76;
  const cx = id === 2 ? 0.44 : 0.77;
  g.drawImage(
    page,
    clamp(page.width * cx - s * 0.5, 0, page.width - s),
    page.height * 0.09,
    s,
    s,
    -108,
    -108,
    216,
    216,
  );
  g.beginPath();
  g.setLineDash([2, 6]);
  g.arc(0, 0, 95, 0, TAU);
  g.strokeStyle = '#ffecc3';
  g.lineWidth = 2.3;
  g.stroke();

  g.restore();
}

function grainPattern(c: Brush) {
  const grain = paint(173, 173),
    data = grain.createImageData(173, 173),
    pixels = data.data,
    r = rng(1378);
  for (let k = 0; k < pixels.length; k += 4) {
    pixels[k] = pixels[k + 1] = pixels[k + 2] = r() * 255;
    pixels[k + 3] = 255;
  }
  grain.putImageData(data, 0, 0);
  const texture = c.createPattern(grain.canvas, 'repeat');

  grain.canvas.width = 1;
  return texture ?? 'transparent';
}

/**
 * Drain synchronous drawing steps for immediate hit testing. Only use this
 * outside opening recovery because yielded promises are never awaited here.
 */
export function finish<T>(steps: Generator<void | Promise<void>, T>) {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

// Only the last window size survives a close, as lossless, encoded sheets.
// A late encoder writes into its own array even if the window has changed size.
let saved: { key: string; sheets: (Blob | null | undefined)[] } | undefined;

export function measure(W: number, H: number, used = 216 * 216) {
  for (const canvas of document.querySelectorAll<HTMLCanvasElement>(
    '#portfolio-night-canvas, #living-painting',
  ))
    used += canvas.width * canvas.height;
  const limit = innerWidth <= 800 ? 4_000_000 : 6_000_000;
  const pixels = clamp(limit - used, 1, 2_000_000);
  const D = min(2, devicePixelRatio, Math.sqrt(pixels / (W * H)));
  return { W, H, D, U: min(H / 650, W / 645) };
}
// All coordinates are in CSS pixels. Never carry a sheet into a new scale.
type MotionState = [
  time: number,
  age: number,
  blend: number,
  length: number,
  trail: Point[],
  flight: Point[],
  prior: Pick<Transition, 'id' | 'line'> | undefined,
];

interface Layer {
  g: Brush;
  steps: ReturnType<typeof coast>;
}
let take: ((key: string) => Layer[] | undefined) | undefined;

// Advance the same generators that a cold visit consumes. A selected visit
// takes exclusive ownership even when the last layer has only partly run.
export function prepare(
  dialog: HTMLDialogElement,
  owner: AbortController,
  driven = false,
) {
  if (owner.signal.aborted || dialog.open) return;
  const border = parseFloat(getComputedStyle(dialog).borderTopWidth) * 2;
  const width = min(1220, innerWidth * 0.96) - border;
  const height = min(860, innerHeight * 0.92) - border;
  const view = measure(
    Math.round(width * 0.952),
    Math.round(height - max(66, height * 0.1) - max(113, height * 0.17)),
  );
  const { W, H, D } = view;
  if (!(W > 0 && H > 0 && D === devicePixelRatio && W * H * D * D <= 1500000)) {
    owner.abort();
    return;
  }
  // A trusted hover takes over the exact generators from the entrance.
  // No duplicate canvases and no second frame loop during the film.
  const items = take?.([W, H, D].join()) ?? [];
  const turns = [0, 0];
  let timer = 0,
    job = 0,
    pad: Brush | undefined;
  onAbort(owner.signal, () => {
    cancelAnimationFrame(timer);
    cancelIdleCallback(job);
    if (pad) pad.canvas.width = 1;
    take = undefined;
    for (const { g } of items) g.canvas.width = g.canvas.height = 1;
  });
  take = (key) => {
    const result =
      key === [W, H, D].join() &&
      !items.some((x) => typeof x.g.isContextLost !== 'function' || x.g.isContextLost())
        ? items.splice(0)
        : undefined;
    owner.abort();
    if (driven && result?.length)
      performance.mark('first-light-handoff', { detail: turns });
    return result;
  };

  function watch({ g }: Layer) {
    g.canvas.addEventListener(
      'contextlost',
      () => {
        owner.abort();
      },
      { signal: owner.signal },
    );
  }
  items.forEach(watch);
  function advanceLayer(item: Layer, index: number) {
    const done = item.steps.next().done;
    turns[index] = (turns[index] ?? 0) + 1;
    // The film hands off the canvas and iterator directly. Only dwell needs
    // a pattern snapshot to submit the drawing at each step.
    if (!driven) item.g.createPattern(item.g.canvas, 'no-repeat');
    return done;
  }
  function* paintAhead() {
    for (const [index, layer] of [coast, droplets].entries()) {
      let item = items[index];
      if (!item) {
        const g = paint(W * D, H * D);
        item = { g, steps: layer(g, view, 0) };
        items.push(item);
        watch(item);
      }
      let done;
      do {
        done = advanceLayer(item, index);
        yield;
      } while (!done);
    }
    // The opaque scratch and foreground were never handed off in the eight
    // confirmed Train openings. Leave them to dwell and actual selection.
    if (driven) return;
    const [back, rain] = items;
    if (!back || !rain) return;
    yield* prime(view, back.g.canvas, rain.g.canvas, (p) => {
      pad = p;
    });
    pad = undefined;
  }
  const steps = paintAhead();
  if (driven)
    return () => {
      if (owner.signal.aborted || dialog.open) return true;
      try {
        return steps.next().done === true;
      } catch {
        owner.abort();
        return true;
      }
    };
  let last = 0,
    next = 0;
  // Leave a recovery interval after a slow frame. Idle time is a
  // main-thread hint, not a guarantee that the graphics queue is empty.
  function frame(t: number) {
    if (dialog.open || owner.signal.aborted) return;
    if (t - last > 24) next = max(next, t + 32);
    last = t;
    if (t < next) {
      timer = requestAnimationFrame(frame);
      return;
    }
    job = requestIdleCallback((slot) => {
      if (dialog.open || owner.signal.aborted) return;
      try {
        if (slot.timeRemaining() >= 4 && performance.now() - t < 20) {
          if (steps.next().done) return;
          next = t + (pad || items.length < 2 ? 58 : 32);
        }
        timer = requestAnimationFrame(frame);
      } catch {
        owner.abort();
      }
    });
  }
  timer = requestAnimationFrame(frame);
  return undefined;
}

function* prime(
  view: View,
  back: HTMLCanvasElement,
  rain: HTMLCanvasElement,
  own: (p: Brush) => void,
  texture?: CanvasPattern | string,
) {
  const { W, H } = view;
  const pad = paint(360, 208, false);
  own(pad);
  const c = pad;
  c.scale(c.canvas.width / W, c.canvas.height / H);
  const submit = () => c.createPattern(c.canvas, 'no-repeat');
  c.drawImage(back, 0, 0, W, H);
  submit();
  yield;
  effects(c, view, 0, 1, 0);
  submit();
  yield;
  wires(c, view, 0);
  submit();
  yield;
  c.globalAlpha = 0.065;
  // A cold opening already owns the grain. Hover has no live glass yet.
  c.fillStyle = texture ?? grainPattern(c);
  c.fillRect(0, 0, W, H);
  submit();
  yield;
  c.globalAlpha = 1;
  c.drawImage(rain, 0, 0, W, H);
  submit();
  c.canvas.width = 1;
}
export type Carriage =
  ReturnType<typeof carriage> extends Generator<void | Promise<void>, infer T>
    ? T
    : never;
/**
 * Build a visit's glass and offscreen layers in batches.
 * @param c - Visible glass context. Resizing its backing store clears its pixels.
 * @param view - CSS dimensions and effective scale. Only an exact W, H, D
 * match can restore the stop-zero coast, foreground and rain on opening.
 * @param initial - Start at zero on open. A synchronous resize keeps the active stop.
 * @param surfaces - Caller-owned list for releasing sheets even if setup stops early.
 * @param opening - Visit signal for opening only. Await each yielded decode and
 * check cancellation before resuming. A failed decode falls back to painting.
 * @param paced - Split selected first opens into separate graphics submissions.
 * @param state - Preserve motion and input across a backing-only rescale.
 * @returns The generator completes with drawing and gesture controls. Call
 * snapshot before shrinking the canvases to allow reuse in this document.
 */
export function* carriage(
  c: Brush,
  view: View,
  initial: Stop,
  surfaces: HTMLCanvasElement[],
  opening?: AbortSignal,
  paced = false,
  state?: MotionState,
) {
  yield;
  const { W, H, D, U } = view;
  const glass = c.canvas;
  const key = [W, H, D].join();
  const prior = saved?.key === key ? saved.sheets : [];
  const sheets = prior.slice();

  function sheet(height = 1) {
    const g = paint(W * D, H * D * height);
    surfaces.push(g.canvas);
    return g;
  }

  // Three coasts cover the arriving, departing and preview scenes.
  // Repaint the spare sheet in place even during overlapping gestures.
  const pages = new Map<Stop, Brush>();
  let scene = initial,
    prev: Transition | undefined;
  function skyArt(id: Stop) {
    const cached = pages.get(id);
    if (cached) return cached.canvas;
    let g: Brush | undefined;
    if (pages.size === 3) {
      for (const [key, value] of pages) {
        if (key === scene || key === prev?.id) continue;
        pages.delete(key);
        g = value;
        g.resetTransform();
        g.clearRect(0, 0, g.canvas.width, g.canvas.height);
        break;
      }
    }
    g ??= sheet();
    pages.set(id, g);
    // Submit the layers of a cold view at the same boundaries used on
    // opening. The brush order and synchronous gesture stay intact.
    return finish(resume({ g, steps: coast(g, view, id) }));
  }
  glass.width = max(1, floor(W * D));
  glass.height = max(1, floor(H * D));

  // Resize and gesture painting stay synchronous. On a reopen, copy each
  // matching sheet back into the visit's own canvas before releasing the bitmap.
  const prepared = opening && take?.(key);
  if (prepared) for (const { g } of prepared) surfaces.push(g.canvas);
  function* resume({ steps, g }: Layer) {
    if (!paced) yield* steps;
    else {
      // Ask the canvas for a snapshot at the existing coast and rain
      // boundaries. The browser may submit a batch here, never a GPU fence.
      let step = steps.next();
      while (!step.done) {
        g.createPattern(g.canvas, 'no-repeat');
        yield;
        step = steps.next();
      }
      g.createPattern(g.canvas, 'no-repeat');
    }
    return g.canvas;
  }
  function restore(i: number, paintLayer: typeof coast, height?: number) {
    // Preserve natural foreground submission boundaries for exact antialiasing.
    const readyLayer = i === 1 ? undefined : prepared?.[i / 2];
    const g = readyLayer?.g ?? sheet(height);
    if (i === 0) pages.set(scene, g);
    if (readyLayer) return resume(readyLayer);
    const strokes = paintLayer(g, view, scene);
    const blob = sheets[i];
    if (!opening || !blob)
      return paced && i !== 1 ? resume({ g, steps: strokes }) : strokes;
    const ready = (async () => {
      let image: ImageBitmap | undefined;
      try {
        image = await createImageBitmap(blob);
        if (!opening.aborted) g.drawImage(image, 0, 0);
      } catch {
        sheets[i] = null;
      } finally {
        image?.close();
      }
    })();
    return restored();
    function* restored() {
      yield ready;
      return sheets[i] ? g.canvas : yield* strokes;
    }
  }
  // The grain can be generated while an exact-size coast decodes.
  const landscape = restore(0, coast);
  const texture = grainPattern(c);
  yield;
  let page = yield* landscape,
    preview = page;
  yield;
  // Start both independent restores before waiting. A miss still returns
  // a lazy generator, keeping the original brush order and cancellation points.
  const foreground = restore(1, verge, 0.315),
    water = restore(2, droplets);
  const front = yield* foreground;
  // Only submit after all foreground layers to preserve antialiasing.
  if (paced) c.createPattern(front, 'no-repeat');
  yield;
  const rain = yield* water;
  yield;
  if (paced && !prepared?.[1] && !sheets[0]) {
    yield* prime(view, page, rain, (p) => surfaces.push(p.canvas), texture);
    yield;
  }
  const mask = sheet();
  mask.scale(D, D);
  let [t, age, blend, length, trail, flight] = state ?? [0, 0, 0, 0, [], []];
  const crossing = state?.[6];
  if (crossing) prev = { ...crossing, art: skyArt(crossing.id) };
  if (trail[0]) preview = skyArt(zone(trail[0], H));
  let dirty = !!trail.length;
  const short = min(W, H);
  const peep = short * 0.089;
  const diagonal = hypot(W, H);
  const ceiling = grad(c, 0, U * 5, 0, U * 39, '#fff2c300', '#fff2c31c', '#fff2c300');
  function reveal(points: Point[], radius: number, art: HTMLCanvasElement) {
    mask.clearRect(0, 0, W, H);
    route(mask, points, 0.01);
    // Broken edges of the condensation give way to a clean line in the middle.
    for (let i = 3; i >= 0; i--) {
      mask.lineWidth = radius * 2 + i * 7 * U;
      mask.strokeStyle = i ? '#fff3' : '#fff';
      mask.stroke();
    }
    mask.globalCompositeOperation = 'source-in';
    mask.drawImage(art, 0, 0, W, H);
    mask.globalCompositeOperation = 'source-over';
  }
  function background() {
    if (prev && blend > 0) {
      c.drawImage(prev.art, 0, 0, W, H);
      effects(c, view, prev.id, blend, t);
      // Expand the visitor's actual line, even when it doubles back on itself.
      reveal(prev.line, peep + diagonal * (1 - blend) ** 1.6, page);
      c.drawImage(mask.canvas, 0, 0, W, H);
      dirty = true;
      effects(c, view, scene, clamp(1.25 - 1.9 * blend), t);
    } else {
      prev = undefined;
      c.drawImage(page, 0, 0, W, H);
      effects(c, view, scene, 1, t);
    }
  }
  function draw(dt = 0) {
    age += dt;
    t += dt;
    blend = max(0, blend - dt * 1.03);
    c.setTransform(D, 0, 0, D, 0, 0);
    background();
    const rainStrength = scene === 0 ? 1 : prev?.id === 0 ? blend : 0;
    if (rainStrength) {
      c.save();
      c.translate(0, -(1 - rainStrength) * H * 1.2);
      c.globalAlpha = rainStrength;
      wires(c, view, t);
      c.restore();
    }
    if (age > 6) flight.length = 0;
    else flock(c, view, scene, t, flight, age);
    const dx = mod(t * U * 98, W);
    c.drawImage(front, -dx, H * 0.685, W, H * 0.315);
    c.drawImage(front, W - dx - 0.5, H * 0.685, W + 1, H * 0.315);
    c.save();
    c.globalAlpha = 0.065;
    c.fillStyle = texture;
    c.fillRect(0, 0, W, H);
    c.restore();
    if (rainStrength) {
      c.save();
      c.globalAlpha = rainStrength * rainStrength;
      c.drawImage(rain, 0, 0, W, H);
      c.restore();
    }
    // Reflections from the ceiling lights.
    c.save();
    c.transform(1, -0.032, -0.43, 1, 0, 0);
    c.fillStyle = ceiling;
    for (let j = 0; j < 4; j++) {
      c.fillRect((j - 0.18) * W * 0.32, U * 5, W * 0.273, U * 37);
    }
    c.restore();

    const end = trail.at(-1);
    if (!end) return;
    if (dirty) {
      reveal(trail, peep, preview);
      dirty = false;
    }
    c.drawImage(mask.canvas, 0, 0, W, H);
    trace(c, U, trail, 1);
    glow(c, end.x, end.y, 36 * U, '#ffce62', 0.8);
    star(c, end.x, end.y, 14 * U, '#fffce7');
  }
  function begin(p: Point) {
    trail = [p];
    length = 0;
    dirty = true;
    preview = skyArt(zone(p, H));
  }
  function move(p: Point) {
    const d = extend(trail, p, U);
    if (d) {
      length += d;
      dirty = true;
    }
  }
  function cancel() {
    trail = [];
    preview = page;
  }
  function fly(run: boolean, circle = false) {
    if (circle)
      loop(view).forEach((p, i) => {
        if (i) move(p);
        else begin(p);
      });
    const q = trail[0];
    if (!q) return scene;
    const id = circle ? 4 : destination(trail, length, view);
    flight = length < short * 0.09 ? tapFlight(q, view) : trail;
    age = run ? 0 : 0.31;
    if (id !== scene) {
      const next = skyArt(id);
      prev = run
        ? {
            art: page,
            id: scene,
            line: flight.filter((_, i) => i % 3 === 0 || i === flight.length - 1),
          }
        : undefined;
      blend = run ? 1 : 0;
      scene = id;
      page = next;
    }
    cancel();
    draw();
    return scene;
  }
  function arrow(key: string) {
    if (!trail.length)
      begin({
        x: 0.5 * W,
        y: (key === 'ArrowUp' ? 0.25 : key === 'ArrowDown' ? 0.77 : 0.5) * H,
      });
    const q = trail.at(-1);
    if (!q) return;
    const dx = Number(key === 'ArrowRight') - Number(key === 'ArrowLeft'),
      dy = Number(key === 'ArrowDown') - Number(key === 'ArrowUp');
    move({
      x: clamp(q.x + dx * W * 0.054, 0, W),
      y: clamp(q.y + dy * H * 0.057, 0, H),
    });
  }
  return {
    /**
     * Publish this size before releasing the surfaces. Encode only missing
     * sheets, without waiting for PNG callbacks. A quick reopen copies the
     * available slots and can repaint the rest, including an evicted coast.
     */
    snapshot() {
      saved = { key, sheets };
      [pages.get(0)?.canvas, front, rain].forEach((canvas, i) => {
        // A quick reopen may have painted before the previous PNG finished.
        // Only fill absent slots. A null slot failed decoding on this visit.
        if (sheets[i] === undefined) sheets[i] = prior[i];
        if (!sheets[i]) {
          try {
            canvas?.toBlob((blob) => {
              sheets[i] = blob;
            });
          } catch {
            // Snapshotting is optional. Teardown must always release the glass.
          }
        }
      });
    },
    draw,
    begin,
    move,
    fly,
    arrow,
    cancel,
    view,
    mark(g: Brush) {
      stamp(g, page, scene);
    },
    motionState: (): MotionState => [
      t,
      age,
      blend,
      length,
      trail,
      flight,
      prev && { id: prev.id, line: prev.line },
    ],
    started: () => trail.length > 0,
    revealed: () => !prev,
    finish() {
      prev = undefined;
      blend = 0;
    },
    reset() {
      cancel();
      scene = 0;
      flight = [];
      prev = undefined;
      blend = 0;
      page = skyArt(0);
      preview = page;
      draw();
    },
  };
}
