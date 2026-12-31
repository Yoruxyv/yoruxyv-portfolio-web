// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { formatTime, initialPace, phases } from './measurements';
import { player, required, track } from './motion';
import type { Motion } from './motion';
import { journey } from './timeline';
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

type Moment = ReturnType<ReturnType<typeof journey>['locate']>;
type State = ReturnType<Moment['run']['at']>;

// Mounting points on the stone arches of the 1000 × 628 painting. In the
// eight-job run, the two central arches each support a pair of lamps.
const hooks: Record<number, number[][]> = {
  2: [
    [391, 514],
    [535, 516],
  ],
  4: [
    [249, 507],
    [391, 514],
    [535, 516],
    [680, 511],
  ],
  8: [
    [126, 492],
    [249, 507],
    [355, 522],
    [427, 523],
    [499, 524],
    [571, 523],
    [680, 511],
    [823, 498],
  ],
};

function jobName(index: number, count: number) {
  const half = count / 2;
  return (
    (index < half ? 'Chromium' : 'Firefox + WebKit') +
    (half === 1 ? '' : ` ${(index % half) + 1}`)
  );
}

function lanterns(section: HTMLElement, states: string[], motion: Motion) {
  const labels = section.querySelectorAll<HTMLElement>('.jobs span');
  const lamps = Array.from(
    section.querySelectorAll<SVGGElement>('.lamps > g'),
    (light, i) => ({
      light,
      flame: required(light, '.burn'),
      label: labels.item(i),
    }),
  );
  let previous: State | undefined;
  let tick = -1;
  function mount({ jobs }: Moment['run']) {
    previous = undefined;
    tick = -1;
    lamps.forEach(({ light, label }, i) => {
      const hook = hooks[jobs.length]?.[i];
      label.hidden = !hook;
      light.style.display = hook ? '' : 'none';
      if (hook) light.setAttribute('transform', 'translate(' + hook.join(' ') + ')');
    });
  }
  function update({ jobs }: Moment['run'], state: State, frame: number) {
    if (previous === state && tick === frame) return;
    jobs.forEach(([start, end], i) => {
      const lamp = lamps[i],
        value = state.groups[i];
      if (!lamp || value === undefined) return;
      const { light, flame, label } = lamp;
      const changed = previous?.groups[i] !== value;
      if (changed) {
        light.dataset.state = String(value);
        label.textContent = `${jobName(i, jobs.length)} · ${formatTime(start)}–${formatTime(end)} · ${states[value]}`;
      }
      if (previous?.last !== state.last)
        light.classList.toggle('last', i === state.last);
      // No independent flicker loop. Seeking restores the exact same flame.
      if (value === 1 && (changed || frame !== tick)) {
        const strength = motion.reduced.matches
          ? 1
          : Math.sin(frame * 0.29 + i) * 0.12 + 0.86;
        flame.setAttribute('opacity', strength.toFixed(2));
      }
    });
    previous = state;
    tick = frame;
  }
  return { mount, update };
}

