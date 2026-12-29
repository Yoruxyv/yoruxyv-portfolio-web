// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { required } from './motion';
import type { Motion } from './motion';

interface Panel {
  section: HTMLElement;
  activate(): void;
}

function languageMenu(signal: AbortSignal) {
  const menu = required(document, '.lang', HTMLDetailsElement);
  const summary = required(menu, 'summary', HTMLElement);
  const links = Array.from(menu.querySelectorAll<HTMLAnchorElement>('nav a'));
  menu.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        menu.open = false;
        summary.focus();
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      menu.open = true;
      const current = links.findIndex((link) => link === document.activeElement);
      const forward = event.key === 'ArrowDown';
      const start = current < 0 ? (forward ? -1 : 0) : current;
      links.at((start + (forward ? 1 : -1)) % links.length)?.focus();
    },
    { signal },
  );
  for (const event of ['focusin', 'pointerdown']) {
    document.addEventListener(
      event,
      (e) => {
        if (menu.open && e.target instanceof Node && !menu.contains(e.target))
          menu.open = false;
      },
      { signal },
    );
  }
  return links;
}

function transition(motion: Motion, panel: Panel, from: number, to: number) {
  const coords = [
    [16.6667, 26],
    [50, 16],
    [83.3333, 15],
  ] as const;
  const start = coords[from],
    end = coords[to];
  if (!start || !end) return;
  const [x, y] = start,
    [endX, endY] = end;
  const dir = to >= from ? 1 : -1;
  motion.animate(
    required(document, '.traveller'),
    [
      { left: String(x) + '%', top: String(y) + 'px', opacity: 0 },
      {
        left: String((x + endX) / 2) + '%',
        top: String((y + endY) / 2 - 3) + 'px',
        opacity: 1,
        offset: 0.38,
      },
      { left: String(endX) + '%', top: String(endY) + 'px', opacity: 0 },
    ],
    560,
  );
  motion.animate(
    required(document, '#tab-' + panel.section.id + ' i'),
    [
      { transform: 'scale(.65) rotate(-35deg)' },
      { transform: 'scale(1.13) rotate(10deg)' },
      { transform: 'none' },
    ],
    540,
  );
  motion.animate(
    required(panel.section, '.art'),
    [
      { opacity: 0, transform: `translateX(${18 * dir}px) scale(.985)` },
      { opacity: 1, transform: 'none' },
    ],
    480,
  );
  for (const [index, selector] of ['.title', '.copy'].entries()) {
    motion.animate(
      required(panel.section, selector),
      [
        { opacity: 0.02, transform: `translateY(${dir * 12}px)` },
        { opacity: 1, transform: 'none' },
      ],
      410,
      index * 55,
    );
  }
}

function plainClick(event: MouseEvent) {
  return !(event.ctrlKey || event.metaKey || event.altKey || event.shiftKey);
}

export function navigation(panels: Panel[], motion: Motion, signal: AbortSignal) {
  const languages = languageMenu(signal);
  const skip = required(document, '.skip', HTMLAnchorElement);
  const mobile = matchMedia('(max-width:800px)');
  const chapters = panels.map((panel) => ({
    ...panel,
    tab: required(document, '#tab-' + panel.section.id, HTMLAnchorElement),
    turns: required(document, '#turn-' + panel.section.id, HTMLElement),
  }));
  const chapterIndex = (hash: string) =>
    chapters.findIndex(({ section }) => section.id === hash.slice(1));
  let active = -1;

  function select(index: number, origin?: 'footer' | 'tab') {
    const chapter = chapters[index];
    if (!chapter || index === active) return;
    motion.suspend();
    const old = active;
    active = index;
    chapters.forEach(({ section, turns, tab }, i) => {
      section.hidden = i !== index;
      turns.hidden = section.hidden;
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = section.hidden ? -1 : 0;
    });
    const fragment = '#' + chapter.section.id;
    if (origin) history.replaceState(history.state, '', fragment);
    // Native fragment navigation focuses the selected panel. Without JS, skip to main.
    skip.hash = fragment;
    for (const language of languages) language.hash = fragment;
    if (origin === 'footer') chapter.tab.focus({ preventScroll: true });
    if (origin === 'footer' || (origin === 'tab' && mobile.matches))
      window.scrollTo({ top: 0, behavior: 'instant' });
    if (old >= 0 && !motion.reduced.matches) transition(motion, chapter, old, index);
    chapter.activate();
  }

  function follow(link: HTMLAnchorElement, index: number, origin: 'tab' | 'footer') {
    link.addEventListener(
      'click',
      (event) => {
        if (!plainClick(event)) return;
        event.preventDefault();
        select(index, origin);
      },
      { signal },
    );
  }

  required(document, '.skyway').setAttribute('role', 'tablist');
  chapters.forEach(({ section, tab, turns }, i) => {
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', section.id);
    section.setAttribute('role', 'tabpanel');
    section.tabIndex = 0;
    section.setAttribute('aria-labelledby', tab.id);
    follow(tab, i, 'tab');
    for (const link of turns.querySelectorAll('a'))
      follow(link, chapterIndex(link.hash), 'footer');
    tab.addEventListener(
      'keydown',
      (event) => {
        const choices: Partial<Record<string, number>> = {
          ArrowRight: (i + 1) % chapters.length,
          ArrowLeft: (i + chapters.length - 1) % chapters.length,
          Home: 0,
          End: chapters.length - 1,
          ' ': i,
        };
        const target = choices[event.key];
        if (target === undefined) return;
        event.preventDefault();
        chapters[target]?.tab.focus({ preventScroll: true });
        select(target, 'tab');
      },
      { signal },
    );
  });

  window.addEventListener(
    'hashchange',
    () => {
      select(location.hash ? chapterIndex(location.hash) : 0);
    },
    {
      signal,
    },
  );
  document.documentElement.classList.add('enabled');
  const initial = chapterIndex(location.hash);
  select(Math.max(0, initial));
  if (initial >= 0)
    window.addEventListener(
      'load',
      () => {
        // Native fragment focus should keep the heading visible on short screens.
        requestAnimationFrame(() => {
          if (signal.aborted || active !== initial) return;
          window.scrollTo(0, 0);
        });
      },
      { once: true, signal },
    );
}
