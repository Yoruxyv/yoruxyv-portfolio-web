// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
const rowIndex = (card) =>
  Object.fromEntries(
    ['details', 'notes', 'sources'].map((k) => [k, card[k].map((_, i) => i)]),
  );
const locales = ['en', 'id', 'zh'];
export const empty = () => ({ en: '', id: '', zh: '' });
export const newSource = () => ({ label: empty(), target: '', detail: empty() });
export const newNote = () => ({ heading: empty(), text: empty() });
export function projectExtras(x, localized) {
  const c = x.card;
  return {
    rowKeys: rowIndex(c),
    editorialId: x.id,
    repoId: String(x.repository.id),
    recentWork: x.recentWork,
    tech: [...c.tech],
    headline: localized(c.headline),
    scope: localized(c.scope),
    facts: c.facts.map((s) => localized(s)),
    details: c.details.map((s) => localized(s)),
    notes: c.notes.map(({ heading, text }) => ({
      heading: localized(heading),
      text: localized(text),
    })),
    sources: c.sources.map(({ target, label, detail }) => ({
      target,
      label: localized(label),
      detail: localized(detail),
    })),
  };
}
export const validSlug = (s) =>
  typeof s === 'string' && /^[a-zA-Z0-9-]+\/(?!\.{1,2}$)[\w.-]+$/.test(s);
const validId = (s) => /^[1-9]\d*$/.test(s) && Number.isSafeInteger(Number(s));
export function liveSlug(p, data) {
  return validId(p.repoId)
    ? data.profileLive?.repositories?.find((r) => r.id === Number(p.repoId))?.slug
    : null;
}
function fixed(p, data) {
  return data.projects.projects.find((x) => x.id === p.id);
}
export const benchmark = (p, data) =>
  fixed(p, data)?.card?.evidence === 'tachyron-cross-device';
export function authorized(p, data) {
  return (
    benchmark(p, data) &&
    String(fixed(p, data).repository.id) === p.repoId &&
    label(fixed(p, data).repository.slug.split('/')[0]) === label(p.slug.split('/')[0])
  );
}
export function safeHttps(value) {
  if (
    typeof value !== 'string' ||
    !/^https:\/\/[^/?#\\\s]+/i.test(value) ||
    [...value].some((char) => char.charCodeAt(0) < 32) ||
    /[\u0020\u007f\\<>"\u202a-\u202e\u2066-\u2069]/.test(value) ||
    /%(?![a-f0-9]{2})/i.test(value)
  )
    return '';
  try {
    const u = new URL(value);
    if (
      u.protocol !== 'https:' ||
      !u.hostname ||
      u.username ||
      u.password ||
      value.split('/')[2].includes('@') ||
      u.hostname.split('.').some((v) => !v)
    )
      return '';
    return u.href;
  } catch {
    return '';
  }
}
export function resolveTarget(p, target, data) {
  if (target === 'repository') {
    // A proposal to change the owner must not re-attribute recorded measurements.
    if (benchmark(p, data) && !authorized(p, data)) return '';
    const slug = liveSlug(p, data) ?? p.slug;
    return validSlug(slug) ? 'https://github.com/' + slug : '';
  }
  const refs = data.benchmark?.sourceUrls || {};
  if (Object.hasOwn(refs, target))
    return authorized(p, data) ? safeHttps(refs[target]) : '';
  return safeHttps(target);
}

export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const label = (s) => s.trim().toLowerCase();
const keyParts = (key) => key.split('.');
export const valueAt = (o, key) => keyParts(key).reduce((v, k) => v?.[k], o);
export function setValue(o, key, value) {
  const a = keyParts(key);
  const last = a.pop();
  a.reduce((v, k) => v[k], o)[last] = value;
}
export function originalKey(p, key) {
  const [group, idx, ...rest] = keyParts(key);
  if (!Object.hasOwn(p.rowKeys, group) || idx === undefined) return key;
  return [group, p.rowKeys[group][idx], ...rest].join('.');
}
const localEntries = (p) => [
  ['headline', 'Headline'],
  ['scope', 'Scope'],
  ['facts.0', 'Engineering focus'],
  ['facts.1', 'Validation and scope'],
  ...p.details.map((_, i) => ['details.' + i, 'Project note ' + (i + 1)]),
  ...p.notes.flatMap((_, i) => [
    ['notes.' + i + '.heading', 'Heading ' + (i + 1)],
    ['notes.' + i + '.text', 'Technical note ' + (i + 1)],
  ]),
  ...p.sources.flatMap((_, i) => [
    ['sources.' + i + '.label', 'Source label ' + (i + 1)],
    ['sources.' + i + '.detail', 'Source purpose ' + (i + 1)],
  ]),
];
function normalized(url) {
  if (!url) return '';
  const u = new URL(url);
  if (u.hostname === 'github.com') {
    const parts = u.pathname.split('/');
    if (parts.length > 2) {
      parts[1] = parts[1].toLowerCase();
      parts[2] = parts[2].toLowerCase();
      u.pathname = parts.join('/');
    }
  }
  return u.href.replace(/\/$/, '');
}
function checkProjectText(p, base, key, name, issue) {
  const values = valueAt(p, key);
  const original = valueAt(base, originalKey(p, key));
  for (const lang of locales) {
    const prefix = name + ' / ' + lang.toUpperCase();
    const value = values[lang];
    if (!value?.trim()) {
      issue(key, prefix + ' is empty', 'block', lang);
      continue;
    }
    if (/[<>{}]/.test(value)) {
      issue(key, prefix + ' needs plain text', 'block', lang);
      continue;
    }
    if (
      lang !== 'en' &&
      original &&
      original.en !== values.en &&
      value === original[lang]
    )
      issue(key, prefix + ' needs review after the English edit', 'review', lang);
  }
}

function checkRepositorySlug(p, data, others, issue) {
  if (!validSlug(p.slug))
    return issue('slug', 'Use just owner/repository, without the website address.');
  if (others.some((x) => label(x.slug) === label(p.slug)))
    return issue('slug', 'This repository is already in the catalog.');
  const observed = liveSlug(p, data);
  if (!observed || label(observed) === label(p.slug)) return;
  if (label(observed.split('/')[0]) !== label(p.slug.split('/')[0]))
    return issue(
      'slug',
      'The synchronized owner differs from this owner. Verify the ID and destination.',
    );
  issue(
    'slug',
    'The synchronized repository name takes precedence. Review both destinations.',
    'review',
  );
}

function checkEditorialId(p, base, others, issue) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.editorialId))
    return issue('editorialId', 'Use lowercase letters, digits and single hyphens.');
  if (others.some((x) => x.editorialId === p.editorialId))
    return issue('editorialId', 'This project identifier is already used.');
  if (base && base.editorialId !== p.editorialId)
    issue(
      'editorialId',
      'Rename requires link, translation and test migration. Preview keeps the existing anchors.',
      'review',
    );
}

