// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { projectTabs, projectPaneExtra, wireProjects, projectTab } from './projects.js';
import {
  move,
  pinned,
  proofKeys,
  createModel,
  langs,
  keys,
  locale,
  fmt,
  same,
  fields,
  profileFields,
  storyFields,
  countChanges,
  reconcile,
} from './model.js';
import { $, e, icon, btn, ib, pressed, join } from './ui.js';
import { empty } from './project-record.js';
import { renderer } from './site.js';
import { ingest, crop, release, collectMedia } from './media.js';
import { contributionViews } from './contributions.js';
import { forget, keep, restore, saved } from './checkpoint.js';
import { reviewDraft } from './review.js';
import { syncControls, readJson } from './sync.js';

const app = $('#app'),
  nav = $('#nav'),
  edit = $('#edit'),
  topbar = $('.top'),
  dialog = $('dialog'),
  toast = $('#toast');
const separate = location.pathname === '/preview';
let sync,
  follow = true,
  snapshotSequence = 0,
  latency = 0,
  generation = 0,
  filterScroll = 0,
  lastTimed = 0;
const names = {
  projects: 'Projects',
  order: 'Arrange',
  contrib: 'Contributions',
  profile: 'Profile',
  cv: 'CV preview',
};
const screens = {
  fit: [1120, 900],
  desktop: [1280, 920],
  tablet: [768, 1024],
  mobile: [390, 844],
  custom: [1024, 768],
};
const filters = { q: '', slug: '', tag: '', date: '', language: '', sort: '' };
let data,
  session,
  m,
  d,
  display,
  section = 'projects',
  selected = '',
  tab = 'content',
  story = '',
  shot = 0,
  lang = 'en',
  screen = innerWidth <= 600 ? 'mobile' : 'fit',
  pick = false,
  before = false,
  full = false;
let undo = [],
  redo = [],
  typing = '',
  drag = null,
  popup,
  connected = false,
  sent = 0,
  remote,
  noticeTimer,
  uploading = false,
  epoch = 0,
  stagedFocus = '';
const current = () => m.project(d, selected),
  source = () => m.project(m.initial, selected);
const number = (n) => String(n).padStart(2, '0');
const asset = (id) => m.assets.get(id);
const focusName = () =>
  section === 'profile' || section === 'cv'
    ? stagedFocus || 'profile'
    : section === 'contrib'
      ? story
        ? 'pull-' + story
        : stagedFocus || 'contrib'
      : section === 'order'
        ? 'projects'
        : current()?.shown
          ? selected
          : 'projects';
const strong = (active) => (active ? 'active' : '');
const switcher = (action, label, ic, on) =>
  btn(action, label, ic, strong(on), pressed(on));
