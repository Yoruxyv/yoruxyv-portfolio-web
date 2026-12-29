// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { formatTime, railStart } from './measurements';
import { player, required, track } from './motion';
import type { Motion } from './motion';
import { timetable } from './timeline';
import type { Variant } from './timeline';
import { train } from './train';

function requestPaintings(rail: HTMLElement, signal: AbortSignal) {
  if (rail.dataset.requested) return;
  rail.dataset.requested = 'yes';
  const images = Array.from(rail.querySelectorAll<HTMLImageElement>('img[data-src]'));
  const loaded = images.map(async (image) => {
    image.src = image.dataset.src ?? '';
    try {
      await image.decode();
    } catch {
      // Keep the vector railway, clock and controls usable if an image is unavailable.
      if (!image.naturalWidth) image.hidden = true;
    }
  });
  const reveal = () => {
    if (!signal.aborted) rail.classList.add('ready');
  };
  Promise.all(loaded).then(reveal, reveal);
}

type Status = ReturnType<ReturnType<typeof timetable>['at']>;

function indicators(panel: HTMLElement, rail: HTMLElement) {
  const stage = required(panel, '.stage', HTMLElement);
  const signal = required(panel, '.link-signal', HTMLElement);
  const sr = required(signal, '.sr');
  const bulbs = required(panel, '.bulbs');
  const lights = bulbs.querySelectorAll<HTMLElement>('i');
  const words = panel.dataset.labels?.split('|') ?? [];
  const states = panel.dataset.states?.split('/') ?? [];
  const names = [panel.dataset.pair?.split('|'), panel.dataset.groups?.split('|')];
  bulbs.removeAttribute('aria-hidden');
  let last = '';
  let description = '';
  return ({ groups, active, phase, link }: Status, run: Variant) => {
    const key = [phase, ...groups, link].join('-');
    if (key === last) return description;
    last = key;
    const statuses: string[] = [];
    lights.forEach((lamp, i) => {
      const status = groups[i];
      lamp.hidden = status === undefined;
      if (status === undefined) return;
      lamp.dataset.status = String(status);
      const label = `${names[run]?.[i] ?? i + 1} · ${states[status] ?? ''}`;
      lamp.setAttribute('role', 'img');
      lamp.setAttribute('aria-label', label);
      lamp.title = label;
      statuses.push(label);
    });
    signal.dataset.status = String(link);
    sr.textContent = ' · ' + (states[link] ?? '');
    const caption =
      active > 1
        ? (panel.dataset.parallel ?? '').replace('{count}', String(active))
        : (words[phase] ?? '');
    if (stage.textContent !== caption) stage.textContent = caption;
    const links = `${panel.dataset.links ?? ''} ${states[link] ?? ''}`;
    stage.dataset.state = caption + ' · ' + links;
    description = [caption, ...statuses, links].join(' · ');
    rail.classList.toggle('finish', phase === 7);
    panel.classList.toggle('passed', phase === 7);
    return description;
  };
}

export function railway(section: HTMLElement, motion: Motion, signal: AbortSignal) {
  const rail = required(section, '.rail', HTMLElement);
  const gauge = required(section, 'input', HTMLInputElement);
  const elapsed = required(section, '.timer span');
  const total = required(section, '.timer small');
  const panel = required(section, '.telemetry', HTMLElement);
  const rate = required(panel, '.speed', HTMLElement);
  const modes = section.querySelectorAll('.mode button');
  const update = indicators(panel, rail);
  const place = train(rail);
  let pace = 60;
  let run: Variant = 1;
  let schedule = timetable(run);
  let lastSecond = -1;
  let lastTick = -1;

  function paceLabel() {
    rate.textContent = String(pace) + '×';
    rate.title = rate.dataset[pace === 60 ? 'slow' : 'fast'] ?? '';
    rate.setAttribute('aria-label', rate.textContent + ' · ' + rate.title);
  }

  function paint(position: number) {
    const time = position * schedule.finish;
    // At real time the train moves slowly. Five draws per second suffice.
    const tick = Math.floor(time * 5 + 1e-6);
    if (pace === 1 && lastTick === tick) return;
    lastTick = tick;
    const second = Math.floor(time + 1e-6);
    place(schedule.train(Math.max(second, time)));
    track(gauge, second, position);
    if (lastSecond === second) return;
    lastSecond = second;
    const stamp = formatTime(second);
    elapsed.textContent = stamp;
    const status = update(schedule.at(second), run);
    gauge.setAttribute(
      'aria-valuetext',
      `${stamp} / ${formatTime(schedule.finish)} · ${status}`,
    );
  }

  const controls = player(section, motion, signal, {
    start: railStart / schedule.finish,
    paint,
    duration: () => (schedule.finish * 1000) / pace,
    step(position, reset) {
      const second = Math.floor(position * schedule.finish + 1e-6);
      return (reset ? railStart : schedule.next(second)) / schedule.finish;
    },
  });

  function setup() {
    requestPaintings(rail, signal);
    modes.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === run));
    });
    rail.dataset.jobs = run ? '4' : '2';
    gauge.max = String(schedule.finish);
    total.textContent = ' / ' + formatTime(schedule.finish);
    lastTick = -1;
    lastSecond = -1;
    paceLabel();
  }

  rate.addEventListener(
    'click',
    () => {
      pace = pace === 60 ? 1 : 60;
      paceLabel();
      controls.retime();
    },
    { signal },
  );
  modes.forEach((button, i) => {
    button.addEventListener(
      'click',
      () => {
        run = i === 0 ? 0 : 1;
        schedule = timetable(run);
        setup();
        motion.animate(panel, [{ opacity: 0.35 }, { opacity: 1 }], 330);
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
