// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// First Light integration, 25 December 2026.
import { afterEach, expect, it, vi } from 'vitest';
import { admission } from '@/sky/entrance/admission';
import { reserve } from '@/sky/entrance/lease';
import { delivered } from '@/sky/entrance/start';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function schedule() {
  const owner = new AbortController();
  const jobs: IdleRequestCallback[] = [];
  const cancel = vi.fn();
  const pending = vi.fn(() => false);
  const step = vi.fn(() => 18);
  const available = vi.fn(() => true);
  let clock = 0;
  vi.stubGlobal('navigator', { scheduling: { isInputPending: pending } });
  vi.stubGlobal('performance', { now: () => clock });
  vi.stubGlobal('requestIdleCallback', (cb: IdleRequestCallback) => jobs.push(cb));
  vi.stubGlobal('cancelIdleCallback', cancel);
  const frame = admission(owner.signal, available, step);
  function draw(delta = 6.944, t = 0.2) {
    clock += delta;
    frame(t, clock);
  }
  function deliver(ms: number, timeout = false, delay = 0) {
    const job = jobs.at(-1);
    if (!job) throw Error('No scheduled callback');
    clock += delay;
    job({ didTimeout: timeout, timeRemaining: () => ms });
  }
  for (let i = 0; i < 5; i++) draw();
  return { owner, draw, deliver, step, pending, available, cancel, jobs };
}

it('permits a genuine short grant at high refresh and never overlaps work', () => {
  const s = schedule();
  expect(s.jobs).toHaveLength(1);
  s.draw();
  expect(s.jobs).toHaveLength(1);
  s.deliver(3);
  expect(s.step).toHaveBeenCalledOnce();
  s.draw();
  s.draw();
  expect(s.jobs).toHaveLength(1);
  s.draw();
  expect(s.jobs).toHaveLength(2);
  s.owner.abort();
  expect(s.cancel).toHaveBeenCalledWith(2);
  s.deliver(5);
  expect(s.step).toHaveBeenCalledOnce();
});

it.each(['pending', 'expired', 'narrow', 'late', 'hidden', 'gap', 'cutoff', 'invalid'])(
  'does no work when a grant is %s',
  (condition) => {
    const s = schedule();
    if (condition === 'pending') s.pending.mockReturnValue(true);
    if (condition === 'hidden') s.available.mockReturnValue(false);
    if (condition === 'gap') s.draw(34);
    if (condition === 'cutoff') s.draw(7, 0.92);
    const grant = condition === 'narrow' ? 1.7 : condition === 'invalid' ? NaN : 5;
    s.deliver(grant, condition === 'expired', condition === 'late' ? 17 : 0);
    expect(s.step).not.toHaveBeenCalled();
    if (condition === 'gap' || condition === 'cutoff')
      expect(s.cancel).toHaveBeenCalledOnce();
    s.owner.abort();
  },
);

function hold() {
  vi.useFakeTimers();
  class Node extends EventTarget {}
  vi.stubGlobal('HTMLDialogElement', Node);
  vi.stubGlobal('HTMLElement', Node);
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout }));
  vi.stubGlobal('scrollY', 0);
  vi.stubGlobal('innerHeight', 800);
  vi.stubGlobal('innerWidth', 1240);
  vi.stubGlobal('devicePixelRatio', 1.25);
  vi.stubGlobal('document', new EventTarget());
  vi.stubGlobal('navigator', { connection: new EventTarget() });
  vi.stubGlobal('matchMedia', () => new EventTarget());
  const film = new AbortController();
  const dialog = new HTMLDialogElement();
  const button = new HTMLElement();
  const owner = reserve(dialog, button, film.signal);
  return { film, owner, dialog, button };
}

it('does not renew a hold on nearby scrolling and expires on time', () => {
  const s = hold();
  s.film.abort('complete');
  vi.stubGlobal('scrollY', 180);
  window.dispatchEvent(new Event('wheel'));
  vi.advanceTimersByTime(34999);
  expect(s.owner.signal.aborted).toBe(false);
  vi.advanceTimersByTime(1);
  expect(s.owner.signal.reason).toBe('expired');
  expect(vi.getTimerCount()).toBe(0);
});

it.each([
  'pagehide',
  'blur',
  'resize',
  'pointerdown',
  'keydown',
  'scroll',
  'zoom',
  'loss',
  'abandon',
  'motion',
])('releases surfaces and cancels timers on %s', (name) => {
  const s = hold();
  s.film.abort(name === 'abandon' ? 'escape' : 'complete');
  if (name === 'scroll') vi.stubGlobal('scrollY', 441);
  if (name === 'zoom')
    window.dispatchEvent(Object.assign(new Event('wheel'), { ctrlKey: true }));
  else if (name === 'loss') document.dispatchEvent(new Event('webglcontextlost'));
  else if (name === 'motion') document.dispatchEvent(new Event('visibilitychange'));
  else window.dispatchEvent(new Event(name));
  expect(s.owner.signal.aborted).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

it('requires independent fast same-origin responses and ignores warm and unrelated downloads', () => {
  class Entry extends Event {
    entryType = 'resource';
    startTime = 10;
    duration = 50;
    encodedBodySize = 13000;
    transferSize = 13300;
    requestStart = 10;
    responseEnd = 40;
    constructor(public name: string) {
      super('resource');
    }
    toJSON() {
      return {};
    }
  }
  const origin = 'https://test.invalid';
  vi.stubGlobal('PerformanceResourceTiming', Entry);
  const page = Object.assign(new Entry(origin + '/id/'), { entryType: 'navigation' });
  const css = new Entry(origin + '/_astro/Portfolio.Abcd1234.css');
  const external = new Entry('https://other.invalid/_astro/Portfolio.Abcd1234.css');
  expect(delivered([page, css], origin)).toBe(true);
  expect(delivered([page, page, external], origin)).toBe(false);
  expect(
    delivered([page, new Entry(origin + '/_astro/train.abcdefgh.js')], origin),
  ).toBe(false);
  const script = new Entry(origin + '/_astro/stage.Abcd1234.js');
  for (const size of [0, 300, NaN, Infinity]) {
    // Even after a 304, encodedBodySize can still describe the entire body.
    css.transferSize = size;
    expect(delivered([page, css], origin)).toBe(false);
    expect(delivered([css, page, script], origin)).toBe(true);
    expect(delivered([css, page, new Entry(css.name)], origin)).toBe(true);
  }
  css.transferSize = 13300;
  css.requestStart = 0;
  expect(delivered([page, css], origin)).toBe(false);
  css.requestStart = 10;
  css.responseEnd = 110;
  expect(delivered([page, css], origin)).toBe(false);
  css.responseEnd = 131;
  expect(delivered([page, css], origin)).toBe(false);
});
