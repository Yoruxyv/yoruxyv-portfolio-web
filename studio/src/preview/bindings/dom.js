// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Update nodes rather than replacing live cards. The portfolio owns their
// listeners, focus, open <details> state, scroll position and animations.
export const q = (selector, root = document) => root.querySelector(selector);
export const all = (selector, root = document) => [...root.querySelectorAll(selector)];

export function text(node, value) {
  if (node && node.textContent !== value) node.textContent = value ?? '';
}

export function attr(node, key, value) {
  if (node && node.getAttribute(key) !== String(value)) node.setAttribute(key, value);
}

export function pick(node, group, id, key) {
  attr(node, 'data-selectable', [group, id, key].join(':'));
  return node;
}

export function link(node, value) {
  if (!node) return;
  const url = URL.parse(value);
  const valid = url?.protocol === 'https:' && !url.username && !url.password;
  if (valid) attr(node, 'href', url.href);
  else node.removeAttribute('href');
  node.toggleAttribute('data-inactive', !valid);
}

export function position(parent, node, index) {
  const before = parent.children[index];
  if (before !== node) parent.insertBefore(node, before ?? null);
}

const samples = new WeakMap();
export function repeat(parent, items, draw, model = parent) {
  // An incomplete draft can open its dialog with an empty list. Its Astro
  // template still owns the sample needed when a row is added back.
  if (!samples.has(parent)) {
    const sample = parent.firstElementChild ?? samples.get(model);
    if (sample) samples.set(parent, sample.cloneNode(true));
  }
  while (parent.children.length > items.length) parent.lastElementChild.remove();
  items.forEach((item, i) => {
    if (!parent.children[i]) parent.append(samples.get(parent).cloneNode(true));
    draw(parent.children[i], item, i);
  });
}