function display(
  section: HTMLElement,
  rail: HTMLElement,
  range: HTMLInputElement,
  motion: Motion,
) {
  const timer = required(section, '.timer span'),
    total = required(section, '.timer small');
  const stage = required(section, '.stage'),
    final = required(section, '.signal');
  const words = required(section, '.telemetry', HTMLElement).dataset;
  const stages = words.stages?.split('|') ?? [];
  const [last, signal, links] = words.labels?.split('|') ?? [];
  const states = words.states?.split('|') ?? [];
  const lights = lanterns(section, states, motion);
  const place = train(rail);
  const buttons = section.querySelectorAll('.times button');
  const hints = section.querySelectorAll<HTMLElement>('.hint');
  const captions = section.querySelectorAll<HTMLElement>('.face');
  let chapter = -1,
    second = -1,
    tick = -1;
  let state: State;

  function change({ index, run }: Moment) {
    chapter = index;
    second = tick = -1;
    buttons.forEach((button, i) => {
      button.setAttribute('aria-pressed', String(i === index));
      hints.item(i).hidden = captions.item(i).hidden = i !== index;
    });
    total.textContent = ' / ' + formatTime(run.finish);
    lights.mount(run);
  }
  function status(moment: Moment) {
    const { run, index } = moment;
    second = moment.second;
    state = run.at(second);
    const line =
      state.last >= 0
        ? `${last} · ${jobName(state.last, run.jobs.length)}`
        : (stages[phases.indexOf(state.phase)]?.replace(
            '{count}',
            String(state.active),
          ) ?? '');
    const result = `${signal} · ${formatTime(run.finish)} · ${states[state.gate]}`;
    if (result !== final.textContent) final.textContent = result;
    if (line !== stage.textContent) stage.textContent = line;
    timer.textContent = formatTime(second);
    rail.classList.toggle('finish', state.gate === 2);
    range.setAttribute(
      'aria-valuetext',
      `${index + 1}/${buttons.length} · #${run.pr} · ${formatTime(second)} / ${formatTime(run.finish)} · ${line} · ${links} ${states[state.link]}`,
    );
  }
  return (moment: Moment, pace: number, position: number) => {
    if (chapter !== moment.index) {
      if (
        chapter >= 0 &&
        required(section, '.play', HTMLElement).dataset.state === 'pause'
      )
        motion.animate(
          required(section, '.scene'),
          [{ opacity: 0.58 }, { opacity: 1 }],
          290,
        );
      change(moment);
    }
    const frame = Math.floor(((moment.elapsed + 1e-7) * 12) / pace);
    // The scrubber keeps moving during a hold, when the chapter clock is clamped.
    const worldTick = Math.floor((moment.world + 1e-7) * 12);
    if (pace === 1 && tick === worldTick && second === moment.second) return;
    tick = pace === 1 ? worldTick : -1;
    place(moment.run.train(moment.elapsed));
    track(range, Math.floor(moment.world + 1e-7), position);
    if (second !== moment.second) status(moment);
    lights.update(moment.run, state, frame);
  };
}

function observePlayback(
  section: HTMLElement,
  rail: HTMLElement,
  motion: Motion,
  signal: AbortSignal,
) {
  const play = required(section, '.play', HTMLElement);
  const observer = new IntersectionObserver((items) => {
    if (
      !items.at(-1)?.isIntersecting &&
      !section.hidden &&
      play.dataset.state === 'pause'
    )
      motion.stop();
  });
  // Play can be visible after the scene has already scrolled offscreen.
  section.addEventListener(
    'click',
    () => {
      if (play.dataset.state === 'pause') {
        observer.disconnect();
        observer.observe(rail);
      }
    },
    { signal },
  );
  signal.addEventListener(
    'abort',
    () => {
      observer.disconnect();
    },
    { once: true },
  );
}

export function railway(section: HTMLElement, motion: Motion, signal: AbortSignal) {
  const rail = required(section, '.rail', HTMLElement);
  const range = required(section, 'input', HTMLInputElement);
  const speed = required(section, '.speed', HTMLButtonElement);
  const render = display(section, rail, range, motion);
  let clock = journey(initialPace);
  const nextPace = () =>
    clock.pace === initialPace ? 60 : clock.pace === 60 ? 1 : initialPace;
  function configure() {
    range.max = String(clock.limit);
    speed.textContent = `${clock.pace}×`;
    speed.title =
      speed.ariaLabel = `${speed.dataset.pace} · ${clock.pace}× → ${nextPace()}×`;
  }
  configure();
  const controls = player(section, motion, signal, {
    start: 0,
    paint(position) {
      render(clock.locate(position), clock.pace, position);
    },
    duration: () => (1000 * clock.limit) / clock.pace,
    step: (position) => clock.step(position),
  });
  section.querySelectorAll('.times button').forEach((button, index) => {
    button.addEventListener(
      'click',
      () => {
        controls.seek(clock.position(index), true);
      },
      {
        signal,
      },
    );
  });
  speed.addEventListener(
    'click',
    () => {
      controls.retime((position) => {
        const { index, elapsed, hold } = clock.locate(position);
        clock = journey(nextPace());
        configure();
        return clock.position(index, elapsed, hold);
      });
    },
    { signal },
  );
  observePlayback(section, rail, motion, signal);
  return {
    activate() {
      requestPaintings(rail, signal);
      controls.activate();
    },
  };
}
