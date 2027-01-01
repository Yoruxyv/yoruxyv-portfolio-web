// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { e, icon } from './ui.js';
import {
  authorized,
  benchmark,
  empty,
  label,
  liveSlug,
  newSource,
  newNote,
  originalKey,
  peers,
  resolveTarget,
  safeHttps,
  same,
  setValue,
  validSlug,
  validateProject,
  valueAt,
} from './project-record.js';
export { resolveTarget } from './project-record.js';
const keyParts = (key) => key.split('.');
export const projectTabs = {
  links: 'Links & sources',
  tech: 'Technologies',
  details: 'Details & evidence',
  presentation: 'Presentation',
};
let focusTarget = '';
export function projectTab(key) {
  focusTarget = key || '';
  return projectSection(key);
}
function projectSection(key) {
  switch (key?.split('.')[0]) {
    case 'slug':
    case 'repoId':
    case 'sources':
      return 'links';
    case 'tech':
      return 'tech';
    case 'headline':
    case 'scope':
    case 'facts':
    case 'details':
    case 'notes':
      return 'details';
    case 'editorialId':
    case 'recentWork':
    case 'variant':
      return 'presentation';
    default:
      return '';
  }
}
const stateById = new Map();
function page(p) {
  if (!stateById.has(p.id))
    stateById.set(p.id, {
      search: '',
      all: false,
      open: new Set(['sources.0', 'notes.0', 'details.0']),
      unlock: new Set(),
    });
  return stateById.get(p.id);
}
const partName = {
  sources: 'source',
  details: 'project note',
  notes: 'technical note',
  tech: 'technology',
};
const evidenceNames = {
  report: 'Experiment report',
  observations: 'Raw batch observations',
  summaries: 'Configuration summaries',
  hardware: 'Hardware records',
  protocol: 'Experiment protocol',
};
const join = (xs, fn) => xs.map(fn).join('');
const inputLang = (l) => (l === 'zh' ? 'zh-Hans' : l);
const action = (a, text, cls = 'secondary', extra = '') =>
  `<button type="button" data-project-action="${e(a)}" class="${cls}" ${extra}>${text}</button>`;
function ib(a, name, shape, disabled = false, cls = '') {
  return action(
    a,
    icon(shape),
    'ib ' + cls,
    `title="${e(name)}" aria-label="${e(name)}" ${disabled ? 'disabled' : ''}`,
  );
}
const ex = (href, text) =>
  href
    ? `<a href="${e(href)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${e(text)}${icon('external')}</a>`
    : '';
const note = (s) => `<p class="muted">${s}</p>`;
const localized = (key) =>
  /^(headline|scope|notes\.|details\.|facts\.)/.test(key) ||
  /^sources\.\d+\.(label|detail)$/.test(key);
