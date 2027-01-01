// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { player, required, track } from './motion';
import type { Motion } from './motion';
import { flightGap, flightWindow } from './timeline';
import type { Variant } from './timeline';

function flight(group: Element, label: Element, side: Variant) {
  const strand = required(group, '.strand', SVGPathElement);
  const wisp = required(group, '.wisp');
  const wings = required(group, '.wings');
  const brace = required(group, '.missing');
  const tail = group.querySelectorAll('.tail circle');
  let gap = flightGap(0, side);
  let length = 0;
  let last = -1;

  function configure(lens: Variant) {
    last = -1;
    gap = flightGap(lens, side);
    label.textContent = String(gap.duration) + ' ms';
    length = strand.getTotalLength();
    strand.setAttribute(
      'stroke-dasharray',
      `${gap.begin} ${gap.duration / flightWindow} 1`,
    );
    const a = strand.getPointAtLength(length * gap.begin);
    const b = strand.getPointAtLength(length * gap.finish);
    brace.setAttribute('d', `M${a.x} ${a.y - 11}v22M${b.x} ${b.y - 11}v22`);
  }

  function paint(progress: number) {
    // Hold the last presented frame through the gap, then jump to the next one.
    const k = progress >= gap.begin && progress < gap.finish ? gap.begin : progress;
    if (k === last) return;
    last = k;
    const point = strand.getPointAtLength(k * length);
    const near = strand.getPointAtLength(Math.min(length, k * length + 2));
    const angle = (Math.atan2(near.y - point.y, near.x - point.x) * 180) / Math.PI;
    wisp.setAttribute('transform', `translate(${point.x} ${point.y}) rotate(${angle})`);
    wings.setAttribute('transform', `scale(1 ${0.86 + 0.19 * Math.cos(k * 72)})`);
    tail.forEach((spark, j) => {
      const n = k - (j + 1) * 0.006;
      if (n < 0 || (n > gap.begin && n < gap.finish)) {
        spark.setAttribute('opacity', '0');
        return;
      }
      const pt = strand.getPointAtLength(length * n);
      spark.setAttribute('cx', String(pt.x));
      spark.setAttribute('cy', String(pt.y + Math.sin(n * 45 + j * 7.4) * j * 0.7));
      spark.setAttribute('opacity', String(0.88 - j * 0.06));
    });
  }
  return { configure, paint };
}

export function fairy(section: HTMLElement, motion: Motion, signal: AbortSignal) {
  const range = required(section, 'input', HTMLInputElement);
  const comparison = required(section, '.comparison');
  const modes = section.querySelectorAll('.mode button');
  const paths = section.querySelectorAll('.flow');
  const labels = comparison.querySelectorAll('strong');
  const flights = ([0, 1] as const).map((side) =>
    flight(paths.item(side), labels.item(side), side),
  );
  let lens: Variant = 0;
  const controls = player(section, motion, signal, {
    start: 0.21,
    paint(position) {
      const percent = Math.round(position * 100);
      track(range, percent, percent / 100);
      for (const path of flights) path.paint(position);
    },
    duration: () => flightWindow * 6,
    step(position, reset) {
      if (reset) return flightGap(lens, 0).begin;
      return position >= 1 ? 0 : Math.min(1, position + 0.1);
    },
  });
  function setup() {
    modes.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === lens));
    });
    for (const path of flights) path.configure(lens);
  }
  modes.forEach((button, i) => {
    button.addEventListener(
      'click',
      () => {
        lens = i === 0 ? 0 : 1;
        setup();
        motion.animate(
          comparison,
          [
            { opacity: 0.65, transform: 'translateY(4px)' },
            { opacity: 1, transform: 'none' },
          ],
          300,
        );
        controls.restart();
      },
      { signal },
    );
  });
  return {
    activate() {
      setup();
      controls.activate();
    },
  };
}
