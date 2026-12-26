// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { afterEach, expect, it, vi } from 'vitest';
import { desktop, prepareVisitor, visitorPass } from '@/sky/experience/preparation';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function setup(options = { memory: 8, cores: 8, density: 1.25 }) {
  vi.useFakeTimers();
  const page = new AbortController();
  const painting: { afterPaint?: (now: number) => void } = {};
  const reserve = vi.fn<typeof requestIdleCallback>().mockReturnValue(7);
  const cancel = vi.fn<typeof cancelIdleCallback>();
  const append = vi.fn();
  const remove = vi.fn();
  const reveal = vi.fn();
  const connection = Object.assign(new EventTarget(), { effectiveType: '4g' });
  const source = {
    remove,
    querySelectorAll: (selector: string) =>
      selector === '[data-v="1"]' ? [{ removeAttribute: reveal }] : [],
  };
  let train = false;
  vi.stubGlobal('navigator', {
    connection,
    deviceMemory: options.memory,
    hardwareConcurrency: options.cores,
  });
  vi.stubGlobal('window', Object.assign(new EventTarget(), { setTimeout }));
  vi.stubGlobal(
    'document',
    Object.assign(new EventTarget(), {
      hasFocus: () => true,
      body: { append },
      querySelector: (selector: string) =>
        selector === '#vsample'
          ? { content: { firstElementChild: source } }
          : train && selector.includes('train-dialog'),
    }),
  );
  vi.stubGlobal('matchMedia', (query: string) =>
    Object.assign(new EventTarget(), { matches: !query.includes('reduced-data') }),
  );
  vi.stubGlobal('devicePixelRatio', options.density);
  vi.stubGlobal('requestIdleCallback', reserve);
  vi.stubGlobal('cancelIdleCallback', cancel);
  vi.stubGlobal('scrollY', 0);
  vi.stubGlobal('innerHeight', 720);
  prepareVisitor(painting, page.signal);
  window.dispatchEvent(new Event('load'));
  function draw(ms: number) {
    vi.advanceTimersByTime(ms);
    painting.afterPaint?.(performance.now());
  }
  function deliver(ms = 5, didTimeout = false) {
    const callback = reserve.mock.calls.at(-1)?.[0];
    if (!callback) throw new Error('Missing idle callback');
    callback({ didTimeout, timeRemaining: () => ms });
  }
  return {
    page,
    painting,
    connection,
    append,
    remove,
    reveal,
    reserve,
    cancel,
    draw,
    deliver,
    approachTrain() {
      train = true;
    },
  };
}

it('takes at most one idle slot after a draw and releases the final sample', () => {
  const s = setup();
  s.draw(259);
  expect(s.reserve).not.toHaveBeenCalled();
  s.draw(1);
  s.draw(10);
  expect(s.reserve).toHaveBeenCalledOnce();
  s.deliver(2);
  expect(s.append).not.toHaveBeenCalled();
  s.draw(40);
  window.dispatchEvent(new Event('pointermove'));
  s.deliver();
  s.draw(409);
  expect(s.reserve).toHaveBeenCalledTimes(2);
  s.draw(1);
  s.deliver();
  expect(s.append).toHaveBeenCalledOnce();
  expect(s.reveal).toHaveBeenCalledWith('data-v');
  expect(visitorPass.complete).toBe(false);
  s.draw(77);
  expect(s.reserve).toHaveBeenCalledTimes(3);
  s.draw(1);
  s.deliver();
  expect(s.remove).toHaveBeenCalledTimes(2);
  expect(visitorPass.complete).toBe(true);
  expect(s.painting.afterPaint).toBeUndefined();
  expect(vi.getTimerCount()).toBe(0);
});