function tell(message) {
  clearTimeout(noticeTimer);
  toast.textContent = message;
  noticeTimer = setTimeout(() => (toast.textContent = ''), 4000);
}
function open(title, html, big = false) {
  dialog.className = big ? 'wide' : '';
  dialog.innerHTML = `<div class="modalHead"><h2 id="title">${e(title)}</h2>${ib('close', 'Close dialog', 'close')}</div><div class="modalbody">${html}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function close() {
  if (dialog.open) dialog.close();
}
const nameLabel = () => [data.profile.name.given, data.profile.name.family].join(' ');
function recents() {
  const saved = d !== undefined ? countChanges(m.initial, d) : 0;
  return `<span id="dirty" class="${saved ? 'gold' : ''}">${saved ? 'Draft' : 'No changes'}</span>`;
}
function languages() {
  return `<div class="seg langs" role="group" aria-label="Language">${join(keys, (l) => btn('lang:' + l, { en: 'EN', id: 'ID', zh: '中文' }[l], '', strong(l === lang), `title="${langs[l]}" ${pressed(l === lang)}`))}</div>`;
}
function header() {
  topbar.innerHTML = `<div class="brand"><img src="/mark.svg" alt="">Portfolio Studio</div><span class="kicker">Workbench</span><span class="pill local">Local only</span><span class="space"></span>
 ${languages()}<span class="divider"></span>${recents()}
 ${ib('undo', 'Undo (Ctrl+Z)', 'undo', '', !undo.length)}${ib('redo', 'Redo (Ctrl+Shift+Z)', 'redo', '', !redo.length)}
 ${ib('history', 'Draft recovery', 'cv', 'recovery')}${btn('review', 'Review <span class="badge" id="count"></span>', 'diff', 'primary')}${ib('menu', 'Workbench menu', 'menu', 'globalmenu')}`;
}
function star(id, on, label) {
  const title = (on ? 'Unhighlight ' : 'Highlight ') + e(label);
  return btn(
    'star:' + id,
    '',
    'star',
    'ib favorite',
    `title="${title}" aria-label="${title}" ${pressed(on)}`,
  );
}
function thumbs(p) {
  const x = asset(p.shots[0]?.asset);
  return x ? `<img class="thumb" src="${x.url}" alt="">` : icon('media');
}
function restoreControl() {
  return ib(
    'library',
    'Restore hidden project',
    'plus',
    '',
    d.projects.every((p) => p.shown),
  );
}
function navigation() {
  nav.innerHTML = `<div class="mainlinks">${join(['projects', 'contrib', 'profile', 'cv'], (k) => btn('nav:' + k, names[k], k, strong(k === section || (k === 'projects' && section === 'order'))))}</div>
 <div class="browse"><div class="row caption"><span class="kicker">Projects</span>${restoreControl()}</div>
 ${btn('nav:order', 'Visual order', 'grid', 'visual ' + strong(section === 'order'))}
 <div class="tree">${join(d.projects, (p, i) => `<div draggable="true" data-drag="projects:${i}" class="entry ${strong(p.id === selected && section === 'projects')}">${btn('project:' + p.id, thumbs(p) + `<span>${e(p.name) || 'Untitled'}</span>`, '', 'choose')}${star(p.id, p.shown, p.name)}</div>`)}</div>
 </div>
 <div class="navfoot">${btn('help', 'Shortcuts', 'key')}${btn('review', 'Review draft', 'book')}
 <div class="owner"><img src="/media/hans-github-avatar.png" alt=""><div>${e(nameLabel())}<small>@${e(data.githubAccount.login)}</small></div></div></div>`;
}
const movers = (type, i, total) =>
  `<span class="movers">${ib('move:' + type + ':' + i + ':-1', 'Move earlier', 'up', '', i === 0)}${ib('move:' + type + ':' + i + ':1', 'Move later', 'down', '', i === total - 1)}</span>`;
function controls() {
  const focused =
    $('.tools').contains(document.activeElement) && document.activeElement.dataset.do;
  const mode = before ? 'before' : pick ? 'pick' : 'live';
  $('.tools').innerHTML =
    `<div class="seg modeSet">${join(['live', 'before', ...(separate ? [] : ['pick'])], (k) => switcher(k, { live: 'Live', before: 'Before', pick: 'Select element' }[k], k === 'pick' ? 'select' : '', mode === k))}</div>
    <div class="screenSet">${btn('screen:fit', 'Fit', '', 'fit ' + strong(screen === 'fit'), 'title="Fit to panel" ' + pressed(screen === 'fit'))}${join(['desktop', 'tablet', 'mobile'], (s) => btn('screen:' + s, '', s, 'ib ' + strong(screen === s), 'title="' + s + ' viewport" aria-label="' + s + ' viewport" ' + pressed(screen === s)))}${btn('custom', screens[screen].join(' × '), '', 'dims', 'title="Custom viewport"')}</div>
    <div class="toolActions">${separate ? '' : ib('pop', 'Open live preview in a new window', 'external') + ib('full', full ? 'Exit full screen' : 'Full screen preview', 'full')}${ib('options', 'Preview options', 'more', 'opts')}</div>`;
  if (focused)
    $('.tools')
      .querySelector('[data-do="' + focused + '"]')
      ?.focus({ preventScroll: true });
}
function status(scale, overflow, w, h) {
  if (screen === 'fit' && $('.dims')) $('.dims').textContent = w + ' × ' + h;
  const label = before
    ? 'Before'
    : pick
      ? 'Select a field'
      : separate
        ? opener
          ? 'Linked'
          : 'Current'
        : 'Live';
  $('.status').innerHTML =
    `<span class="local">${label}</span><span>${langs[lang]}</span><span class="space"></span>${overflow ? '<strong>Check overflow</strong>' : ''}<span id="time" title="Time from editing to the next preview frame">${latency ? Math.round(latency) + ' ms' : ''}</span><span>${Math.round(scale * 100)}% scale</span>`;
}
function snapshot() {
  const shown = new Set(
    [...d.projects, ...m.initial.projects].flatMap((p) => p.shots.map((s) => s.asset)),
  );
  return {
    draft: d,
    version: data.built,
    focus: focusName(),
    lang,
    assets: Object.fromEntries(
      [...m.assets]
        .filter(([id]) => shown.has(id))
        .map(([id, a]) => [
          id,
          {
            url: a.original ? a.url : null,
            blob: a.blob,
            width: a.width,
            height: a.height,
          },
        ]),
    ),
  };
}
function send(jump) {
  if (popup && !popup.closed && connected) {
    // An unavailable pull may still be referenced by this draft even if a
    // newly opened preview did not observe it before a refresh.
    const pulls = Object.fromEntries(d.highlights.map((uid) => [uid, m.pulls[uid]]));
    popup.postMessage(
      {
        kind: 'draft',
        channel: connected,
        sequence: ++sent,
        value: { ...snapshot(), pulls },
        jump,
      },
      location.origin,
    );
  }
}
function preview(jump = false) {
  const v = separate ? remote : snapshot();
  if (!v || v.version !== data.built) return;
  const [width, height] = screens[screen];
  display(
    {
      ...v,
      lang,
      pulls: v.pulls ? { ...m.pulls, ...v.pulls } : m.pulls,
      width,
      height,
      pick: pick && !separate,
      baseline: m.initial,
      draft: v.draft,
      before,
      generation,
      follow,
      fit: screen === 'fit',
      stamp: lastTimed,
    },
    jump,
  );
  lastTimed = 0;
  if (!separate) send(jump);
}
function fieldSource(k, baseline = false) {
  const x = baseline ? m.initial : d;
  if (k === 'projectIntro') return x.projectIntro;
  if (section === 'profile') return x.profile[k];
  if (section === 'contrib' && k === 'subtitle') return x.subtitle;
  if (section === 'contrib' && proofKeys[k]) return x.stories[story]?.sources;
  if (section === 'contrib')
    return (x.stories[story] ?? (baseline && story ? m.candidate(story) : undefined))?.[
      k
    ];
  const p = m.project(x, selected);
  if (k === 'name') return p;
  if (k === 'caption')
    return baseline
      ? p?.shots.find((s) => s.asset === current()?.shots[shot]?.asset)?.alt
      : p?.shots[shot]?.alt;
  return p?.copy[k];
}
function field(k, l = lang, multi = false) {
  const label =
    k === 'projectIntro'
      ? 'Project section introduction'
      : (section === 'profile'
          ? profileFields
          : section === 'contrib'
            ? { ...storyFields, ...proofKeys, subtitle: 'Collection subtitle' }
            : fields)[k] || 'Name';
  const short =
    proofKeys[k] || ['name', 'kind', 'role', 'stage', 'location'].includes(k);
  const token = k + ':' + l;
  return `<div class="field ${short ? 'short' : ''}"><div class="row"><label for="${token}">${multi ? langs[l] : label}</label><span class="space"></span><span class="length"></span>${ib('reset:' + token, 'Reset ' + label + ' ' + l, 'undo', 'reset')}</div>
 <${short ? 'input' : 'textarea'} id="${token}" lang="${locale(l)}" data-field="${token}" aria-label="${label} · ${langs[l]}" aria-describedby="hint-${token}" maxlength="${proofKeys[k] ? 2048 : short ? 160 : 2600}" ${short ? '>' : 'rows="3"></textarea>'}
 <span id="hint-${token}" class="hint"></span></div>`;
}
function updateEvidenceLink(link, value) {
  const url = pinned(value) ? new URL(value) : null;
  link.hidden = !url || url.origin !== 'https://github.com' || !pinned(url.href);
  if (link.hidden) link.removeAttribute('href');
  else link.href = url.href;
}
function populateFields() {
  // Set draft text as control values after rendering the pane, including on undo.
  for (const input of edit.querySelectorAll('[data-field]')) {
    const [key, l] = input.dataset.field.split(':');
    input.value = fieldSource(key)?.[key === 'name' || proofKeys[key] ? key : l] ?? '';
  }
  for (const input of edit.querySelectorAll('input[data-filter]'))
    input.value = filters[input.dataset.filter];
  for (const link of edit.querySelectorAll('[data-proof]'))
    updateEvidenceLink(link, d.stories[story].sources[link.dataset.proof]);
}
function translation(labels) {
  return `<div class="translations">${join(
    Object.keys(labels).filter((k) => k !== 'caption' || current()?.shots.length),
    (k) =>
      `<section><h2>${labels[k]}</h2><div class="tr">${join(keys, (l) => field(k, l, true))}</div></section>`,
  )}</div>`;
}
function title(text, eyebrow, actions = '') {
  return `<div class="heading"><div class="kicker">${e(eyebrow)}</div><div class="row"><h1>${e(text)}</h1><span class="space"></span>${actions}</div></div>`;
}
function tabs() {
  const list =
    section === 'projects'
      ? ['content', 'links', 'tech', 'details', 'media', 'parallel', 'presentation']
      : ['content', 'parallel'];
  return `<div class="tabs">${join(list, (x) => switcher('tab:' + x, { content: 'Overview', media: 'Media', parallel: 'Languages', ...projectTabs }[x], '', x === tab))}</div>`;
}
function projectPane() {
  const p = current(),
    idx = d.projects.indexOf(p);
  const head =
    title(
      p.name || 'Untitled',
      'Projects   /   ' + number(idx + 1) + ' of ' + number(d.projects.length),
      ib('more', 'Project options', 'more'),
    ) + tabs();
  if (projectTabs[tab]) return head + projectPaneExtra(p, source(), tab, lang, data);
  if (tab === 'media') return head + mediaPane(p);
  if (tab === 'parallel') return head + translation(fields);
  return (
    head +
    `<div class="props">${switcher('star:' + p.id, p.shown ? 'Highlighted' : 'Highlight', 'star', p.shown)}
 ${switcher('feature', p.variant === 'featured' ? 'Flagship' : 'Make flagship', 'spark', p.variant === 'featured')}
 ${p.shown ? movers('projects', idx, d.projects.filter((x) => x.shown).length) : ''}</div>
 ${!p.shown ? '<p class="note">In the library. Highlight to restore this card, or make it the flagship to move it to the front.</p>' : ''}
 <div class="form">${field('description')}${field('kind')}${field('role')}${field('stage')}</div>
 <button class="mediaShortcut" data-do="tab:media">${thumbs(p)}<span>Project media<small>${p.shots.length} image${p.shots.length === 1 ? '' : 's'} · change cover</small></span>${icon('arrow')}</button>
 <details ${!source() ? 'open' : ''}><summary>Project identity</summary>${field('name')}<p class="muted">${e(p.slug || 'New project · repository verification required')}</p></details>`
  );
}
function orderPane() {
  return (
    title('Visual order', 'Projects', restoreControl()) +
    `<div class="row between"><b>${d.projects.filter((p) => p.shown).length} highlighted</b><small>${d.projects.filter((p) => !p.shown).length} in library</small></div>` +
    `<p class="muted">Drag or use arrows to rearrange highlights. Open a project to promote it. Stars add or remove a highlight without affecting Recent Work.</p><div class="board">${join(
      d.projects,
      (p, i) => `<article class="tile" draggable="true" data-drag="projects:${i}">
 <div class="row">${icon('grip')}<span class="kicker">${number(i + 1)}</span><span class="space"></span>${star(p.id, p.shown, p.name)}</div>
 <button class="cover" data-do="project:${p.id}">${thumbs(p)}<b>${e(p.name) || 'Untitled'}</b></button>
 <div class="row"><small>${p.shown ? (p.variant === 'featured' ? 'Flagship' : 'Highlighted') : 'In library'}</small>${p.shown ? movers('projects', i, d.projects.filter((x) => x.shown).length) : ''}</div></article>`,
    )}</div>
 <p class="muted">Catalog entries without cards are excluded here. Recent Work is independent.</p>${field('projectIntro')}`
  );
}
function mediaPane(p) {
  const active = p.shots[shot],
    a = asset(active?.asset),
    b = m.budget(d);
  return `<div class="drop" id="drop">
 ${btn('replace', 'Replace image', 'upload', 'secondary')}<input hidden type="file" id="file" accept="image/png,image/webp,image/jpeg">
 <span>Drop here or paste an image</span><small>PNG, WebP or JPEG · ${Math.round(data.limits.pixels / 1e6)} MP · 16 MiB</small></div>
 <div class="row striphead"><b>Cover image</b><span class="space"></span>${btn('reuse', 'Reuse image', 'sources', 'link')}</div>
 <div class="strip">${join(p.shots, (s, i) => `<button data-do="shot:${i}" class="${strong(i === shot)}" aria-label="${i === 0 ? 'Cover' : number(i + 1)} · Inspect image ${i + 1}"><img src="${asset(s.asset).url}" alt=""><small>${i === 0 ? 'Cover' : number(i + 1)}</small></button>`)}</div>
 ${
   a
     ? `<div class="row wrap shotopts">${btn('restoreImage', 'Revert image and captions', 'undo', 'link', same(p.shots, source()?.shots) ? 'disabled' : '')}</div>
 <div class="fileline"><b>${e(a.file)}</b><small>${a.width} × ${a.height} · ${a.format} · ${fmt(a.bytes)}</small>
 <small>Used by ${e(
   m
     .references(d, a.id)
     .map((x) => x.name)
     .join(', '),
 )}</small></div>
 ${btn('crop', 'Crop & optimize', 'crop', 'secondary')} ${btn('tab:parallel', 'All languages', 'globe', 'link')}
 ${field('caption')}
`
     : '<p class="bad">This project needs a cover. Add or reuse an image.</p>'
 }
 <div class="meter"><div class="row"><b>Visible covers</b><small>${fmt(b.covers)} / ${fmt(b.limit)}</small></div>
 <progress max="${b.limit}" value="${b.covers}" class="${b.covers > b.limit ? 'over' : ''}"></progress>
 <small class="${b.covers > b.limit ? 'bad' : ''}">${fmt(Math.abs(b.limit - b.covers))} ${b.covers > b.limit ? 'over budget' : 'available'} · includes avatar reserve</small>
 </div>`;
}

function stories() {
  return contributionViews({
    filters,
    m,
    d,
    data,
    lang,
    story,
    star,
    ...sync.state(),
    tab,
    field,
    title,
    tabs,
    translation,
    movers,
  });
}
function pane() {
  switch (section) {
    case 'projects':
      return projectPane();
    case 'order':
      return orderPane();
    case 'contrib':
      return stories().contributions();
    case 'profile':
      return (
        title(nameLabel(), 'Public profile') +
        tabs() +
        (tab === 'parallel'
          ? translation(profileFields)
          : join(Object.keys(profileFields), (k) => field(k)))
      );
    case 'cv':
      return (
        title('Curriculum vitae', 'Approved English PDF') +
        `<div class="cv-info"><p>${e(data.cv.name)} · ${fmt(data.cv.bytes)}</p>
<a class="link" target="_blank" rel="noreferrer" href="${e(data.cv.url)}">View approved PDF ↗</a>
<details><summary>File integrity</summary><p>SHA-256<br><code>${e(data.cv.sha256)}</code></p></details>
<p class="note">The approved PDF is untagged. Check its reading order manually before replacing it.</p>
<label for="pickCV">Inspect a possible replacement</label>
<input type="file" id="pickCV" accept="application/pdf"><div id="cv-file" role="status"></div>
<p class="muted">Only the filename and size are compared locally. No CV content is uploaded, saved or added to the draft. Publication would require full document and accessibility checks.</p></div>`
      );
  }
}
function feedback() {
  const issues = m.issues(d),
    changes = countChanges(m.initial, d),
    errors = issues.filter((i) => i.level === 'block').length;
  $('#count').textContent = changes;
  $('#dirty').textContent = errors
    ? errors + ' issue' + (errors > 1 ? 's' : '')
    : changes
      ? 'Unsaved'
      : 'No changes';
  $('#dirty').className = errors ? 'bad' : changes ? 'gold' : '';
  $('[data-do="undo"]').disabled = !undo.length;
  $('[data-do="redo"]').disabled = !redo.length;
  for (const el of edit.querySelectorAll('[data-field]')) {
    const [key, l] = el.dataset.field.split(':'),
      field = el.closest('.field');
    const t = issues.find(
      ({ target: x }) =>
        x.group === section &&
        x.id ===
          (section === 'profile'
            ? 'profile'
            : section === 'contrib'
              ? story
              : selected) &&
        x.key === key &&
        (!x.lang || x.lang === l) &&
        (x.shot === undefined || x.shot === shot),
    );
    const msg = field.querySelector('.hint');
    msg.textContent = t ? t.message.split(' / ').at(-1) : '';
    msg.className = 'hint ' + (t?.level === 'block' ? 'bad' : 'gold');
    el.setAttribute('aria-invalid', String(t?.level === 'block'));
    const reset = field.querySelector('.reset'),
      orig = fieldSource(key, true)?.[key === 'name' || proofKeys[key] ? key : l] ?? '';
    reset.disabled = orig === el.value;
    field.querySelector('.length').textContent =
      (reset.disabled ? '' : 'Edited · ') + [...el.value].length;
  }
}
function render(jump = false, fresh = false) {
  const active = document.activeElement;
  const token = active?.dataset.do;
  const focus =
    !fresh &&
    edit.contains(active) &&
    active.id &&
    /INPUT|TEXTAREA/.test(active.tagName)
      ? { id: active.id, start: active.selectionStart, end: active.selectionEnd }
      : null;
  const pos = edit.scrollTop,
    side = nav.scrollTop;
  if (!current() && d.projects.length) selected = d.projects[0].id;
  if (story && !d.stories[story]) story = '';
  if (!d.projects.length && section === 'projects') section = 'order';
  if (current()) shot = Math.min(shot, Math.max(0, current().shots.length - 1));
  app.classList.toggle(
    'parallel',
    tab === 'parallel' &&
      (section === 'projects' ||
        section === 'profile' ||
        (section === 'contrib' && story)),
  );
  header();
  navigation();
  edit.innerHTML = pane();
  populateFields();
  controls();
  feedback();
  nav.scrollTop = side;
  edit.scrollTop = fresh ? 0 : pos;
  if (token)
    document
      .querySelector('[data-do="' + token + '"]:not(:disabled)')
      ?.focus({ preventScroll: true });
  const field = focus && document.getElementById(focus.id);
  if (field) {
    for (
      let details = field.closest('details');
      details;
      details = details.parentElement?.closest('details')
    )
      details.open = true;
    field.focus({ preventScroll: true });
    if (focus.start !== null) field.setSelectionRange(focus.start, focus.end);
  }
  preview(jump);
}
function commit(fn, token = '') {
  const old = structuredClone(d);
  fn();
  if (same(old, d)) return;
  epoch++;
  if (!token || token !== typing) {
    undo.push(old);
    if (undo.length > 60) undo.shift();
  }
  redo = [];
  typing = token;
  before = false;
  collectMedia(m.assets, [d, ...undo, ...redo]);
}
function history(back) {
  const stack = back ? undo : redo;
  if (!stack.length) return;
  (back ? redo : undo).push(d);
  d = stack.pop();
  typing = '';
  epoch++;
  before = false;
  render();
  tell(back ? 'Undone' : 'Redone');
}
function navigate(where, id = '', sub = 'content') {
  epoch++;
  section = where;
  tab = sub;
  shot = 0;
  story = '';
  stagedFocus = where === 'cv' ? 'about' : '';
  if (where === 'projects' && id) selected = id;
  if (where === 'contrib') story = id;
  before = false;
  app.classList.remove('drawer');
  render(true, true);
}
function jump(group, id, key, l = lang, idx = 0, fromSite = false) {
  if (dialog.open) close();
  if (group === 'media') {
    group = 'projects';
    id = d.projects.find((p) => p.shown)?.id;
    key = 'caption';
  }
  if (!Object.hasOwn(names, group) || !Object.hasOwn(langs, l)) return;
  if (group === 'projects' && id && !m.project(d, id)) return;
  if (group === 'contrib' && id && !Object.hasOwn(m.pulls, id)) return;

  lang = l;
  section = group;
  tab =
    (group === 'projects' && projectTab(key)) ||
    (key === 'caption' ? 'media' : 'content');
  shot = idx || 0;
  story = '';
  if (group === 'projects' && id) selected = id;
  if (group === 'contrib' && id) {
    story = id;
    if (!d.stories[id])
      commit(() => {
        d.stories[id] = m.candidate(id);
      });
  }
  stagedFocus =
    group === 'profile' && ['bio1', 'bio2', 'exploring'].includes(key) ? 'about' : '';
  if (!fromSite) before = false;
  if (full) toggleFull(false);
  render(!fromSite, true);

  const target = document.getElementById(key + ':' + lang);
  for (
    let group = target?.closest('details');
    group;
    group = group.parentElement?.closest('details')
  )
    group.open = true;
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'nearest' });
  if (fromSite && window.innerWidth < 800) edit.scrollIntoView({ block: 'nearest' });
}
function stillCurrent() {
  const revision = epoch,
    observation = data.built;
  return () => epoch === revision && observation === data.built;
}
function review() {
  return reviewDraft({
    draft: d,
    model: m,
    dialog,
    open,
    session,
    data,
    stillCurrent: stillCurrent(),
  });
}
function more() {
  open(
    current().name,
    `<p>Restore this project’s fields, cover and activity settings. Keep its current position, visibility and layout.</p>
 <div class="modalFoot">${btn('close', 'Cancel', '', 'secondary')}${btn('restoreProject', 'Restore project fields', 'undo', 'primary')}</div>`,
  );
}
function reuse() {
  open(
    'Reuse media',
    `<p>References share image bytes. Each use has its own localized caption.</p><div class="reuse">${join(
      [...m.assets.values()],
      (a) => {
        const refs = m.references(d, a.id);
        return btn(
          'reuseOne:' + a.id,
          `<img src="${a.url}" alt=""><span>${e(a.file)}<small>${refs.length} references · ${e(refs.map((x) => x.name).join(', ') || 'Unused')}</small></span>`,
          '',
          'secondary',
          refs.includes(current()) ? 'disabled' : '',
        );
      },
    )}</div>`,
  );
}
function attach(added, keepAlt = false) {
  const retained = [...m.assets.values()]
    .filter((x) => !x.original)
    .reduce((sum, x) => sum + x.bytes, 0);
  if (
    retained + added.reduce((sum, x) => sum + (m.assets.has(x.id) ? 0 : x.bytes), 0) >
    64 * 1024 * 1024
  ) {
    added.filter((x) => !m.assets.has(x.id)).forEach(release);
    close();
    tell('Session media limit reached. Discard or start a new tab.');
    return;
  }
  const p = current();
  const entries = added.map((a) => ({
    asset: a.id,
    alt: keepAlt && p.shots[shot] ? structuredClone(p.shots[shot].alt) : empty(),
  }));
  for (const a of added) m.assets.set(a.id, a);
  commit(() => {
    p.shots = entries;
    shot = 0;
  });
  tab = 'media';
  close();
  render(true);
  tell(
    'Replaced' +
      ' in draft · ' +
      (keepAlt ? 'check the caption' : 'enter localized captions'),
  );
}
async function upload(files) {
  if (!files.length || uploading) return;
  const start = epoch,
    id = selected,
    at = shot,
    added = [];
  uploading = true;
  try {
    if (
      files.length !== 1 ||
      [...files].reduce((n, f) => n + f.size, 0) +
        [...m.assets.values()]
          .filter((a) => !a.original)
          .reduce((n, a) => n + a.bytes, 0) >
        64 * 1024 * 1024
    )
      throw Error(
        'Choose one cover. This session allows 64 MiB across your draft and undo history.',
      );
    for (const f of files) added.push(await ingest(f, data.limits.pixels));
    if (
      epoch !== start ||
      selected !== id ||
      at !== shot ||
      section !== 'projects' ||
      dialog.open
    )
      throw Error('Draft changed during import. Choose the image again.');
    attach(added);
  } catch (err) {
    added.forEach(release);
    tell(err.message);
  } finally {
    uploading = false;
  }
}

function recovery() {
  open(
    'Draft recovery',
    `<p>Keep one checkpoint in this browser tab for a reload. It includes draft images, text and selections, up to 3 MiB combined. No automatic backup.</p>
 <p class="muted">Your browser may retain tab storage when it restores sessions. Do not include sensitive material. Discard clears this checkpoint.</p>
 <div class="stack">${btn('checkpoint', 'Keep current checkpoint', 'cv', 'primary')}
 ${saved() ? btn('restore', 'Restore checkpoint', 'undo', 'secondary') + btn('forget', 'Delete checkpoint', 'trash', 'danger') : '<small>No checkpoint in this tab.</small>'}</div>`,
  );
}

async function checkpoint(mode) {
  const current = stillCurrent();
  const button = dialog.querySelector('[data-do="' + mode + '"]');
  const active = () => button.isConnected && dialog.open && current();
  if (button.disabled) return;
  button.disabled = true;
  try {
    if (mode === 'checkpoint') {
      if (await keep(data, d, m, active)) {
        close();
        tell('Checkpoint kept for this tab.');
      }
    } else {
      const draft = await restore(data, m, active);
      commit(() => {
        d = draft;
      });
      close();
      navigate('projects', d.projects[0].id);
      tell('Checkpoint restored · Undo to return');
    }
  } catch {
    tell(
      mode === 'restore'
        ? 'This checkpoint is incompatible or incomplete. Your draft is intact.'
        : 'Could not keep this checkpoint. Try a smaller draft or check tab storage.',
    );
  } finally {
    button.disabled = false;
  }
}
function reset() {
  epoch++;
  const cleared = forget();
  d = m.draft();
  undo = [];
  redo = [];
  typing = '';
  before = false;
  for (const [id, a] of m.assets)
    if (!a.original) {
      release(a);
      m.assets.delete(id);
    }
  close();
  navigate('projects', d.projects[0].id);
  tell(
    cleared
      ? 'Draft and checkpoint discarded'
      : 'Draft discarded. Check tab storage manually.',
  );
}
function toggleFull(force) {
  full = force ?? !full;
  if (!full && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  app.classList.toggle('full', full);
  controls();
  if (!separate) preview();
}
function visibility(p) {
  commit(() => {
    p.shown = !p.shown;
    if (!p.shown && p.variant === 'featured')
      p.variant =
        m.project(m.initial, p.id)?.variant === 'portrait' ? 'portrait' : 'standard';
    d.projects.sort((a, b) => Number(b.shown) - Number(a.shown));
  });
}
function promote() {
  const p = current(),
    old = d.projects.find((x) => x.shown && x.variant === 'featured');
  if (p === old)
    return tell('Already the flagship. Choose another project to replace it.');
  const message = old
    ? 'Choose whether ' +
      e(old.name) +
      ' stays highlighted as a regular card or moves to the library.'
    : 'This card will become the only flagship.';
  open(
    'Make ' + p.name + ' the flagship?',
    `<p>${e(p.name)} moves to the first position. ${message} All project content, evidence and Recent Work settings stay intact.</p>
  <div class="stack">${old ? btn('promote:replace', 'Replace ' + e(old.name) + ' · remove its highlight', 'spark', 'primary') : ''}${btn('promote:keep', old ? 'Keep ' + e(old.name) + ' highlighted' : 'Make flagship', 'star', old ? 'secondary' : 'primary')}${btn('close', 'Cancel', '', 'link')}</div>`,
  );
}
function toggleHighlight(id) {
  if (d.highlights.includes(id))
    return open(
      'Remove highlight?',
      `<p>The story will remain in your draft library. The archive entry stays intact.</p><div class="modalFoot">${btn('close', 'Cancel', '', 'secondary')}${btn('unpin:' + id, 'Remove highlight', '', 'danger')}</div>`,
    );
  if (d.highlights.length >= m.initial.highlights.length)
    return open(
      'Replace a highlight',
      `<p>Choose a place for ${e(m.pulls[id].slug)} #${m.pulls[id].number}. The previous story will stay in your library.</p><div class="stack">${join(d.highlights, (uid, i) => btn('swap:' + id + ':' + i, i + 1 + ' · ' + e(m.pulls[uid].slug) + ' #' + m.pulls[uid].number, '', 'secondary'))}${btn('close', 'Cancel', '', 'link')}</div>`,
    );
  commit(() => {
    d.stories[id] ??= m.candidate(id);
    d.highlights.push(id);
  });
  return navigate('contrib', id);
}

