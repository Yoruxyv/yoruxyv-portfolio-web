// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { required, track } from './motion';
import type { Motion } from './motion';
import { clamp } from './timeline';

export function painting(section: HTMLElement, motion: Motion, signal: AbortSignal) {
  const plate = required(section, '.plate');
  const original: SVGImageElement & { decode?: () => Promise<void> } = required(
    plate,
    '#original',
    SVGImageElement,
  );
  const fallback = () => {
    const replacement = original.dataset.fallback;
    if (
      !signal.aborted &&
      replacement &&
      original.getAttribute('href') !== replacement
    ) {
      original.setAttribute('href', replacement);
    }
  };
  original.addEventListener('error', fallback, { once: true, signal });
  // An unsupported image may have failed before the deferred script ran.
  original.decode?.().catch(fallback);
  const range = required(section, 'input', HTMLInputElement);
  const buttons = section.querySelectorAll<HTMLElement>('[data-set]');
  const labels = required(plate, '.tags');
  const guides = required(plate, '.lines');
  const joined = required(plate, '.joined');
  const lights = required(plate, '.window-lights');
  const seam = required(plate, '.seam');
  const sheets = ['paint', 'land', 'depth'].map((name) => {
    const group = required(plate, '.' + name);
    return { group, plane: required(group, ':scope > g') };
  });
  let first = true;
  let position = 1;
  function spread(v: number) {
    position = v;
    const percent = Math.round(v * 100);
    track(range, percent, percent / 100);
    const angle = clamp(v * 1.78);
    const tilt = angle * angle * (3 - 2 * angle);
    const height = clamp((v - 0.13) / 0.87);
    // Project the original 1879 × 1500 traced coordinates onto parallel planes.
    const a = 0.342 - 0.118 * tilt,
      b = -0.062 * tilt,
      c = 0.15 * tilt,
      d = 0.342 - 0.256 * tilt;
    const x = 410 - 29.05 * tilt - (1879 * a + 1500 * c) / 2;
    sheets.forEach(({ group, plane }, index) => {
      const y = 306.95 - (1879 * b + 1500 * d) / 2 + (index - 1) * 137 * height;
      if (group.hasAttribute('transform')) group.removeAttribute('transform');
      plane.setAttribute('transform', `matrix(${a} ${b} ${c} ${d} ${x} ${y})`);
    });
    labels.setAttribute('opacity', String(clamp((v - 0.84) / 0.16)));
    guides.setAttribute('opacity', String(0.76 * clamp((v - 0.6) / 0.4)));
    joined.setAttribute('opacity', String(1 - clamp((v - 0.1) / 0.16)));
    lights.setAttribute('opacity', String(clamp(1 - v * 8)));
    seam.setAttribute('opacity', String(clamp((v - 0.13) * 7)));
    for (const button of buttons)
      button.setAttribute(
        'aria-pressed',
        String(Number(button.dataset.set) === percent),
      );
  }

  function open(target: number) {
    motion.stop();
    const from = position;
    const distance = Math.abs(target - from);
    if (motion.reduced.matches || distance < 0.012) {
      spread(target);
      return;
    }
    motion.play((first ? 1540 : 1180) * Math.max(0.4, distance), (q) => {
      spread(from + (target - from) * (0.5 - 0.5 * Math.cos(Math.PI * q)));
      if (q === 1 && target === 0) {
        lights.querySelectorAll('g').forEach((node, i) => {
          motion.animate(
            node,
            [{ opacity: 0.22 }, { opacity: 1 }, { opacity: 0.78 }, { opacity: 1 }],
            520,
            36 * i,
          );
        });
      }
    });
  }
  for (const button of buttons)
    button.addEventListener(
      'click',
      () => {
        open(Number(button.dataset.set) / 100);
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
      motion.stop();
      spread(range.valueAsNumber / 100);
    },
    { signal },
  );
  return {
    activate() {
      if (first && !motion.reduced.matches) {
        spread(0);
        open(1);
      } else spread(position);
      first = false;
    },
  };
}