it('releases the room before reserving a stamp draw and cancels it on pagehide', () => {
  const s = setup();
  vi.stubGlobal('scrollY', 396); // 55% of the 720 px viewport
  s.draw(260);
  s.deliver();
  s.draw(78);
  s.deliver();
  expect(visitorPass.complete).toBe(true);
  expect(s.remove).toHaveBeenCalledTimes(2);
  s.draw(93);
  expect(s.reserve).toHaveBeenCalledTimes(2);
  s.draw(1);
  expect(s.reserve).toHaveBeenCalledTimes(3);
  window.dispatchEvent(new Event('pagehide'));
  expect(s.cancel).toHaveBeenCalledWith(7);
  s.deliver();
  expect(s.append).toHaveBeenCalledOnce();
  expect(s.painting.afterPaint).toBeUndefined();
  expect(vi.getTimerCount()).toBe(0);
});

function move(pointerType: string, buttons: number) {
  window.dispatchEvent(
    Object.assign(new Event('pointermove'), { pointerType, buttons }),
  );
}

it('permits idle progress during mouse travel without bypassing either draw deadline', () => {
  const s = setup();
  for (let i = 0; i < 16; i++) {
    move('mouse', 0);
    s.draw(16);
  }
  expect(s.reserve).not.toHaveBeenCalled();
  s.draw(4);
  move('mouse', 0);
  s.deliver(2);
  expect(s.append).not.toHaveBeenCalled();
  s.draw(16);
  move('mouse', 0);
  s.deliver();
  expect(s.reveal).toHaveBeenCalledOnce();
  move('mouse', 0);
  s.draw(77);
  expect(s.reserve).toHaveBeenCalledTimes(2);
  s.draw(1);
  s.deliver();
  expect(s.painting.afterPaint).toBeUndefined();
  expect(vi.getTimerCount()).toBe(0);
});

it.each([
  ['mouse', 1],
  ['mouse', 2],
  ['pen', 0],
  ['touch', 0],
  ['', 0],
] as const)(
  'defers a pending draw for %s movement with buttons %i',
  (type, buttons) => {
    const s = setup();
    s.draw(300);
    move(type, buttons);
    s.deliver();
    expect(s.append).not.toHaveBeenCalled();
    s.draw(409);
    move('mouse', 0);
    expect(s.reserve).toHaveBeenCalledOnce();
    s.draw(1);
    s.deliver();
    expect(s.reveal).toHaveBeenCalledOnce();
    s.page.abort();
  },
);

it.each(['input', 'timeout', 'page', 'network', 'train'])(
  'cannot resume a queued draw after %s',
  (reason) => {
    const s = setup();
    s.draw(300);
    s.deliver();
    s.draw(100);
    if (reason === 'input') window.dispatchEvent(new Event('pointerdown'));
    if (reason === 'page') s.page.abort();
    if (reason === 'timeout') vi.advanceTimersByTime(3900);
    if (reason === 'network') s.connection.dispatchEvent(new Event('change'));
    if (reason === 'train') s.approachTrain();
    else expect(s.cancel).toHaveBeenCalledWith(7);
    s.deliver();
    s.draw(5000);
    expect(s.reserve).toHaveBeenCalledTimes(2);
    expect(s.remove).toHaveBeenCalledTimes(2);
    expect(s.append).toHaveBeenCalledOnce();
    expect(s.painting.afterPaint).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  },
);

it.each([
  [4, 8, 1],
  [8, 4, 1.25],
  [8, 8, 2],
])(
  'releases inert markup without scheduling on %i GiB, %i cores and %f DPR',
  (memory, cores, density) => {
    const s = setup({ memory, cores, density });
    s.draw(300);
    expect(s.remove).toHaveBeenCalledOnce();
    expect(s.reserve).not.toHaveBeenCalled();
    expect(s.painting.afterPaint).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  },
);

