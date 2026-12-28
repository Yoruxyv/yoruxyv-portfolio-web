// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { afterEach, expect, it, vi } from 'vitest';
import { discovery, progress, remember, fallback, write } from '@/sky/core/memories';

const key = 'hans-valerie:atlas:v1';

function store(initial = '') {
  const data = new Map([[key, initial]]);
  const setItem = vi.fn((name: string, value: string) => {
    data.set(name, value);
  });
  vi.stubGlobal('localStorage', {
    getItem: (name: string) => data.get(name),
    setItem,
    removeItem: (name: string) => data.delete(name),
  });
  vi.stubGlobal('document', { getElementById: () => null });
  return { data, setItem };
}

afterEach(() => {
  delete discovery.show;
  vi.unstubAllGlobals();
});

it('ignores malformed state and keeps unread and read discoveries idempotent', () => {
  const { data, setItem } = store('111111111111119z');
  expect(progress()).toBe('0000000000000000');
  remember(0);
  remember(0);
  expect(setItem).toHaveBeenCalledExactlyOnceWith(key, '1000000000000000');
  write('2000000000000000');
  remember(0);
  expect(setItem).toHaveBeenCalledTimes(2);
  expect(data.get(key)).toBe('2000000000000000');
});

it('publishes only local absent-to-unread changes after writing the slot', () => {
  store('120000000000002a');
  const shown: string[] = [];
  discovery.show = (slot) => shown.push(`${slot}-${progress()[slot]}`);
  remember(0);
  remember(1);
  remember(2);
  remember(2);
  remember(13);
  write('122000000000012a');
  write();
  remember(2);
  expect(shown).toEqual(['2-1', '13-1', '2-1']);
});

it('publishes the immutable unlock behind the fourteenth slot only once per collection', () => {
  const { data } = store('022220222222223f');
  const show = vi.fn();
  discovery.show = show;
  remember(0);
  remember(5);
  remember(5);
  remember(3);
  expect(show.mock.calls).toEqual([
    [0, '122220222222223f'],
    [5, '122221222222223f'],
  ]);
  expect([...data]).toEqual([[key, '122221222222223f']]);
  write('222222222222223f');
  remember(5);
  expect(show).toHaveBeenCalledTimes(2);
  write();
  write('1111111111111000');
  remember(13);
  expect(show).toHaveBeenLastCalledWith(13, '1111111111111100');
});

it('merges the latest stored progress and resets only this version', () => {
  const { data } = store();
  data.set('unrelated', 'value');
  write('0000000000000020');
  data.set(key, '020000000000002a');
  remember(3);
  expect(progress()).toBe('020100000000002a');
  write();
  expect([...data]).toEqual([['unrelated', 'value']]);
});

it('keeps prior progress in memory when a write exceeds quota', () => {
  const { setItem } = store('020000000000002a');
  setItem.mockImplementation(() => {
    throw new Error('quota');
  });
  remember(3);
  expect(fallback).toBeDefined();
  expect(progress()).toBe('020100000000002a');
  remember(2);
  expect(progress()).toBe('021100000000002a');
  write();
  expect(progress()).toBe('0000000000000000');
});
