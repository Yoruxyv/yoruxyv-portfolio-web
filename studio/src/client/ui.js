// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
export const $ = (selector) => document.querySelector(selector);
export const e = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
const paths = {
  plus: 'M5 12h14M12 5v14',
  menu: 'M4 7h16M4 12h16M4 17h16',
  external: 'M14 4h6v6M20 4l-9 9M11 5H4v15h15v-7',
  full: 'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
  tablet: 'M4 3h16v18H4zM11 18h2',
  select: 'M4 3l16 9-7 1 4 6-3 2-4-6-4 6z',
  media: 'M3 4h18v16H3zM3 17l5-5 4 4 5-6 4 5M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0',
  upload: 'M4 15v5h16v-5M12 15V3m-5 5 5-5 5 5',
  crop: 'M6 2v16h16M2 6h16v16',
  contrib:
    'M6 8v8M9 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0M9 19a3 3 0 1 1-6 0 3 3 0 0 1 6 0M21 19a3 3 0 1 1-6 0 3 3 0 0 1 6 0M18 16v-6q0-5-5-5h-1m3-3-3 3 3 3',
  search: 'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  book: 'M5 3h15v18H5q-2 0-2-2V5q0-2 2-2M7 3v18M10 8h6',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
  projects: 'M3 5h7l2 3h9v12H3z M3 10h18',
  profile: 'M16 8a4 4 0 1 1-8 0a4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0',
  cv: 'M5 2h9l5 5v15H5z M14 2v6h5M9 12h6m-6 4h6',
  sources: 'M3 6l9-4 9 4-9 4zM3 11l9 4 9-4M3 16l9 5 9-5',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  back: 'M20 12H4m6-6-6 6 6 6',
  down: 'M12 4v16m-6-6 6 6 6-6',
  up: 'M12 20V4m-6 6 6-6 6 6',
  undo: 'M8 4 3 9l5 5M4 9h10c8 0 8 11 0 11h-4',
  redo: 'M16 4l5 5-5 5m4-5H10c-8 0-8 11 0 11h4',
  check: 'M4 12l5 5L20 6',
  close: 'M5 5l14 14M5 19 19 5',
  star: 'm12 2 3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5 1.2-7-5-5 7-1Z',
  desktop: 'M2 4h20v13H2zM12 17v4M7 21h10',
  mobile: 'M6 2h12v20H6zM11 19h2',
  diff: 'M5 2h14v20H5zM9 9h6m-3-3v6m-3 4h6',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  eye: 'M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  edit: 'M3 21l5-1L21 7l-4-4L4 16zM13 7l4 4',
  key: 'M2 5h20v14H2zM6 9h.1m4 0h.1m4 0h.1m4 0h.1M7 15h10',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  grip: 'M9 5h.1m5.9 0h.1M9 12h.1m5.9 0h.1M9 19h.1m5.9 0h.1',
  spark: 'M12 1Q13 11 22 12Q13 13 12 23Q11 13 2 12Q11 11 12 1Z',
  branch:
    'M6 3v12q12 0 12-7M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0M21 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  order: 'M4 6h11M4 12h8M4 18h5M18 10v10l-3-3m3 3 3-3',
  alert: 'M12 3 2 21h20ZM12 10v4m0 3v.2',
};
export function icon(key) {
  return `<svg class="ico ${key}" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
}
export function btn(action, label, shape = '', cls = '', attrs = '') {
  return `<button type="button" class="${cls}" data-do="${e(action)}" ${attrs}>${shape ? icon(shape) : ''}${label}</button>`;
}
export const ib = (a, l, i, cls = '', disabled = false) =>
  btn(
    a,
    '',
    i,
    'ib ' + cls,
    `title="${l}" aria-label="${l}" ${disabled ? 'disabled' : ''}`,
  );
export const pressed = (b) => `aria-pressed="${b}"`;
export const join = (xs, fn) => xs.map(fn).join('');