const pathFor = (key, l) => (localized(key) ? key + '.' + l : key);
function read(p, key, l) {
  return valueAt(p, pathFor(key, l)) ?? '';
}
function write(p, key, l, val) {
  setValue(p, pathFor(key, l), val);
}
function field(p, base, l, key, title, kind = 'text') {
  const id = key + ':' + l,
    value = read(p, key, l),
    old = read(base, originalKey(p, key), l);
  const locked =
    ['repoId', 'editorialId'].includes(key) && base && !page(p).unlock.has(key);
  const attrs = `id="${id}" data-project-field="${key}" aria-describedby="issue-${id}" ${localized(key) ? 'lang="' + inputLang(l) + '"' : ''} ${locked ? 'readonly' : ''}${key === 'repoId' ? ' inputmode="numeric"' : ''}`;
  const control =
    kind === 'textarea'
      ? `<textarea ${attrs} rows="3" maxlength="2600">${e(value)}</textarea>`
      : `<input type="${kind}" ${attrs} value="${e(value)}" maxlength="${kind === 'url' ? 2048 : 180}" autocomplete="off" spellcheck="${localized(key)}" ${kind === 'url' ? 'placeholder="https://…"' : ''}>`;
  return `<div class="field" data-project-box="${key}"><div class="row">
    <label for="${id}">${e(title)}</label><span class="space"></span>
    ${localized(key) ? `<small>${l.toUpperCase()}</small>` : ''}
    ${locked ? action('unlock:' + key, 'Edit', 'link') : ''}
    ${ib('reset:' + key, 'Reset ' + title, 'undo', value === old, 'reset')}
    </div>${control}<span class="hint" id="issue-${id}"></span></div>`;
}
function moves(group, i, n) {
  const what = partName[group] + ' ' + (i + 1);
  return `<span class="movers">${ib('move:' + group + ':' + i + ':-1', 'Move ' + what + ' earlier', 'up', !i)}
    ${ib('move:' + group + ':' + i + ':1', 'Move ' + what + ' later', 'down', i === n - 1)}</span>
    ${ib('remove:' + group + ':' + i, 'Remove ' + what, 'trash', n === 1)}`;
}
function toolbar(p, base, group, title) {
  const sameList =
    same(p[group], base?.[group]) && same(p.rowKeys[group], base?.rowKeys[group]);
  return `<div class="row pr-head"><h2>${title} <small>${p[group].length}</small></h2><span class="space"></span>
   ${base ? ib('listReset:' + group, 'Reset ' + title.toLowerCase(), 'undo', sameList) : ''}
   ${group === 'tech' ? '' : action('append:' + group, icon('plus') + ' Add ' + (group === 'sources' ? 'source' : 'note'), 'secondary')} </div>`;
}
function rowHeading(p, group, i, l) {
  const row = p[group][i];
  const v = group === 'sources' ? row.label : group === 'notes' ? row.heading : row;
  return v?.[l] || v?.en || 'New ' + partName[group];
}
function entry(p, base, group, i, l, body) {
  const key = group + '.' + i,
    open = page(p).open.has(key);
  return `<details class="pr-entry" data-project-row="${key}" ${open ? 'open' : ''}>
  <summary><span class="pr-idx">${String(i + 1).padStart(2, '0')}</span>
    <span class="pr-label" lang="${inputLang(l)}">${e(rowHeading(p, group, i, l))}</span><span class="pr-state"></span>
  </summary><div class="pr-body">${body}
  <div class="row pr-move"><small>${partName[group]} ${i + 1} of ${p[group].length}</small><span class="space"></span>
    ${moves(group, i, p[group].length)}</div></div></details>`;
}
function destination(p, target, data, i) {
  const href = resolveTarget(p, target, data);
  if (!href) return '<small class="bad">No valid destination yet</small>';
  return `<div class="pr-url"><span>${e(href)}</span>
    <div class="row">${ex(href, 'Open')}${action('copy:' + i, 'Copy URL', 'link')}</div></div>`;
}
function reference(p, base, i, l, data) {
  const s = p.sources[i],
    key = 'sources.' + i;
  const refs = data.benchmark?.sourceUrls || {};
  const choices = [
    ['repository', 'GitHub repository'],
    ['url', 'Website, demo or documentation'],
  ];
  if (benchmark(p, data))
    for (const name of Object.keys(refs))
      choices.push([name, 'Benchmark · ' + (evidenceNames[name] || name)]);
  const choice = choices.find(([name]) => name === s.target)?.[0] || 'url';
  const locked = choice !== 'url',
    target = key + '.target',
    id = target + ':' + l;
  const initial = read(base, originalKey(p, target), l);
  const selector = `<div class="field" ${locked ? 'data-project-box="' + target + '"' : ''}><div class="row">
    <label for="${locked ? id : id + '-type'}">Destination type</label><span class="space"></span>${locked ? ib('reset:' + target, 'Reset destination', 'undo', initial === s.target, 'reset') : ''}
    </div><select data-project-choice="${i}" id="${locked ? id : id + '-type'}" ${locked ? 'aria-describedby="issue-' + id + '"' : ''}>
    ${join(choices, ([name, txt]) => `<option value="${e(name)}" ${name === choice ? 'selected' : ''}>${e(txt)}</option>`)}</select>
    ${locked ? `<span class="hint" id="issue-${id}"></span>` : ''}</div>`;
  const mode = locked
    ? note(
        choice === 'repository'
          ? 'Follows the resolved repository above.'
          : 'Pinned by the recorded benchmark. Changing the selection leaves the record intact.',
      )
    : field(p, base, l, target, 'Destination URL', 'url');
  return entry(
    p,
    base,
    'sources',
    i,
    l,
    field(p, base, l, key + '.label', 'Link label') +
      selector +
      mode +
      `<div data-project-dest="${i}">${destination(p, s.target, data, i)}</div>` +
      field(p, base, l, key + '.detail', 'Purpose and context', 'textarea'),
  );
}
function liveHint(p, data) {
  if (benchmark(p, data) && !authorized(p, data))
    return 'Restore the approved identity to reconnect historical evidence.';
  const observed = liveSlug(p, data);
  if (!observed)
    return 'No matching observation. A valid catalog name is the offline fallback.';
  if (observed !== p.slug)
    return 'The synchronized name takes precedence for this ID. Check your catalog name before a new observation.';
  return 'Verified repository ID and name match the snapshot.';
}
function links(p, base, l, data) {
  return `<h2>Repository</h2>
    ${note('View project opens the built-in detail dialog. View repository follows this GitHub identity.')}
    ${field(p, base, l, 'slug', 'Owner / repository')}
    ${field(p, base, l, 'repoId', 'GitHub repository ID')}
    <div data-project-dest="repo">${destination(p, 'repository', data, 'repo')}</div>
    <small class="pr-live">${liveHint(p, data)}</small>
    <details class="pr-info"><summary>What changes with repository identity?</summary>
    ${note('Sync checks the public repository ID and owner. Changing either can invalidate current activity, approvals and evidence. Review screenshot rights and linked commits separately. A rename can change the live destination while keeping the ID.')}
    <span class="pr-fallback">${validSlug(p.slug) ? ex('https://github.com/' + p.slug, 'Inspect catalog fallback') : ''}</span>
    </details>
    ${toolbar(p, base, 'sources', 'Sources')}
    ${note('Listed under View project → Sources. Link a document, demonstration or website here. Separate buttons on the card would need a site change.')}
    ${join(p.sources, (_, i) => reference(p, base, i, l, data))}
    ${benchmarkEvidence(p, data)}`;
}
function benchmarkEvidence(p, data) {
  if (!benchmark(p, data)) return '';
  const b = data.benchmark || {};
  return `<details class="pr-info"><summary>Recorded benchmark · read only</summary>
   ${note('Tachyron’s results belong to a specific run. Source labels are editable. The measurements, commits and pinned destinations remain unchanged.')}
   <dl><dt>Date</dt><dd>${e(b.reportDate || 'Unavailable')}</dd><dt>Execution commit</dt><dd>${e(b.executionCommit || 'Unavailable')}</dd><dt>Evidence commit</dt><dd>${e(b.evidenceCommit || 'Unavailable')}</dd></dl>
   <div class="pr-refs">${join(Object.keys(b.sourceUrls || {}), (k) => ex(safeHttps(b.sourceUrls[k]), evidenceNames[k] || k))}</div>
   </details>`;
}
function writing(p, base, l, data) {
  return `<h2>On the project card</h2>
    ${field(p, base, l, 'facts.0', 'Engineering focus', 'textarea')}
    ${field(p, base, l, 'facts.1', 'Validation and scope', 'textarea')}
    ${toolbar(p, base, 'details', 'Project notes')}
    ${note('Visitors expand More project notes on the card.')}
    ${join(p.details, (_, i) => entry(p, base, 'details', i, l, field(p, base, l, 'details.' + i, 'Project note ' + (i + 1), 'textarea')))}
    <h2 class="pr-divider">Inside View project</h2>
    ${field(p, base, l, 'headline', 'Headline', 'textarea')}
    ${note('The introduction reuses the description on the card.')}
    ${toolbar(p, base, 'notes', 'Technical notes')}
    ${join(p.notes, (_, i) => entry(p, base, 'notes', i, l, field(p, base, l, 'notes.' + i + '.heading', 'Heading') + field(p, base, l, 'notes.' + i + '.text', 'Explanation', 'textarea')))}
    ${field(p, base, l, 'scope', 'Sources · scope', 'textarea')}
    ${benchmark(p, data) ? note('This card displays its recorded experiment details in place of the scope paragraph. The field still belongs to the catalog.') + benchmarkEvidence(p, data) : note('This paragraph appears beneath the list of sources.')}
    `;
}
function presentation(p, base, l) {
  return `<h2>Visibility and layout</h2>
    <div class="pr-setting"><div><b>Highlighted</b><small>Show this card in the project grid.</small></div>
    ${action('shown', p.shown ? 'Visible' : 'Hidden', 'secondary', `aria-pressed="${p.shown}" aria-label="${p.shown ? 'Visible' : 'Hidden'} · Highlight project"`)}</div>
    <div class="field"><div class="row"><label for="variant:${l}">Card layout</label><span class="space"></span>${base ? ib('variantReset', 'Reset layout', 'undo', base.variant === p.variant, 'reset') : ''}</div>
    <select data-project-variant id="variant:${l}">${join(
      [
        ['standard', 'Standard'],
        ['featured', 'Featured · wide'],
        ['portrait', 'Portrait · mobile screenshot'],
      ],
      ([k, label]) =>
        `<option value="${k}" ${p.variant === k ? 'selected' : ''}>${label}</option>`,
    )}</select></div>
    ${note('Choosing Featured moves this card to the front. You can keep the current flagship in the grid or remove its highlight.')}
    <div class="pr-setting"><div><b>Recent Work</b><small>Include eligible merged pull requests in the activity feed.</small></div>
    ${action('recentWork', p.recentWork ? 'Included' : 'Excluded', 'secondary', `id="recentWork:${l}" aria-pressed="${p.recentWork}" aria-label="${p.recentWork ? 'Included' : 'Excluded'} · Recent Work"`)}</div>
    ${note('Excluding a project hides its observed merges in Live. A fresh sync is needed to find new eligible merges.')}
    <h2 class="pr-divider">Project identity</h2>
    ${field(p, base, l, 'editorialId', 'Editorial identifier')}
    ${note('Renaming changes public anchors and may affect translated keys, references and tests. Review records the proposal. Preview keeps its existing anchors.')}
    <p class="muted">Change the name under Overview and the GitHub identity under Links &amp; sources.</p>
    `;
}

