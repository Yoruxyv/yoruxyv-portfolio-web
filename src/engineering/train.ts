// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { required } from './motion';
import { travel } from './timeline';

function degrees(radians: number) {
  return ((radians * 180) / Math.PI).toFixed(2);
}

export function train(rail: HTMLElement) {
  const line = required(rail, '[data-line]', SVGGElement);
  const path = required(line, 'path', SVGPathElement);
  const scale = Number(line.dataset.scale);
  const body = required(line, '[data-moving]');
  const axle = required(line, '[data-piston]');
  const wheels = line.querySelectorAll('[data-wheel]');
  const cars = line.querySelectorAll<SVGGElement>('[data-car]');
  const vapour = line.querySelectorAll('[data-smoke] ellipse');
  const marks = line.querySelectorAll('.wake,.filament');
  let length = 0;
  let previous: number | null | undefined;

  function prepare() {
    length = Math.ceil(path.getTotalLength() + 2);
    for (const cloud of vapour) {
      cloud.setAttribute('cx', '0');
      cloud.setAttribute('cy', '0');
      cloud.setAttribute('rx', '23');
      cloud.setAttribute('ry', '11');
    }
  }

  function positionCars(x: number, point: DOMPoint, angle: number) {
    // Each carriage follows the curve in the local coordinates of the locomotive.
    cars.forEach((car, j) => {
      const d = (112 + j * 91) * scale;
      if (x < d) {
        car.style.visibility = 'hidden';
        return;
      }
      if (car.style.visibility) car.style.visibility = '';
      const p = path.getPointAtLength(x - d);
      const before = path.getPointAtLength(Math.max(0, x - d - 65 * scale));
      const dx = p.x - point.x,
        dy = p.y - point.y;
      const turn = Math.atan2(p.y - before.y, p.x - before.x || 0.01);
      const tx = (dx * Math.cos(angle) + dy * Math.sin(angle)) / scale;
      const ty = (dy * Math.cos(angle) - dx * Math.sin(angle)) / scale;
      car.setAttribute(
        'transform',
        `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) rotate(${degrees(turn - angle)})`,
      );
    });
  }

  function paint(progress: number | null) {
    if (previous === progress) return;
    if (!length) prepare();
    previous = progress;
    line.setAttribute('visibility', progress === null ? 'hidden' : 'visible');
    if (progress === null) return;
    const { fraction, glide } = travel(progress);
    const x = 121 + 770 * fraction;
    const point = path.getPointAtLength(x);
    const prev = path.getPointAtLength(Math.max(0, x - 96 * scale));
    const angle = Math.atan2(point.y - prev.y, point.x - prev.x);
    body.setAttribute(
      'transform',
      `translate(${point.x.toFixed(2)} ${point.y.toFixed(2)})rotate(${degrees(angle)})scale(${scale})`,
    );
    positionCars(x, point, angle);
    const rotor = x / (scale * 10.5);
    for (const wheel of wheels)
      wheel.setAttribute('transform', `rotate(${degrees(rotor)})`);
    axle.setAttribute(
      'transform',
      `translate(${(3.4 * Math.cos(rotor)).toFixed(1)} ${(3.4 * Math.sin(rotor)).toFixed(1)})`,
    );
    marks.forEach((mark, k) => {
      const tail = Math.min(x, (k ? 185 : 122) * glide * scale);
      mark.setAttribute(
        'stroke-dasharray',
        `0 ${(x - tail).toFixed(2)} ${tail.toFixed(2)} ${length}`,
      );
    });
    vapour.forEach((cloud, j) => {
      const f = (j / 6 + progress * 6) % 1;
      const dx = -34 - f * (49 + glide * 91);
      const dy = -53 - 27 * Math.sqrt(f) - Math.sin(f * 8) * 3;
      cloud.setAttribute(
        'transform',
        `translate(${dx.toFixed(2)} ${dy.toFixed(2)})scale(${(f + 0.43).toFixed(2)})`,
      );
      cloud.setAttribute('opacity', (0.79 * (1 - f) * glide).toFixed(2));
    });
  }
  return paint;
}