// Commands belong to the control that emitted them. Untrusted identifiers
// always travel as arguments, never as selectors for arbitrary functions.
const commands = {
  close,
  screen(id) {
    screen = id;
    controls();
    preview();
  },
  custom() {
    const [w, h] = screens[screen];
    return open(
      'Custom viewport',
      `<p>Actual CSS pixels. The editor scales the frame to fit.</p><div class="filtergrid"><label>Width<input type="number" id="cw" min="280" max="2560" required value="${w}"></label><label>Height<input id="ch" type="number" min="360" max="2000" required value="${h}"></label></div><div class="modalFoot">${btn('size', 'Apply size', '', 'primary')}</div>`,
    );
  },
  size() {
    if (!$('#cw').reportValidity() || !$('#ch').reportValidity()) return;
    screens.custom = [+$('#cw').value, +$('#ch').value];
    close();
    return handler('screen:custom');
  },
  options() {
    return open(
      'Preview options',
      `<div class="stack">${separate ? '' : btn('follow', follow ? 'Stop following selected content' : 'Follow selected content', 'select', 'secondary', pressed(follow))}${btn('visit:home', 'Home & interactive painting', 'spark', 'secondary')}${btn('visit:engineering', 'Behind the Engineering', 'book', 'secondary')}${btn('restart', 'Restart preview', 'redo', 'secondary')}${btn('resetPreview', 'Reset preview state', 'undo', 'secondary')}</div><p class="muted">Reset clears experience progress, First Light and sound preferences only on the preview origin. The editor keeps its draft and checkpoint.</p>`,
    );
  },
  visit(id) {
    close();
    follow = false;
    controls();
    display.visit(id);
  },
  restart() {
    close();
    display.restart();
  },
  resetPreview() {
    return open(
      'Reset portfolio experiences?',
      `<p>Clear the local preview’s preferences and achievements for this origin? Your draft will stay open.</p><div class="modalFoot">${btn('close', 'Cancel', '', 'secondary')}${btn('reallyReset', 'Reset preview state', '', 'danger')}</div>`,
    );
  },
  reallyReset() {
    close();
    follow = false;
    controls();
    display.restart(true);
  },
  follow() {
    close();
    follow = !follow;
    controls();
    preview(follow);
  },
  before: () => setMode('before'),
  live: () => setMode('live'),
  pick: () => setMode('pick'),
  full() {
    if (full && document.fullscreenElement) {
      document.exitFullscreen().catch(() => toggleFull(false));
      return;
    }
    toggleFull();
    if (full && app.requestFullscreen)
      app.requestFullscreen().catch(() => tell('Using full window preview'));
  },
  pop() {
    if (!popup || popup.closed) {
      connected = false;
      popup = window.open('/preview', '_blank');
      if (!popup) tell('Allow local popups for the separate preview.');
    } else {
      popup.focus();
      send(true);
    }
  },
  menu() {
    return open(
      'Workbench',
      `<div class="stack">${btn('nav:order', 'Visual order', 'grid', 'secondary')}${btn('nav:contrib', 'Contributions', 'contrib', 'secondary')}${btn('nav:profile', 'Profile', 'profile', 'secondary')}${btn('nav:cv', 'CV preview', 'cv', 'secondary')}${btn('history', 'Draft recovery', 'cv', 'secondary')}${btn('help', 'Keyboard & help', 'key', 'secondary')}${btn('discard', 'Discard draft', 'trash', 'danger')}</div>`,
    );
  },
  help() {
    return open(
      'Workbench shortcuts',
      `<p>Ctrl or Command + Enter opens Review. Use Ctrl + Z and Ctrl + Shift + Z for Undo and Redo. Text fields keep native undo. Escape closes a dialog or exits full preview.</p>
   <p>Drag projects or highlights. Arrow buttons also reorder them. Focus the divider and use Left or Right to resize.</p>
   <p>Paste an image on a project to replace its cover. Select the cursor in Preview to turn click-to-edit on or off.</p>
   <p>Live uses the local Astro build. Use Before to view the original. Review checks source changes without saving files. Draft recovery stores one checkpoint in this tab.</p>`,
    );
  },
  history: recovery,
  checkpoint: () => checkpoint('checkpoint'),
  restore: () => checkpoint('restore'),
  forget() {
    return open(
      'Delete this checkpoint?',
      `<p>The unsaved draft in this tab will stay open.</p><div class="modalFoot">${btn('history', 'Cancel', '', 'secondary')}${btn('confirmForget', 'Delete checkpoint', '', 'danger')}</div>`,
    );
  },
  confirmForget() {
    if (!forget()) tell('Session storage unavailable.');
    return recovery();
  },
  lang(id) {
    lang = id;
    before = false;
    render();
  },
  nav(id) {
    close();
    return navigate(id);
  },
  project(id) {
    close();
    return navigate('projects', id);
  },
  tab(id) {
    tab = id;
    before = false;
    if (tab !== 'media' && tab !== 'parallel') shot = 0;
    render(false, true);
  },
  refresh: () => sync.refresh(),
  proposal() {
    return open(
      'Restore the saved selection?',
      `<p>Restore the highlights and the collection subtitle from the portfolio. Draft stories stay in the library.</p><div class="modalFoot">${btn('close', 'Cancel', '', 'secondary')}${btn('loadProposal', 'Restore selection', '', 'primary')}</div>`,
    );
  },
  loadProposal() {
    commit(() => {
      d.highlights = [...m.initial.highlights];
      d.subtitle = structuredClone(m.initial.subtitle);
    });
    close();
    return navigate('contrib');
  },
  story(id) {
    filterScroll = edit.scrollTop;
    if (!d.stories[id]) commit(() => (d.stories[id] = m.candidate(id)));
    return navigate('contrib', id);
  },
  correct(id) {
    const [, k, l] = stories().storyState(id);
    if (!k) {
      navigate('contrib');
      $('.syncblock')?.scrollIntoView({ block: 'nearest' });
      return;
    }
    return jump('contrib', id, k, l || lang);
  },
  swap(id, a) {
    commit(() => {
      d.stories[id] ??= m.candidate(id);
      d.highlights[+a] = id;
    });
    close();
    return navigate('contrib', id);
  },
  unpin(id) {
    commit(() => d.highlights.splice(d.highlights.indexOf(id), 1));
    close();
    return navigate('contrib');
  },
  back() {
    navigate('contrib');
    edit.scrollTop = filterScroll;
  },
  library() {
    return open(
      'Restore hidden project',
      `<p>Return a project to the grid with its existing content and activity settings.</p><div class="stack">${join(
        d.projects.filter((p) => !p.shown),
        (p) =>
          btn(
            'restoreHidden:' + p.id,
            thumbs(p) + e(p.name || 'Untitled'),
            '',
            'secondary',
          ),
      )}</div>`,
    );
  },
  restoreHidden(id) {
    const p = m.project(d, id);
    if (p && !p.shown) visibility(p);
    close();
    return navigate('projects', id);
  },
  more,
  restoreProject() {
    const p = current();
    commit(() =>
      Object.assign(p, structuredClone(source()), {
        shown: p.shown,
        variant: p.variant,
      }),
    );
    close();
    return navigate('projects', p.id);
  },
  clear() {
    for (const k in filters) filters[k] = '';
    return render();
  },
  feature: promote,
  promote(id) {
    close();
    commit(() => m.feature(d, selected, id === 'replace'));
    render(true);
    tell(current().name + ' is now the flagship');
  },
  code() {
    const row = d.stories[story];
    if (!row.locked)
      commit(() => {
        row.code = !row.code;
      });
    return render();
  },
  star(id) {
    if (m.pulls[id]) return toggleHighlight(id);
    const p = m.project(d, id);
    visibility(p);
    if (!p.shown) tell('Card hidden · Recent Work stays unchanged');
    render(true);
  },
  move(id, a, b) {
    return reorder(id, +a, +a + Number(b));
  },
  reset(id, a) {
    const k = id === 'name' || proofKeys[id] ? id : a;
    commit(() => (fieldSource(id)[k] = fieldSource(id, true)?.[k] ?? ''));
    return render();
  },
  replace() {
    $('#file').click();
  },
  restoreImage() {
    commit(() => {
      current().shots = structuredClone(source().shots);
    });
    return render();
  },
  shot(id) {
    shot = +id;
    before = false;
    render(true);
  },
  reuse,
  reuseOne(id) {
    return attach([asset(id)]);
  },
  crop() {
    return crop(
      asset(current().shots[shot].asset),
      data.limits.pixels,
      session,
      dialog,
      open,
      (x) => attach([x], true),
    );
  },
  undo: () => history(true),
  redo: () => history(false),
  review,
  issue(id) {
    const t = m.issues(d)[+id]?.target;
    if (!t) return review();
    return jump(t.group, t.id, t.key, t.lang, t.shot);
  },
  discard() {
    return open(
      'Discard the whole draft?',
      `<p>Restore the starting snapshot and clear all local images, undo history and the tab checkpoint? Existing portfolio files stay untouched.</p><div class="modalFoot">${btn('close', 'Cancel', '', 'secondary')}${btn('confirm', 'Discard everything', 'trash', 'danger')}</div>`,
    );
  },
  confirm: reset,
};
function setMode(mode) {
  before = mode === 'before';
  pick = mode === 'pick';
  controls();
  preview();
}
function handler(code) {
  lastTimed = 0;
  typing = '';
  const [name, ...args] = code.split(':');
  if (Object.hasOwn(commands, name)) return commands[name](...args);
}
function reorder(type, from, to) {
  const list = d[type];
  if (!list || from === to || to < 0 || to >= list.length) return;
  if (type === 'projects' && (!list[from].shown || !list[to].shown))
    return tell('Highlight a library project before moving it in the grid.');
  commit(() => move(list, from, to));
  render(true);
  tell('Order updated');
}
function wire() {
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && full) toggleFull(false);
  });
  document.addEventListener('click', (ev) => {
    const button = ev.target.closest('[data-do]');
    if (button) handler(button.dataset.do);
  });
  window.addEventListener('keydown', (ev) => {
    if (dialog.open || ev.isComposing) return;
    if (ev.key === 'Escape' && full) return toggleFull(false);
    if (separate) return;
    const mod = ev.ctrlKey || ev.metaKey,
      key = ev.key.toLowerCase();
    if (mod && key === 'enter') {
      ev.preventDefault();
      review();
      return;
    }
    if (ev.target.matches('input,textarea,select')) return;
    if (key === '?') handler('help');
    if (mod && (key === 'z' || key === 'y')) {
      ev.preventDefault();
      history(key === 'z' && !ev.shiftKey);
    }
  });
  if (separate) return;
  wireProjects({
    current,
    source,
    edit,
    commit,
    render,
    preview,
    feedback,
    tell,
    data,
    lang: () => lang,
    feature: promote,
    visibility,
    draft: () => d,
    controls,
  });
  wireFields();
  wireMedia();
  wireDivider();
}
function updateStoryStatus(k, value) {
  if (!story || section !== 'contrib') return;
  const link = edit.querySelector('[data-proof="' + k + '"]');
  if (link) updateEvidenceLink(link, value);
  const button = edit.querySelector('[data-do^="correct:"]');
  if (button) button.textContent = stories().storyState(story)[0];
}
function wireFields() {
  document.addEventListener(
    'input',
    (event) => {
      const x = event.target;
      lastTimed =
        x.hasAttribute('data-field') ||
        (x.dataset.projectField && x.dataset.projectField !== 'tech')
          ? performance.now()
          : 0;
      // Only measure the synchronous draft edit. Filters, dialogs and follow-up actions have their own lifecycle.
      const currentStamp = lastTimed;
      setTimeout(() => {
        if (lastTimed === currentStamp) lastTimed = 0;
      }, 0);
    },
    true,
  );
  edit.addEventListener('input', (ev) => {
    const x = ev.target;
    if (Object.hasOwn(filters, x.dataset.filter)) {
      filters[x.dataset.filter] = x.value;
      $('#results').innerHTML = stories().listResults();
      return;
    }
    const token = x.dataset.field;
    if (!token) return;
    const [k, l] = token.split(':');
    const switched = lang !== l || before;
    lang = l;
    commit(
      () => (fieldSource(k)[k === 'name' || proofKeys[k] ? k : l] = x.value),
      token,
    );
    if (switched) {
      header();
      controls();
    }
    if (k === 'name') {
      navigation();
      $('h1').textContent = current().name || 'Untitled';
    }
    updateStoryStatus(k, x.value);
    feedback();
    preview();
  });
  edit.addEventListener('focusout', () => (typing = ''));
  edit.addEventListener('focusin', (ev) => {
    const token = ev.target.dataset.field;
    if (!token) return;
    const [key, l] = token.split(':');
    if (lang !== l) {
      lang = l;
      header();
      feedback();
      preview();
    }
    if (section === 'profile') {
      const next = ['bio1', 'bio2', 'exploring'].includes(key) ? 'about' : 'profile';
      if ((stagedFocus || 'profile') !== next) {
        stagedFocus = next;
        preview(true);
      }
    }
  });
  edit.addEventListener('click', (ev) => {
    if (ev.target.matches('.search-field')) ev.target.querySelector('input').focus();
  });
}
function wireMedia() {
  edit.addEventListener('change', (ev) => {
    if (ev.target.id === 'pickCV') {
      const file = ev.target.files[0];
      $('#cv-file').textContent = file
        ? file.name +
          ' · ' +
          fmt(file.size) +
          ' · ' +
          (file.type === 'application/pdf'
            ? 'compare with ' + fmt(data.cv.bytes) + ' approved'
            : 'Choose a PDF for this comparison')
        : '';
      ev.target.value = '';
    }
    if (ev.target.id === 'file') {
      const files = [...ev.target.files];
      ev.target.value = '';
      upload(files);
    }
  });
  document.addEventListener('paste', (ev) => {
    const files = [...ev.clipboardData.files].filter((f) =>
      f.type.startsWith('image/'),
    );
    if (files.length && section === 'projects' && !dialog.open) {
      ev.preventDefault();
      upload(files);
    }
  });
  document.addEventListener('dragstart', (ev) => {
    const el = ev.target.closest('[data-drag]');
    if (!el) return;
    drag = el.dataset.drag.split(':');
    ev.dataTransfer.effectAllowed = 'move';
    ev.dataTransfer.setData('text/plain', el.dataset.drag);
  });
  const resetDrag = () => {
    document
      .querySelectorAll('.dropTarget')
      .forEach((x) => x.classList.remove('dropTarget'));
  };
  document.addEventListener('dragover', (ev) => {
    ev.preventDefault();
    resetDrag();
    const target = drag ? ev.target.closest('[data-drag]') : ev.target.closest('#drop');
    if (target) target.classList.add('dropTarget');
  });
  document.addEventListener('dragleave', resetDrag);
  document.addEventListener('dragend', () => {
    drag = null;
    resetDrag();
  });
  document.addEventListener('drop', (ev) => {
    ev.preventDefault();
    resetDrag();
    if (dialog.open) return;
    const target = ev.target.closest('[data-drag]')?.dataset.drag.split(':');
    if (drag && target && drag[0] === target[0]) reorder(drag[0], +drag[1], +target[1]);
    else if (section === 'projects' && ev.dataTransfer.files.length)
      upload([...ev.dataTransfer.files]);
    drag = null;
  });
}
function wireDivider() {
  const handle = $('#resize');
  function resize(w) {
    const parallel = app.classList.contains('parallel'),
      max = innerWidth - edit.getBoundingClientRect().left - 328;
    const val = Math.max(312, Math.min(max, w));
    app.style.setProperty(parallel ? '--translation-panel' : '--panel', val + 'px');
  }
  function semantics() {
    const val = edit.clientWidth;
    handle.setAttribute('aria-valuenow', Math.round((val * 100) / innerWidth));
    handle.setAttribute('aria-valuetext', val + ' pixels wide');
  }
  semantics();
  new ResizeObserver(semantics).observe(edit);
  handle.addEventListener('pointerdown', (ev) => {
    handle.setPointerCapture(ev.pointerId);
    app.classList.add('sizing');
  });
  handle.addEventListener('lostpointercapture', () => app.classList.remove('sizing'));
  handle.addEventListener('pointermove', (ev) => {
    if (handle.hasPointerCapture(ev.pointerId))
      resize(ev.clientX - edit.getBoundingClientRect().left);
  });
  handle.addEventListener('keydown', (ev) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(ev.key)) return;
    ev.preventDefault();
    resize(edit.clientWidth + (ev.key === 'ArrowRight' ? 24 : -24));
  });
  handle.addEventListener('dblclick', () =>
    app.style.removeProperty(
      app.classList.contains('parallel') ? '--translation-panel' : '--panel',
    ),
  );
}
// A new document requests a fresh ID. Late messages to the same popup
// WindowProxy before a reload cannot replace its current session.
const previewChannel = crypto.randomUUID();
function requestDraft() {
  opener?.postMessage(
    { kind: 'request', channel: previewChannel, version: data.built },
    location.origin,
  );
}
function refreshView() {
  if (!separate) return render(false);
  if (opener) return requestDraft();
  d = m.draft();
  remote = snapshot();
  preview(false);
}
async function reconcilePreview() {
  if (await acceptSnapshot()) refreshView();
}
function bindPopup() {
  let received = 0;
  let retry = '';
  let watch, handshake;
  const waiting = $('#waiting');
  function disconnected() {
    clearInterval(watch);
    clearTimeout(handshake);
    received = Number.POSITIVE_INFINITY;
    remote = null;
    display.dispose();
    waiting.hidden = false;
    waiting.textContent = 'Editor closed. Reopen the linked preview from Workbench.';
  }
  async function connectDraft(value) {
    waiting.hidden = false;
    waiting.textContent = 'Connecting to the current observation…';
    try {
      await acceptSnapshot();
    } catch {
      if (remote === value) waiting.textContent = 'Reload to reconnect the preview.';
      return false;
    }
    if (remote !== value) return false;
    if (data.built === value.version) return true;
    const mismatch = value.version + '/' + data.built;
    if (mismatch === retry) waiting.textContent = 'Refresh the Workbench to reconnect.';
    else {
      retry = mismatch;
      requestDraft();
    }
    return false;
  }
  async function receiveDraft({ kind, value, jump, sequence }) {
    if (kind === 'disconnect') return disconnected();
    if (kind === 'refresh-needed') {
      clearTimeout(handshake);
      waiting.hidden = false;
      waiting.textContent = 'Refresh Workbench data, then reopen this preview.';
      return;
    }
    if (
      kind !== 'draft' ||
      !Number.isSafeInteger(sequence) ||
      sequence <= received ||
      typeof value?.version !== 'string'
    )
      return;
    clearTimeout(handshake);
    received = sequence;
    remote = value;
    if (value.version !== data.built && !(await connectDraft(value))) return;
    if (remote !== value) return;
    retry = '';
    lang = value.lang;
    controls();
    preview(jump);
  }
  async function replyToPreview({ channel, version }) {
    connected = channel;
    try {
      if (version !== data.built && (await acceptSnapshot())) refreshView();
      else send(true);
    } catch (error) {
      if (connected !== channel || !popup || popup.closed) return;
      popup.postMessage({ kind: 'refresh-needed', channel }, location.origin);
      tell(
        error.name === 'Error'
          ? error.message
          : 'Refresh data before reopening the preview.',
      );
    }
  }
  window.addEventListener('message', (ev) => {
    if (ev.origin !== location.origin || !ev.source || !ev.data) return;
    if (separate && ev.source === opener && ev.data.channel === previewChannel)
      return receiveDraft(ev.data);
    if (
      !separate &&
      ev.source === popup &&
      ev.data.kind === 'request' &&
      typeof ev.data.channel === 'string'
    )
      return replyToPreview(ev.data);
  });
  if (separate) {
    // The browser initially copies the opening tab's storage into a linked window.
    if (opener) forget();
    app.classList.add('full');
    pick = false;
    controls();
    if (!opener) {
      remote = snapshot();
      preview(false);
      return;
    }
    $('#waiting').textContent = 'Connecting to Workbench…';
    handshake = setTimeout(() => {
      if (!received)
        waiting.textContent = 'Open the linked preview from Workbench to reconnect.';
    }, 18000);
    requestDraft();
    window.addEventListener('pageshow', (ev) => {
      if (ev.persisted) requestDraft();
    });
    window.addEventListener('pagehide', () => {
      remote = null;
    });
    watch = setInterval(() => {
      if (!opener || opener.closed) disconnected();
    }, 1500);
  } else
    window.addEventListener('pagehide', (ev) => {
      if (!ev.persisted && connected && popup && !popup.closed)
        popup.postMessage({ kind: 'disconnect', channel: connected }, location.origin);
    });
}
async function acceptSnapshot() {
  const sequence = ++snapshotSequence;
  const next = await readJson('/data.json');
  if (sequence !== snapshotSequence || next.built === data.built) return false;
  if (next.revision !== data.revision)
    throw Error('Portfolio sources changed. Keep a checkpoint and reload.');
  m = reconcile(m, createModel(next));
  Object.assign(data, next);
  generation++;
  return true;
}
async function boot() {
  [data, session] = await Promise.all(['/data.json', '/session.json'].map(readJson));
  m = createModel(data);
  d = m.draft();
  selected = (
    d.projects.find((p) => p.shown && p.variant === 'featured') ?? d.projects[0]
  )?.id;
  if (location.hash === '#media') tab = 'media';
  if (location.hash === '#order') section = 'order';
  if (location.hash === '#profile') section = 'profile';
  if (location.hash === '#cv') section = 'cv';
  if (location.hash === '#languages') tab = 'parallel';
  if (location.hash === '#story') {
    section = 'contrib';
    story = d.highlights[0] || '';
  }
  if (location.hash === '#contributions') section = 'contrib';
  if (location.hash === '#mobile') screen = 'mobile';
  if (location.hash === '#home' || separate) follow = false;

  if (location.hash === '#before') {
    before = true;
    section = 'contrib';
  }
  $('#loading').hidden = true;
  app.hidden = false;
  display = renderer(
    data,
    (g, id, key) => {
      if (!before) {
        pick = false;
        jump(g, id, key, lang, key === 'caption' && id === selected ? shot : 0, true);
      } else tell('Switch to Draft to edit');
    },
    status,
    () => {
      if (full) toggleFull(false);
    },
    (l) => {
      lang = l;
      if (!separate) render(false);
      else preview();
    },
    (ms) => {
      latency = ms;
      const n = $('#time');
      if (n) n.textContent = Math.round(ms) + ' ms';
    },
    reconcilePreview,
  );
  wire();
  bindPopup();
  if (!separate || !opener) {
    sync = syncControls({
      session,
      tell,
      accept: acceptSnapshot,
      refreshView,
      observation: () => data.built,
    });
  }
  if (!separate) {
    render(true);
    if (saved()) recovery();
    window.addEventListener('beforeunload', (event) => {
      if (!same(d, m.initial)) {
        event.preventDefault();
        event.returnValue = true;
      }
    });
  }
}
boot().catch(() => {
  $('#loading').hidden = false;
  app.hidden = true;
  $('#loading').textContent =
    'Snapshot unavailable. Check the local server and reload.';
});
