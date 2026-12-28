// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Phase 9D study, 28 December 2026.
import type { captions } from '@/sky/build/captions';
import { progress } from '@/sky/core/memories';
import { cue } from '@/sky/audio/cues';
import type { ring } from '@/sky/audio/chimes';
import sheet from './gathering.css?url&no-inline';
import { etchings } from './etchings';

declare const __ATLAS_CAPTIONS__: typeof captions;
const words = __ATLAS_CAPTIONS__[document.documentElement.lang];
let active: ReturnType<typeof sequence> | undefined;

// This is a transient presentation queue. A page that was read or reset
// before its turn is discarded. No polling, replay on load or storage writes.
const ending = -1;
const complete = (record: string) => /^[12]{14}/.test(record);
export function reveal(
  page: number,
  unlocked: string,
  signal: AbortSignal,
  read = progress,
) {
  if (!words?.leaves[page] || signal.aborted) return;
  const current = read();
  const final = complete(unlocked) && complete(current);
  if (current[page] !== '1' && !final) return;
  active ??= sequence(signal, read, words);
  if (current[page] === '1') active(page);
  if (final) active(ending);
}

function sequence(
  lifetime: AbortSignal,
  read: () => string,
  copy: (typeof captions)[string],
) {
  const owner = new AbortController();
  const { signal } = owner;
  const queue: number[] = [];
  let timer = 0;
  let remaining = 0;
  let since = 0;
  let previous: HTMLElement | null = null;
  let away = false;
  let leaving = false;
  const valid = (page: number) =>
    page === ending ? complete(read()) : read()[page] === '1';
  let sound: AbortController | undefined;
  let play: typeof ring | undefined;
  let hovering = false;
  let contains: ((x: number, y: number) => boolean) | undefined;
  let settled = false;
  let ready = false;
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = sheet;
  const deadline = window.setTimeout(stop, 8000);
  style.onerror = stop;
  style.onload = () => {
    clearTimeout(deadline);
    ready = true;
    if (settled) show();
  };
  const status = document.createElement('div');
  status.className = 'sr-only';
  status.style.top = '0';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-atomic', 'true');
  const card = document.createElement('div');
  card.hidden = true;
  card.className = 'sky-leaf';
  card.setAttribute('data-no-sky', '');
  // Static line work only. Captions are always assigned as plain text.
  card.innerHTML = `<div aria-hidden="true">
    <span><svg viewBox="0 0 64 64" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"><circle cx="32" cy="32" r="30" stroke-dasharray=".1 3" stroke-width="1"/><path/></svg></span>
    <section><small></small><strong></strong><footer><svg viewBox="0 0 24 18" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M12 5Q8 1 2 2v12q6-1 10 2 4-3 10-2V2q-6-1-10 3v11"/></svg></footer></section>
    </div><button type="button">×</button>`;
  function part<T extends Element>(node: T | null) {
    if (!node) throw Error('Incomplete illustration');
    return node;
  }
  const close = part(card.querySelector('button'));
  const title = part(card.querySelector('strong'));
  const icon = part(card.querySelector('path'));
  close.ariaLabel = copy.close;
  const caption = part(card.querySelector('small'));
  const detail = document.createTextNode('');
  part(card.querySelector('footer')).append(detail);
  const last = document.createElement('i');
  const watch = new MutationObserver(sync);
  const overlays = 'dialog,#language-selector';
  const blocked = () =>
    away ||
    document.hidden ||
    !!document.querySelector('dialog[open],#language-selector[open],.first-light-lock');
  function stop() {
    clearTimeout(deadline);
    style.onload = style.onerror = null;
    sound?.abort();
    clearTimeout(timer);
    watch.disconnect();
    owner.abort();
    card.remove();
    status.remove();
    style.remove();
    active = undefined;
  }
  function retire() {
    if (document.activeElement === close && previous?.isConnected)
      previous.focus({ preventScroll: true });
    previous = null;
    clearTimeout(timer);
    card.hidden = true;
    card.classList.remove('fading');
    status.textContent = '';
    sound?.abort();
    hovering = settled = false;
    queue.shift();
    remaining = since = 0;
    leaving = false;
    sync();
  }
  function fade() {
    leaving = true;
    card.classList.add('fading');
    timer = window.setTimeout(retire, 350);
  }
  function dismiss() {
    if (!card.hidden) retire();
  }
  function pause() {
    if (leaving) return;
    if (since) remaining = Math.max(1, remaining - (performance.now() - since));
    since = 0;
    clearTimeout(timer);
  }
  function resume() {
    if (
      signal.aborted ||
      card.hidden ||
      leaving ||
      hovering ||
      close.matches(':focus') ||
      since
    )
      return;
    since = performance.now();
    timer = window.setTimeout(fade, remaining);
  }
  // Reserve the header, active element and painted targets. Measure only at
  // presentation or when the viewport or focus settles, never on a paint loop.
  function place() {
    if (card.hidden || blocked()) return;
    const left = card.offsetLeft;
    const right = left + card.offsetWidth;
    const height = card.offsetHeight;
    const ceiling =
      Math.ceil(
        document.getElementById('site-header')?.getBoundingClientRect().bottom ?? 0,
      ) + 10;
    const floor = innerHeight - height - 10;
    let y = ceiling;
    const obstacles = document.querySelectorAll(
      '.sky-discovery,.sky-whisper,.hero-actions,.painting-tools,.painting-credit,:focus',
    );
    const boxes = Array.from(obstacles)
      .filter((el) => !card.contains(el) && el !== document.body)
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 2 && r.right > left && r.left < right)
      .sort((a, b) => a.top - b.top);
    for (const rect of boxes) {
      if (rect.top >= y + height + 6) break;
      y = Math.max(y, Math.ceil(rect.bottom) + 7);
    }
    const top = Math.max(0, Math.min(floor, y <= floor ? y : ceiling));
    card.style.setProperty('--lane', `${top}px`);
    contains = (x, y) => x >= left && x <= right && y >= top && y <= top + height;
  }
  function strike(final: boolean) {
    const device = cue?.instrument;
    if (device && play) {
      sound = new AbortController();
      try {
        play(device, final, sound.signal);
      } catch {
        sound.abort();
      }
    }
  }
  function show() {
    settled = true;
    if (!ready || signal.aborted) return;
    const page = queue[0];
    if (page === undefined || blocked() || !valid(page)) {
      sync();
      return;
    }
    const final = page === ending;
    const leaf = copy.leaves[page];
    if (!remaining) {
      const [first, end, description] = copy.ending;
      card.classList.toggle('complete', final);
      caption.textContent = final ? copy.book + '  ·  14 / 14' : copy.found;
      detail.data = final ? description : copy.book;
      icon.setAttribute(
        'd',
        leaf
          ? (etchings[leaf[0]] ?? etchings.Star)
          : 'M32 9Q33 21 42 22Q33 23 32 35Q31 23 22 22Q31 21 32 9ZM16 16L20 19M48 16L44 19M18 29L21 27M46 29L43 27M32 41Q25 34 15 34L15 46Q24 45 32 51Q40 45 49 46V34Q39 34 32 41V51M12 37V49Q22 48 29 53H35Q42 48 52 49V37M20 39L27 42M44 39L37 42',
      );
      last.textContent = leaf?.[2] ?? end;
      title.replaceChildren(
        leaf?.[1] ?? first,
        document.documentElement.lang === 'zh-Hans' ? '' : ' ',
        last,
      );
      status.textContent = [caption.textContent, title.textContent, detail.data].join(
        '. ',
      );
      remaining = final ? 5000 : 3200;
      strike(final);
    }
    card.hidden = false;
    place();
    resume();
  }
  function sync() {
    const page = queue[0];
    if (page === undefined) {
      stop();
    } else if (!valid(page) || (leaving && blocked())) {
      retire();
    } else if (blocked()) {
      pause();
      sound?.abort();
      hovering = settled = false;
      card.hidden = true;
    } else if (card.hidden) {
      // Never delay a notice or play a late sound on a slow connection.
      if (!remaining && !play && cue?.instrument) {
        import('@/sky/audio/chimes')
          .then((module) => {
            play = module.ring;
          })
          .catch(() => {});
      }
      settled = false;
      clearTimeout(timer);
      timer = window.setTimeout(show, 300);
    }
  }
  lifetime.addEventListener('abort', stop, { signal });
  window.addEventListener('storage', sync, { signal });
  window.addEventListener('resize', place, { signal });
  document.addEventListener('scrollend', place, { signal });
  document.addEventListener('focusin', place, { signal });
  document.addEventListener('visibilitychange', sync, { signal });
  window.addEventListener(
    'pagehide',
    () => {
      away = true;
      sync();
    },
    { signal },
  );
  window.addEventListener(
    'pageshow',
    () => {
      away = false;
      sync();
    },
    { signal },
  );
  for (const node of document.querySelectorAll(overlays))
    watch.observe(node, { attributeFilter: ['open'] });
  watch.observe(document.documentElement, { attributeFilter: ['class'] });
  close.onmousedown = (event) => {
    event.preventDefault();
  };
  close.onfocus = (event) => {
    if (event.relatedTarget instanceof HTMLElement) previous = event.relatedTarget;
    pause();
  };
  // The painting remains interactive beneath the lettering.
  function hover(value: boolean) {
    if (hovering === value) return;
    hovering = value;
    if (value) pause();
    else resume();
  }
  window.addEventListener(
    'pointermove',
    (event) => {
      if (!card.hidden && event.pointerType === 'mouse' && contains)
        hover(contains(event.clientX, event.clientY));
    },
    { signal, passive: true },
  );
  document.addEventListener(
    'pointerleave',
    () => {
      hover(false);
    },
    { signal },
  );
  window.addEventListener(
    'blur',
    () => {
      sound?.abort();
      hover(false);
    },
    { signal },
  );
  close.onblur = () => {
    queueMicrotask(resume);
  };
  close.onclick = dismiss;
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !blocked()) dismiss();
    },
    { signal },
  );
  document.head.append(style);
  document.body.append(status, card);
  return (page: number) => {
    if (!queue.includes(page) && queue.push(page) === 1) sync();
  };
}