function techName(s, data) {
  return data.tech.find((t) => label(t) === label(s));
}
function techMark(name, data) {
  const value = techName(name, data);
  if (!value || value === 'Dart' || value === 'Flutter') return '';
  const slug = data.techSlugs[value];
  return slug
    ? `<img src="/media/technologies.svg#${e(slug)}" width="16" height="16" alt="">`
    : '';
}
function techMatches(p, data) {
  const view = page(p),
    search = label(view.search),
    used = p.tech.map(label);
  const list = data.tech.filter(
    (t) => !used.includes(label(t)) && label(t).includes(search),
  );
  const existing = techName(search, data),
    custom = search && !existing && !used.includes(search);
  const add = custom
    ? `<div class="pr-custom">${action('customTech', icon('plus') + ' Add “' + e(view.search.trim()) + '” as text', 'secondary', /[<>{}]/.test(search) ? 'disabled' : '')}</div>`
    : '';
  return `<div class="pr-options">${join(view.all ? list : list.slice(0, 12), (t) =>
    action(
      'addTech:' + t,
      techMark(t, data) + e(t),
      'secondary',
      'aria-label="Add ' + e(t) + '"',
    ),
  )}
    ${list.length > 12 ? action('moreTech', view.all ? 'Show fewer' : 'Show all ' + list.length, 'link') : ''}
   </div>${add}${!list.length && !custom ? note('Already in this project.') : ''}`;
}
function technology(p, base, l, data) {
  return `${toolbar(p, base, 'tech', 'Technology row')}
    <div class="pr-chosen">${join(
      p.tech,
      (t, i) => `<div class="row"><b>${techMark(t, data)}${e(t)}
    ${techName(t, data) ? '' : '<small>Text in this preview</small>'}</b><span class="space"></span>${moves('tech', i, p.tech.length)}</div>`,
    )}</div>
    <div class="field"><label for="tech:${l}">Add a technology</label>
    <div class="search-field">${icon('search')}<input type="search" autocomplete="off" id="tech:${l}" data-project-field="tech" aria-controls="technologies" placeholder="Search or add a name" maxlength="70" value="${e(page(p).search)}"></div></div>
    <div id="technologies" class="pr-matches" role="group" aria-label="Suggested technologies">${techMatches(p, data)}</div>
    ${note('Choose a label to use its matching icon. The preview includes ' + data.tech.length + ' choices. Other labels appear as text here. The site also checks its full icon library when built.')}
    ${p.tech.some((t) => ['Flutter', 'Dart'].includes(techName(t, data))) ? note('Flutter and Dart use their official marks with the required SDK labels and trademark notices.') : ''}`;
}
function markOpen(p, key) {
  const [group, idx] = keyParts(key);
  if (['notes', 'sources', 'details'].includes(group) && idx !== undefined)
    page(p).open.add(group + '.' + idx);
}
let draftRead;
export function projectPaneExtra(p, base, tab, l, data) {
  if (focusTarget) markOpen(p, focusTarget);
  focusTarget = '';
  const pane = { links, tech: technology, details: writing, presentation }[tab];
  if (!pane) return '';
  const issues = validateProject(
    p,
    base,
    data,
    peers(p, draftRead?.().projects || [], data),
  );
  return `<section class="pr-pane" data-project-section="${tab}" aria-label="${e(projectTabs[tab])}">${pane(p, base, l, data)}
    <div class="pr-feedback" role="status">${problemText(issues, tab, l)}</div></section>`;
}
function problemText(issues, tab, l) {
  const relevant = issues.filter((i) => projectSection(i.target.key) === tab);
  const missing = relevant.filter(
    (i) => i.level === 'block' && i.target.lang && i.target.lang !== l,
  );
  return missing.length
    ? `<p class="note">${missing.length} translation issue${missing.length === 1 ? '' : 's'} in other languages. Open Review to jump to each field.</p>`
    : '';
}
function updateDestinations(panel, p, data) {
  for (const node of panel.querySelectorAll('[data-project-dest]')) {
    const k = node.dataset.projectDest;
    const target = k === 'repo' ? 'repository' : p.sources[+k].target;
    const href = resolveTarget(p, target, data);
    if ((node.querySelector('a')?.href || '') !== href)
      node.innerHTML = destination(p, target, data, k);
  }
  const live = panel.querySelector('.pr-live');
  if (!live) return;
  live.textContent = liveHint(p, data);
  const fallback = panel.querySelector('.pr-fallback');
  if (fallback)
    fallback.innerHTML = validSlug(p.slug)
      ? ex('https://github.com/' + p.slug, 'Inspect catalog fallback')
      : '';
}
function updateFeedback(edit, p, base, l, data) {
  const panel = edit.querySelector('.pr-pane');
  if (!panel) return;
  const issues = validateProject(
    p,
    base,
    data,
    peers(p, draftRead?.().projects || [], data),
  );
  for (const box of panel.querySelectorAll('[data-project-box]')) {
    const key = box.dataset.projectBox;
    const v = read(p, key, l),
      old = read(base, originalKey(p, key), l);
    const issue = issues.find(
      (i) => i.target.key === key && (!i.target.lang || i.target.lang === l),
    );
    const input = box.querySelector('input,textarea,select');
    const hint = box.querySelector('.hint');
    input.setAttribute('aria-invalid', String(issue?.level === 'block'));
    hint.textContent = issue
      ? issue.message.slice((p.name || 'New project').length + 3)
      : '';
    hint.className = 'hint ' + (issue?.level === 'block' ? 'bad' : 'gold');
    box.querySelector('.reset').disabled = v === old;
  }
  for (const row of panel.querySelectorAll('[data-project-row]')) {
    const key = row.dataset.projectRow,
      [group, i] = keyParts(key);
    row.querySelector('.pr-label').textContent = rowHeading(p, group, +i, l);
    const problems = issues.filter(
      (r) => r.target.key === key || r.target.key.startsWith(key + '.'),
    );
    const state = row.querySelector('.pr-state');
    const errors = problems.filter((r) => r.level === 'block');
    state.textContent = errors.length ? 'Check' : problems.length ? 'Review' : '';
    state.classList.toggle('bad', errors.length > 0);
  }
  updateDestinations(panel, p, data);
  for (const b of panel.querySelectorAll('[data-project-action^="listReset:"]')) {
    const group = b.dataset.projectAction.split(':')[1];
    b.disabled =
      same(p[group], base?.[group]) && same(p.rowKeys[group], base?.rowKeys[group]);
  }
  const msg = panel.querySelector('.pr-feedback'),
    html = problemText(issues, panel.dataset.projectSection, l);
  if (msg.innerHTML !== html) msg.innerHTML = html;
}
function confirmEdit(button, msg, yes, actionNow) {
  const panel = button.closest('.pr-pane');
  panel.querySelector('.pr-confirm')?.remove();
  const prompt = document.createElement('div');
  prompt.className = 'pr-confirm';
  prompt.role = 'group';
  prompt.setAttribute('aria-label', msg);
  prompt.innerHTML = `<p>${e(msg)}</p><div class="row"><button type="button" class="secondary">Cancel</button><button type="button" class="danger">${e(yes)}</button></div>`;
  const [cancel, ok] = prompt.querySelectorAll('button');
  cancel.onclick = () => {
    prompt.remove();
    button.focus();
  };
  ok.onclick = () => {
    prompt.remove();
    actionNow();
  };
  prompt.onkeydown = (ev) => {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      cancel.click();
    }
  };
  button.closest('.pr-move,.pr-head,.pr-chosen>.row,.field,.pr-setting')?.after(prompt);
  cancel.focus();
}