function checkRepositoryIdentity(p, base, data, others, issue) {
  if (!validId(p.repoId))
    issue('repoId', 'Provide a positive numeric GitHub repository ID.');
  else if (others.some((x) => x.repoId === p.repoId))
    issue('repoId', 'This repository ID is already in the catalog.');
  checkRepositorySlug(p, data, others, issue);
  if (benchmark(p, data) && !authorized(p, data))
    issue(
      'repoId',
      'These measurements belong to Tachyron. Restore the approved identity to use them.',
    );
  if (base && (base.repoId !== p.repoId || base.slug !== p.slug))
    issue(
      base.repoId !== p.repoId ? 'repoId' : 'slug',
      'Verify identity, source links and screenshot ownership before syncing.',
      'review',
    );
  if (base && base.recentWork !== p.recentWork)
    issue(
      'recentWork',
      'Recheck GitHub observations before changing Recent Work eligibility.',
      'review',
    );
}

function targetError(target, data) {
  if (target === 'repository') return 'Fix the repository identity.';
  if (Object.hasOwn(data.benchmark?.sourceUrls || {}, target))
    return 'Benchmark reference unavailable.';
  return 'Use a valid HTTPS address without credentials.';
}

function checkSourceLinks(p, data, issue) {
  const urls = new Set();
  for (const [i, source] of p.sources.entries()) {
    const key = 'sources.' + i + '.target';
    const tag = 'Source ' + (i + 1) + ' · ';
    const url = resolveTarget(p, source.target, data);
    if (!url) {
      issue(key, tag + targetError(source.target, data));
      continue;
    }
    const destination = normalized(url);
    if (urls.has(destination)) issue(key, tag + 'This destination is already listed.');
    urls.add(destination);
  }
}

export function validateProject(p, base, data, others) {
  const list = [];
  const issue = (key, message, level = 'block', lang) =>
    list.push({
      target: { group: 'projects', id: p.id, key, lang },
      message: (p.name || 'New project') + ' · ' + message,
      level,
    });
  for (const [key, name] of localEntries(p))
    checkProjectText(p, base, key, name, issue);
  checkEditorialId(p, base, others, issue);
  checkRepositoryIdentity(p, base, data, others, issue);
  if (!p.tech.length) issue('tech', 'Add a technology.');
  if (p.tech.some((t) => !t.trim() || /[<>{}]/.test(t)))
    issue('tech', 'Use plain text for technologies.');
  if (new Set(p.tech.map(label)).size !== p.tech.length)
    issue('tech', 'Choose each technology once.');
  if (!p.sources.length) issue('sources', 'Keep at least one source.');
  if (!p.notes.length) issue('notes', 'Keep at least one technical note.');
  if (!p.details.length) issue('details', 'Keep at least one project note.');
  checkSourceLinks(p, data, issue);
  return list;
}
export const peers = (p, projects, data) => [
  ...projects.filter((item) => item.id !== p.id),
  ...data.projects.projects
    .filter((x) => !x.card)
    .map((x) => ({
      editorialId: x.id,
      slug: x.repository.slug,
      repoId: String(x.repository.id),
    })),
];
export function projectIssues(d, initial, data) {
  return d.projects.flatMap((p) =>
    validateProject(
      p,
      initial.projects.find((b) => b.id === p.id),
      data,
      peers(p, d.projects, data),
    ),
  );
}
