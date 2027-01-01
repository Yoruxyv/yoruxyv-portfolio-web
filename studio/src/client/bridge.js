// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// This module is delivered only by the separate, read-only preview origin.
import { all, pick, q, text } from './bindings/dom.js';
import { bindProjects } from './bindings/projects.js';
import { bindStories } from './bindings/stories.js';

const { editor, inventory } = q('script[data-editor][data-inventory]').dataset;
const lang = location.pathname.match(/^\/(id|zh)\//)?.[1] ?? 'en';
const page = crypto.randomUUID();
const send = (message) => parent.postMessage({ ...message, page }, editor);
const assets = new Map();
const home = !!q('.project-grid');
const setup = JSON.parse(decodeURIComponent(inventory));
const projects = home && bindProjects(setup);
const stories = home && window !== parent && bindStories();
const bio = q('#about-title + p')?.textContent;
const locationText = q('.profile-location')?.textContent;
let active;
let lightbox;
let revision = -1;
let picking = false;
let pending = 0;

function profile({ d, profileBase }) {
  const record = d.profile;
  const set = (selector, key, value = record[key][lang]) =>
    text(pick(q(selector), 'profile', 'profile', key), value);
  set('.hero-eyebrow', 'role', record.role[lang] + ' · ' + record.location[lang]);
  set('.hero-description', 'introduction');
  const moved = (s) =>
    s.replace(profileBase.location[lang], () => record.location[lang]);
  set('.profile-location', 'location', moved(locationText));
  const intro = bio.slice(0, -profileBase.bio1[lang].length);
  set('#about-title + p', 'bio1', moved(intro) + record.bio1[lang]);
  set('#about-title + p + p', 'bio2');
  set('.about-details > div:nth-child(2) strong', 'exploring');
}

function follow(id) {
  cancelAnimationFrame(pending);
  if (q('dialog[open]')) return;
  if (q('#first-light,html.first-light-lock')) {
    pending = requestAnimationFrame(() => follow(id));
    return;
  }
  const sections = {
    profile: '#top',
    about: '#about',
    projects: '#projects',
    contrib: '.contribution-intro',
  };
  let node;
  if (Object.hasOwn(sections, id)) node = q(sections[id]);
  else if (id.startsWith('pull-'))
    node =
      all('.story-card:not([data-away])').find(
        (c) => c.dataset.reviewUid === id.slice(5),
      ) ?? q('#contributions .story-shelf');
  else node = document.getElementById('project-' + id);
  if (node && !node.hasAttribute('data-away'))
    scrollTo({
      top: Math.max(0, node.getBoundingClientRect().top + scrollY - 91),
      behavior: 'instant',
    });
}

function release(id) {
  const asset = assets.get(id);
  if (asset?.blob) URL.revokeObjectURL(asset.url);
  assets.delete(id);
}

function updateAssets(state) {
  for (const [id, asset] of Object.entries(state.assets)) {
    release(id);
    if (asset.blob instanceof Blob)
      assets.set(id, { ...asset, url: URL.createObjectURL(asset.blob) });
    else if (/^\/media\/[\w.-]+$/.test(asset.url)) assets.set(id, asset);
  }
  const kept = new Set(state.d.projects.flatMap((p) => p.shots.map((s) => s.asset)));
  for (const [id, asset] of assets) if (asset.blob && !kept.has(id)) release(id);
}

function closeRemovedItems(draft) {
  const visible = draft.projects.filter((p) => p.shown);
  if (
    active &&
    !draft.highlights.includes(active) &&
    !visible.some((p) => p.id === active)
  )
    q('#work-dialog[open] #work-close')?.click();
  if (lightbox && !visible.some((p) => p.id === lightbox && p.shots.length))
    q('#project-lightbox[open]')?.close();
}

function resetVisitor() {
  try {
    sessionStorage.removeItem('first-light.entered');
    sessionStorage.removeItem('midnight-frequencies.music.v1');
    localStorage.removeItem('first-light.played');
    localStorage.removeItem('hans-valerie:atlas:v1');
    const sound = q('[data-preference]')?.dataset.preference;
    if (sound) localStorage.removeItem(sound);
  } catch {
    // Disabled visitor storage cannot retain a preference.
  }
  location.replace(lang === 'en' ? '/' : '/' + lang + '/');
}

function receive(event) {
  const m = event.data;
  if (event.origin !== editor || event.source !== parent || m?.page !== page) return;
  if (m.kind === 'reset') return resetVisitor();
  if (
    m.kind !== 'draft' ||
    lang !== m.lang ||
    !Number.isSafeInteger(m.rev) ||
    m.rev <= revision
  )
    return;
  revision = m.rev;
  try {
    if (home) {
      picking = !!m.pick;
      document.documentElement.classList.toggle('inspector', picking);
      closeRemovedItems(m.d);
      updateAssets(m);
      profile(m);
      projects(m, assets, active, lightbox);
      stories(m, active);
      if (m.focus) follow(m.focus);
      else if (!m.follow) cancelAnimationFrame(pending);
    }
    requestAnimationFrame(() => {
      if (revision === m.rev)
        send({
          kind: 'paint',
          rev: m.rev,
          stamp: m.stamp,
          overflow: document.documentElement.scrollWidth > innerWidth + 2,
        });
    });
  } catch {
    send({ kind: 'error' });
  }
}

function select(event) {
  const node = event.target.closest?.('[data-selectable]');
  if (picking && node) {
    event.preventDefault();
    event.stopImmediatePropagation();
    const [group, id, key] = node.dataset.selectable.split(':');
    send({ kind: 'select', group, id, key });
    return;
  }
  const button = event.target.closest?.(
    '[data-open-project],[data-open-story],[data-inspect]',
  );
  if (button?.dataset.inspect) lightbox = button.dataset.inspect;
  else if (button) active = button.dataset.openProject || button.dataset.reviewUid;
}

if (parent !== window) {
  window.addEventListener('message', receive);
  document.addEventListener('click', select, true);
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape' && !q('dialog[open],#first-light'))
        send({ kind: 'escape' });
    },
    true,
  );
  const ready = () =>
    send({ kind: 'ready', lang, path: location.pathname, version: setup.version });
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) ready();
  });
  window.addEventListener('pagehide', (event) => {
    cancelAnimationFrame(pending);
    if (!event.persisted) for (const id of assets.keys()) release(id);
  });
  document.addEventListener('DOMContentLoaded', ready, { once: true });
}