export function wireProjects({
  current,
  source,
  edit,
  commit,
  render,
  preview,
  feedback,
  tell,
  data,
  lang,
  feature,
  visibility,
  draft,
  controls,
}) {
  draftRead = draft;
  const update = () => {
    if (edit.querySelector('.pr-pane') && current())
      updateFeedback(edit, current(), source(), lang(), data);
  };
  new MutationObserver(update).observe(edit, { childList: true });
  const focus = (key) => {
    const target = document.getElementById(key + ':' + lang());
    if (target) {
      const row = target.closest('details');
      if (row) row.open = true;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'nearest' });
    }
  };
  const refresh = (key) => {
    const p = current();
    if (key) markOpen(p, key);
    render();
    if (key) focus(key);
  };
  const addTech = (name) => {
    const p = current();
    if (p.tech.length >= 32) return tell('Keep at most 32 technologies in a draft.');
    const title = name?.trim();
    if (!title || /[<>{}]/.test(title) || title.length > 70)
      return tell('Enter a short plain-text label.');
    if (p.tech.some((t) => label(t) === label(techName(title, data) || title)))
      return tell('Already on the card.');
    commit(() => p.tech.push(techName(title, data) || title));
    page(p).search = '';
    page(p).all = false;
    refresh('tech');
    tell('Technology added');
  };
  function variant(value) {
    const p = current();
    if (p.variant === value) return;
    if (value === 'featured') {
      edit.querySelector('[data-project-variant]').value = p.variant;
      return feature();
    }
    commit(() => {
      p.variant = value;
    });
    refresh('variant');
  }
  edit.addEventListener(
    'toggle',
    (ev) => {
      const key = ev.target.dataset.projectRow;
      if (!key || !current() || !ev.target.isConnected) return;
      const { open } = page(current());
      if (ev.target.open) open.add(key);
      else open.delete(key);
    },
    true,
  );
  edit.addEventListener('keydown', (ev) => {
    if (ev.isComposing || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const field = edit.querySelector('[data-project-field="tech"]');
    if (!field) return;
    const items = [...edit.querySelectorAll('.pr-matches button:not(:disabled)')];
    const index = items.indexOf(ev.target);
    if (index < 0 && ev.target !== field) return;
    if (
      ev.key === 'ArrowDown' ||
      ev.key === 'ArrowUp' ||
      (ev.key === 'Escape' && index >= 0)
    ) {
      ev.preventDefault();
      const next =
        ev.key === 'Escape'
          ? field
          : items[index + (ev.key === 'ArrowDown' ? 1 : -1)] || field;
      next.focus();
      return;
    }
    if (ev.key !== 'Enter' || ev.target !== field) return;
    ev.preventDefault();
    const search = page(current()).search.trim();
    if (
      search &&
      !techName(search, data) &&
      items[0]?.dataset.projectAction?.startsWith('addTech:')
    )
      items[0].click();
    else if (search) addTech(search);
  });
  edit.addEventListener('input', (ev) => {
    const x = ev.target,
      key = x.dataset.projectField;
    if (!key) return;
    const p = current();
    if (key === 'tech') {
      page(p).search = x.value;
      page(p).all = false;
      edit.querySelector('.pr-matches').innerHTML = techMatches(p, data);
      return;
    }
    if (x.readOnly || !projectSection(key)) return;
    commit(
      () => write(p, key, lang(), x.value),
      'project:' + p.id + ':' + key + ':' + lang(),
    );
    feedback();
    update();
    controls?.();
    preview();
  });
  edit.addEventListener('change', (ev) => {
    const x = ev.target;
    if (x.hasAttribute('data-project-variant')) return variant(x.value);
    if (!x.hasAttribute('data-project-choice')) return;
    const p = current(),
      i = Number(x.dataset.projectChoice);
    commit(() => (p.sources[i].target = x.value === 'url' ? '' : x.value));
    refresh('sources.' + i + '.target');
  });
  edit.addEventListener('click', (ev) => {
    const button = ev.target.closest('[data-project-action]');
    if (!button) return;
    const [op, arg, a, b] = button.dataset.projectAction.split(':');
    const p = current(),
      base = source(),
      view = page(p),
      l = lang();
    const group = arg,
      i = +a;
    const jumpRow = (idx) => {
      if (group === 'tech') return refresh('tech');
      refresh(
        group +
          '.' +
          idx +
          (group === 'sources' ? '.label' : group === 'notes' ? '.heading' : ''),
      );
    };
    switch (op) {
      case 'copy': {
        const href = resolveTarget(
          p,
          arg === 'repo' ? 'repository' : p.sources[+arg].target,
          data,
        );
        if (!href) return tell('Correct the destination first.');
        const manual = () => {
          if (!button.isConnected) return;
          const node = button.closest('.pr-url').querySelector('span');
          const selection = getSelection();
          selection.removeAllRanges();
          selection.selectAllChildren(node);
          tell('Address selected. Use your copy shortcut.');
        };
        if (!navigator.clipboard?.writeText) return manual();
        return navigator.clipboard
          .writeText(href)
          .then(() => tell('URL copied'), manual);
      }
      case 'moreTech':
        view.all = !view.all;
        edit.querySelector('.pr-matches').innerHTML = techMatches(p, data);
        return focus('tech');
      case 'addTech':
        return addTech(button.dataset.projectAction.slice('addTech:'.length));
      case 'customTech':
        return addTech(view.search);
      case 'shown': {
        const toggle = () => {
          visibility(p);
          render(true);
        };
        if (p.shown)
          return confirmEdit(
            button,
            'Hide this card? Keep its content and Recent Work setting.',
            'Hide card',
            toggle,
          );
        return toggle();
      }
      case 'recentWork':
        commit(() => (p.recentWork = !p.recentWork));
        return refresh('recentWork');
      case 'variantReset':
        return variant(base.variant);
      case 'unlock':
        return confirmEdit(
          button,
          arg === 'repoId'
            ? 'Change the numeric identity? This requires a new observation and evidence review.'
            : 'Propose a rename? References and translations need a separate migration review.',
          'Allow edit',
          () => {
            view.unlock.add(arg);
            refresh(arg);
          },
        );
      case 'reset': {
        const old = read(base, originalKey(p, arg), l);
        commit(() => write(p, arg, l, old));
        return refresh(arg);
      }
      case 'listReset':
        return confirmEdit(
          button,
          'Restore this list in every language, including its original order?',
          'Restore list',
          () => {
            commit(() => {
              p[group] = structuredClone(base[group]);
              if (group !== 'tech') p.rowKeys[group] = [...base.rowKeys[group]];
            });
            jumpRow(0);
          },
        );
      case 'append': {
        if (p[group].length >= 32)
          return tell('Keep at most 32 entries in a draft list.');
        const next =
          group === 'notes' ? newNote() : group === 'sources' ? newSource() : empty();
        commit(() => {
          p[group].push(next);
          p.rowKeys[group].push(
            Math.max((base?.[group].length || 0) - 1, ...p.rowKeys[group]) + 1,
          );
        });
        return jumpRow(p[group].length - 1);
      }
      case 'remove':
        if (p[group].length === 1)
          return tell('Keep at least one ' + partName[group] + '.');
        return confirmEdit(
          button,
          group === 'tech'
            ? 'Remove ' + p.tech[i] + ' from the card?'
            : 'Remove this ' + partName[group] + ' in all languages?',
          'Remove',
          () => {
            commit(() => {
              p[group].splice(i, 1);
              p.rowKeys[group]?.splice(i, 1);
            });
            jumpRow(Math.min(i, p[group].length - 1));
          },
        );
      case 'move': {
        const to = i + Number(b);
        if (to < 0 || to >= p[group].length) return;
        commit(() => {
          for (const rows of [p[group], p.rowKeys[group]])
            if (rows) rows.splice(to, 0, ...rows.splice(i, 1));
        });
        if (group === 'tech') {
          render();
          const which = to === 0 ? 1 : to === p.tech.length - 1 ? -1 : Number(b);
          edit
            .querySelector('[data-project-action="move:tech:' + to + ':' + which + '"]')
            ?.focus();
          return;
        }
        view.open.delete(group + '.' + i);
        return jumpRow(to);
      }
    }
  });
}