it('keeps the Train capability and expiry independent of Visitor', () => {
  const { page, connection } = setup({ memory: 8, cores: 4, density: 1 });
  connection.effectiveType = '';
  const gate = desktop(page.signal, 'train');
  expect(gate?.available()).toBe(true);
  const attempt = gate?.claim();
  vi.advanceTimersByTime(6399);
  expect(attempt?.signal.aborted).toBe(false);
  vi.advanceTimersByTime(1);
  expect(attempt?.signal.aborted).toBe(true);
});

// First Light guard regressions. Capture is emulated by assigning
// the target shape to the listening EventTarget in the existing DOM fixture.
it('keeps eligible idle work only for the connected entrance and still expires', () => {
  const s = setup();
  const target = Object.assign(window, {
    id: 'first-light',
    isConnected: true,
  });
  s.draw(260);
  move('mouse', 1);
  move('touch', 0);
  for (const event of ['pointerdown', 'click', 'wheel', 'focusin', 'keydown'])
    window.dispatchEvent(new Event(event));
  s.deliver();
  expect(s.append).toHaveBeenCalledOnce();
  s.draw(78);
  expect(s.reserve).toHaveBeenCalledTimes(2);
  target.isConnected = false;
  window.dispatchEvent(new Event('wheel'));
  expect(s.cancel).toHaveBeenCalledWith(7);
  s.deliver();
  expect(s.reveal).toHaveBeenCalledOnce();
  expect(s.painting.afterPaint).toBeUndefined();
  expect(vi.getTimerCount()).toBe(0);
});

it.each([
  'Escape',
  'blur',
  'webglcontextlost',
  'resize',
  'pagehide',
  'scroll',
  'expiry',
])('keeps %s cancellation during a locked entrance', (type) => {
  const s = setup();
  Object.assign(window, { id: 'first-light', isConnected: true });
  s.draw(260);
  if (type === 'expiry') s.draw(4040);
  else if (type === 'Escape')
    window.dispatchEvent(Object.assign(new Event('keydown'), { key: type }));
  else window.dispatchEvent(new Event(type));
  expect(s.cancel).toHaveBeenCalledWith(7);
  s.deliver();
  expect(s.append).not.toHaveBeenCalled();
  expect(s.painting.afterPaint).toBeUndefined();
  expect(vi.getTimerCount()).toBe(0);
});

it.each(['pointerdown', 'click', 'wheel', 'focusin', 'keydown'])(
  'retains outside %s cancellation while work is pending',
  (type) => {
    const s = setup();
    Object.assign(window, { id: 'main', isConnected: true });
    s.draw(260);
    window.dispatchEvent(new Event(type));
    expect(s.cancel).toHaveBeenCalledWith(7);
    s.deliver();
    expect(s.append).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  },
);

it('does not change Train cancellation during the entrance', () => {
  const s = setup();
  const train = desktop(s.page.signal, 'train')?.claim();
  Object.assign(window, { id: 'first-light', isConnected: true });
  window.dispatchEvent(new Event('keydown'));
  expect(train?.signal.aborted).toBe(true);
  expect(s.painting.afterPaint).toBeDefined();
  s.page.abort();
  expect(vi.getTimerCount()).toBe(0);
});

it('rejects expired and invalid idle grants and can use the next idle draw', () => {
  const s = setup();
  s.draw(300);
  s.deliver(10, true);
  s.draw(40);
  s.deliver(Number.NaN);
  expect(s.append).not.toHaveBeenCalled();
  s.draw(40);
  s.deliver();
  expect(s.reveal).toHaveBeenCalledOnce();
  s.page.abort();
  expect(vi.getTimerCount()).toBe(0);
});

it('does not resume after a synthetic scroll or a late callback', () => {
  const s = setup();
  s.draw(380);
  window.dispatchEvent(new Event('scroll'));
  s.deliver();
  expect(s.reveal).not.toHaveBeenCalled();
  expect(s.painting.afterPaint).toBeUndefined();
  expect(s.cancel).toHaveBeenCalledWith(7);
  expect(vi.getTimerCount()).toBe(0);
});
