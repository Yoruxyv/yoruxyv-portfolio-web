// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { clamp } from './timeline';

// This route is static HTML until all three panels can be bound.
export function required<T extends Element = Element>(
  root: ParentNode,
  selector: string,
  type?: { new (): T },
): T {
  const node = root.querySelector<T>(selector);
  if (!node || (type && !(node instanceof type)))
    throw new Error('Missing engineering element: ' + selector);
  return node;
}

export function track(range: HTMLInputElement, value: number, progress: number) {
  if (range.valueAsNumber !== value) range.value = String(value);
  range.style.setProperty('--track', `${(progress * 100).toFixed(2)}%`);
}

// Only one chapter owns playback at a time. Cancel short transitions as well
// when leaving the page or when a visitor enables reduced motion mid-transition.
export class Motion {
  readonly reduced = matchMedia('(prefers-reduced-motion: reduce)');
  private frame = 0;
  private ended: (() => void) | undefined;
  private readonly transitions = new Set<Animation>();

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.ended?.();
    this.ended = undefined;
  }

  suspend() {
    this.stop();
    for (const transition of this.transitions) transition.cancel();
    this.transitions.clear();
  }

  play(duration: number, paint: (position: number) => void, ended?: () => void) {
    this.stop();
    if (this.reduced.matches || document.hidden) {
      paint(1);
      ended?.();
      return;
    }
    this.ended = ended;
    const origin = performance.now();
    const draw = (now: number) => {
      const progress = clamp((now - origin) / duration);
      paint(progress);
      if (progress < 1) this.frame = requestAnimationFrame(draw);
      else this.stop();
    };
    this.frame = requestAnimationFrame(draw);
  }

  animate(node: Element, keyframes: Keyframe[], duration: number, delay = 0) {
    if (this.reduced.matches || document.hidden) return;
    const animation = node.animate(keyframes, {
      duration,
      delay,
      easing: 'cubic-bezier(.17,.67,.21,1)',
      fill: 'backwards',
    });
    this.transitions.add(animation);
    const release = () => {
      this.transitions.delete(animation);
    };
    animation.onfinish = release;
    animation.oncancel = release;
  }
}

const icons = {
  pause: 'M5 4h5v16H5zM14 4h5v16h-5z',
  step: 'M4 4 16 12 4 20ZM17 4H20V20H17Z',
  replay:
    'M21 4V12H13L16 9Q9 3 5 11Q3 19 12 19Q16 19 18 15L21 16Q19 23 10 22Q0 20 2 10Q6 0 18 6Z',
  play: 'M7 3 21 12 7 21Z',
};

interface Playback {
  start: number;
  paint(position: number): void;
  duration(): number;
  step(position: number, reset: boolean): number;
}

export function player(
  section: HTMLElement,
  motion: Motion,
  signal: AbortSignal,
  study: Playback,
) {
  const button = required(section, '.play', HTMLElement);
  const label = required(button, 'span');
  const path = required(button, 'path');
  const range = required(section, 'input', HTMLInputElement);
  let position = study.start;
  // Only a nonzero opening illustration needs to rewind on first play.
  let preview = study.start !== 0;
  let playing = false;
  function sync() {
    const key = motion.reduced.matches
      ? 'step'
      : playing
        ? 'pause'
        : position === 1
          ? 'replay'
          : 'play';
    if (button.dataset.state === key) return;
    button.dataset.state = key;
    label.textContent = button.dataset[key] ?? '';
    path.setAttribute('d', icons[key]);
  }
  function paint(p: number) {
    position = clamp(p);
    study.paint(position);
  }
  function start(from: number) {
    preview = false;
    playing = true;
    paint(from);
    sync();
    motion.play(
      (1 - from) * study.duration(),
      (q) => {
        paint(from + (1 - from) * q);
      },
      () => {
        playing = false;
        sync();
      },
    );
  }
  function play(reset = false) {
    const pause = playing && !reset;
    motion.stop();
    if (pause) return;
    if (motion.reduced.matches) {
      paint(study.step(position, reset));
      sync();
      return;
    }
    start(reset || preview || position === 1 ? 0 : position);
  }
  function seek(to: number, resume = false) {
    motion.stop();
    preview = false;
    paint(to);
    sync();
    if (resume && position < 1 && !motion.reduced.matches) start(position);
  }
  button.addEventListener(
    'click',
    () => {
      play();
    },
    { signal },
  );
  range.addEventListener(
    'pointerdown',
    () => {
      motion.stop();
    },
    { signal },
  );
  range.addEventListener(
    'input',
    () => {
      seek(range.valueAsNumber / Number(range.max));
    },
    { signal },
  );
  motion.reduced.addEventListener('change', sync, { signal });
  return {
    activate() {
      paint(position);
      sync();
    },
    restart() {
      play(true);
    },
    seek,
    retime(project: (current: number) => number) {
      seek(project(position), playing);
    },
  };
}
