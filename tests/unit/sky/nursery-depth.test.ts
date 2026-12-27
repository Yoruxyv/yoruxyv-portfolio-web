// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { afterEach, expect, it, vi } from 'vitest';
import { prepareDepth } from '@/sky/nursery/nursery-depth';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function visit() {
  vi.useFakeTimers();
  const owner = new AbortController();
  const image = {
    onerror: null as (() => void) | null,
    onload: null as (() => void) | null,
    remove: vi.fn(),
    removeAttribute: vi.fn(),
    setAttribute: vi.fn(),
  };
  class Vector {
    before = vi.fn();
    querySelector = vi.fn();
    setAttribute = vi.fn();
    removeAttribute = vi.fn();
    cloneNode() {
      return new Vector();
    }
  }
  const art = new Vector();
  const classes = new Set(['boarding']);
  const scene = { querySelector: () => art };
  const dialog = {
    open: true,
    dataset: { windowFlight: 'journey' },
    classList: { contains: (name: string) => classes.has(name) },
  };
  const create = vi.fn(() => 'blob:depth');
  const revoke = vi.fn();
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', {
    hidden: false,
    createElement: (tag: string) =>
      tag === 'img' ? image : tag === 'dialog' ? dialog : scene,
  });
  vi.stubGlobal('navigator', { maxTouchPoints: 2 });
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => 'block' }));
  vi.stubGlobal('SVGSVGElement', Vector);
  vi.stubGlobal(
    'XMLSerializer',
    class {
      serializeToString() {
        return '<svg/>';
      }
    },
  );
  vi.stubGlobal('URL', { createObjectURL: create, revokeObjectURL: revoke });
  const start = () =>
    prepareDepth({
      dialog: document.createElement('dialog'),
      scene: document.createElement('div'),
      signal: owner.signal,
    });
  return { art, image, owner, classes, create, revoke, start };
}

it('commits one image and releases the URL and retained source exactly once', () => {
  const { start, art, image, owner, revoke } = visit();
  const restore = start();
  expect(art.setAttribute).toHaveBeenCalledWith('data-pending', '');
  image.onload?.();
  expect(art.before).toHaveBeenCalledWith(image);
  expect(vi.getTimerCount()).toBe(0);
  restore?.();
  owner.abort();
  expect(image.removeAttribute).toHaveBeenCalledWith('src');
  expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:depth');
});

for (const reason of ['abort', 'landing', 'timeout', 'decode', 'resize']) {
  it('cannot install late depth after ' + reason, () => {
    const { art, image, owner, classes, revoke, start } = visit();
    const restore = start();
    const late = image.onload;
    expect(late).toBeTypeOf('function');
    if (reason === 'abort') owner.abort();
    if (reason === 'landing') classes.add('landing');
    if (reason === 'timeout') vi.advanceTimersByTime(800);
    if (reason === 'decode') image.onerror?.();
    if (reason === 'resize') restore?.();
    late?.();
    expect(art.before).not.toHaveBeenCalled();
    expect(art.removeAttribute).toHaveBeenCalledWith('data-pending');
    expect(image.onload).toBeNull();
    expect(image.onerror).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:depth');
  });
}

it('does not start after cancellation or on unexpected artwork', () => {
  const { start, owner, art, create } = visit();
  art.querySelector.mockReturnValueOnce({});
  expect(start()).toBeUndefined();
  owner.abort();
  expect(start()).toBeUndefined();
  expect(create).not.toHaveBeenCalled();
});

it('retains the inline art when source creation or assignment throws', () => {
  const { start, create, image, revoke, art } = visit();
  const fail = () => {
    throw new Error('unavailable');
  };
  create.mockImplementationOnce(fail);
  expect(start()).toBeUndefined();
  expect(revoke).not.toHaveBeenCalled();
  Object.defineProperty(image, 'src', { set: fail });
  expect(start()).toBeUndefined();
  expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:depth');
  expect(art.removeAttribute).toHaveBeenCalledWith('data-pending');
  expect(vi.getTimerCount()).toBe(0);
});
