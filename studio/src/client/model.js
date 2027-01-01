// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { projectExtras, projectIssues, empty, same } from './project-record.js';
import { uidForPull, uidForStory } from './identity.js';
export { same } from './project-record.js';
export const langs = { en: 'English', id: 'Bahasa Indonesia', zh: '简体中文' };
export const locale = (l) => (l === 'zh' ? 'zh-Hans' : l);
export const keys = Object.keys(langs);
export const fmt = (b) =>
  b >= 1048576 ? (b / 1048576).toFixed(2) + ' MiB' : (b / 1024).toFixed(1) + ' KiB';
export const fields = {
  description: 'Description',
  kind: 'Category',
  role: 'Project role',
  stage: 'Status',
  caption: 'Caption & alt text',
};
export const profileFields = {
  role: 'Role',
  location: 'Location',
  introduction: 'Introduction',
  bio1: 'Biography · 1',
  bio2: 'Biography · 2',
  exploring: 'Exploring',
};
export const storyFields = {
  kind: 'Category',
  title: 'Card title',
  teaser: 'Teaser',
  headline: 'Expanded headline',
  problem: 'Problem',
  change: 'What changed',
  validation: 'How it was verified',
  before: 'Before excerpt',
  after: 'After excerpt',
  excerptNote: 'Context for the comparison',
};
export const proofKeys = {
  beforeSource: 'Before source',
  afterSource: 'After source',
  testSource: 'Tests (optional)',
};
export const pinned = (url) =>
  /^https:\/\/github\.com\/[a-zA-Z0-9-]+\/[\w.-]+\/blob\/[a-f0-9]{40}\/[^\s\\]+$/i.test(
    url,
  ) && new URL(url).pathname.includes('/blob/');
export const stale = (data) =>
  !data.fresh || Date.now() - Date.parse(data.live.observedAt) > 36 * 3600000;
export const move = (list, i, j) => {
  if (i >= 0 && j >= 0 && i < list.length && j < list.length)
    list.splice(j, 0, ...list.splice(i, 1));
};
function checkCopy({ group, id, key, shot }, title, values, original, add) {
  for (const lang of keys) {
    const field = { group, id, key, lang, shot };
    const text = values[lang];
    const prefix = title + ' / ' + lang.toUpperCase();
    if (!text?.trim()) {
      add(field, prefix + ' is empty');
      continue;
    }
    if (/[<>{}]/.test(text)) {
      add(field, prefix + ' requires plain text');
      continue;
    }
    if (
      original &&
      lang !== 'en' &&
      values.en !== original.en &&
      text === original[lang]
    )
      add(field, prefix + ' needs review after the English edit', 'review');
  }
}

function checkProfile(profile, base, add) {
  for (const [key, values] of Object.entries(profile))
    checkCopy(
      { group: 'profile', id: 'profile', key },
      'Profile · ' + profileFields[key],
      values,
      base[key],
      add,
    );
}

function checkCover(p, base, index, assets, add) {
  const shot = p.shots[index];
  const target = { group: 'projects', id: p.id, key: 'caption', shot: index };
  const original = base?.shots.find((x) => x.asset === shot.asset);
  const title = p.name + ' · image ' + (index + 1);
  checkCopy(target, title + ' · ' + fields.caption, shot.alt, original?.alt, add);
  const asset = assets.get(shot.asset);
  if (asset?.format === 'JPEG' || asset?.lossy)
    add(
      target,
      p.name + ' · convert JPEG or use the lossless source before publication.',
    );
  if (!asset?.original)
    add(target, title + ' needs rights and provenance review.', 'review');
}

function checkProjectCard(p, base, assets, add) {
  const target = { group: 'projects', id: p.id };
  if (!base) add(target, p.name + ' needs a verified repository and complete records.');
  if (!p.name.trim()) add({ ...target, key: 'name' }, 'Project name is empty');
  for (const [key, values] of Object.entries(p.copy))
    checkCopy(
      { ...target, key },
      p.name + ' · ' + fields[key],
      values,
      base?.copy[key],
      add,
    );
  if (!p.shots.length)
    add({ ...target, key: 'caption' }, p.name + ' needs a cover image.');
  for (const index of p.shots.keys()) checkCover(p, base, index, assets, add);
}

function checkProjectIntro(d, add) {
  for (const lang of keys)
    if (!d.projectIntro[lang]?.trim() || /[<>{}]/.test(d.projectIntro[lang]))
      add(
        { group: 'order', key: 'projectIntro', lang },
        'Enter plain introduction text in ' + langs[lang] + '.',
      );
}

function checkCollection(d, data, add) {
  if (d.highlights.length !== data.baseIds.length)
    add(
      { group: 'contrib' },
      'Choose ' + data.baseIds.length + ' highlights for this collection.',
    );
  for (const l of keys)
    if (!d.subtitle[l].trim())
      add(
        { group: 'contrib', key: 'subtitle', lang: l },
        'Complete the collection subtitle in ' + langs[l],
      );
  if (stale(data))
    add(
      { group: 'contrib' },
      'Refresh GitHub before relying on this observation.',
      'review',
    );
}

function checkStoryField(target, label, values, original, add) {
  for (const lang of keys) {
    const field = { ...target, lang };
    const name = storyFields[target.key];
    if (!values[lang]?.trim()) add(field, label + name + ' missing in ' + langs[lang]);
    else if (
      lang !== 'en' &&
      values.en !== original?.en &&
      values[lang] === original?.[lang]
    )
      add(field, label + 'Review ' + langs[lang] + ' ' + name.toLowerCase(), 'review');
  }
}

function checkProof(target, label, sources, add) {
  for (const [key, value] of Object.entries(sources)) {
    if (key === 'testSource' && !value) continue;
    if (!pinned(value))
      add(
        { ...target, key },
        label + proofKeys[key] + ' needs a file link pinned to a commit.',
      );
  }
}

function checkStory(uid, story, original, pull, add) {
  const target = { group: 'contrib', id: uid };
  if (!pull || pull.unavailable)
    add(target, 'Source unavailable. Review eligibility or choose a replacement.');
  if (!story || !pull) return add(target, 'Missing story record.');
  const label = '#' + pull.number + ' · ';
  for (const key of Object.keys(storyFields)) {
    if (story.locked && ['before', 'after'].includes(key)) continue;
    checkStoryField({ ...target, key }, label, story[key], original?.[key], add);
  }
  checkProof(target, label, story.sources, add);
}

export function createModel(data) {
  const localized = (ref) => {
    const [file, ...key] = ref.substring(6).split('.');
    return Object.fromEntries(keys.map((l) => [l, data.texts[l][file][key.join('.')]]));
  };
  const assets = new Map(
    data.media.map((s) => [
      s.name,
      {
        id: s.name,
        file: s.file,
        url: '/media/' + s.file,
        width: s.width,
        height: s.height,
        bytes: s.bytes,
        format: s.format,
        original: true,
      },
    ]),
  );
  const all = data.live.repositories
    .flatMap((repo) =>
      repo.pulls.map((p) => {
        const slug = repo.owner + '/' + repo.name;
        const story = data.stories.stories.find(
          (x) => uidForStory(x) === uidForPull(slug, p.number),
        );
        return {
          ...p,
          uid: uidForPull(slug, p.number),
          slug,
          repoId: repo.id,
          stars: repo.stars,
          day: p.mergedAt.slice(0, 10),
          story: story?.id,
          href: 'https://github.com/' + slug + '/pull/' + p.number,
        };
      }),
    )
    .sort((a, b) => b.mergedAt.localeCompare(a.mergedAt));
  if (new Set(all.map((x) => x.uid)).size !== all.length)
    throw Error('Duplicate PR identity');
  const pulls = Object.fromEntries(all.map((p) => [p.uid, p]));
  const highlights = [],
    stories = {};
  for (const story of [...data.stories.stories, ...(data.retired ?? [])]) {
    const uid = uidForStory(story);
    if (!Object.hasOwn(pulls, uid)) {
      pulls[uid] = {
        uid,
        slug: story.repository,
        number: story.number,
        story: data.baseIds.includes(story.id) ? story.id : undefined,
        day: story.date,
        href: 'https://github.com/' + story.repository + '/pull/' + story.number,
        unavailable: true,
      };
    }
    highlights.push(uid);
    stories[uid] = Object.fromEntries(
      Object.keys(storyFields).map((k) => [
        k,
        story[k].startsWith('@i18n:')
          ? localized(story[k])
          : Object.fromEntries(keys.map((l) => [l, story[k]])),
      ]),
    );
    stories[uid].sources = Object.fromEntries(
      Object.keys(proofKeys).map((k) => [k, story[k] || '']),
    );
    stories[uid].locked = !!story.localization;
    stories[uid].code = story.code;
  }
  const projects = data.projects.projects
    .filter((x) => x.card)
    .map((x) => ({
      id: x.id,
      ...projectExtras(x, localized),
      template: x.id,
      name: x.name,
      slug: x.repository.slug,
      shown: x.highlighted,
      variant: x.card.variant,
      copy: Object.fromEntries(
        ['description', 'kind', 'role', 'stage'].map((k) => [k, localized(x.card[k])]),
      ),
      shots: [{ asset: x.card.screenshot, alt: localized(x.card.caption) }],
    }));
  const profile = Object.fromEntries(
    Object.keys(profileFields).map((k) => [
      k,
      localized(
        k.startsWith('bio') ? data.profile.biography[+k.at(-1) - 1] : data.profile[k],
      ),
    ]),
  );
  const ids = (names) =>
    names.map((id) => highlights.find((uid) => pulls[uid].story === id));
  // The visible list is ordered independently of inactive catalog positions.
  const initial = {
    projects: projects.sort((a, b) => Number(b.shown) - Number(a.shown)),
    profile,
    stories,
    highlights: ids(data.baseIds),
    projectIntro: localized(data.projects.introduction),
    subtitle: localized(data.stories.subtitle),
  };
  const draft = () => structuredClone(initial);
  const project = (d, id) => d.projects.find((x) => x.id === id);
  function candidate(uid) {
    const pull = pulls[uid];
    return {
      ...Object.fromEntries(Object.keys(storyFields).map((k) => [k, empty()])),
      title: { ...empty(), en: pull.title },
      sources: { beforeSource: '', afterSource: '', testSource: '' },
      locked: false,
      code: pull.categories?.includes('code') ?? false,
    };
  }
  function feature(d, id, replace = false) {
    const chosen = project(d, id);
    if (!chosen || chosen.variant === 'featured') return;
    for (const p of d.projects)
      if (p.variant === 'featured') {
        p.variant =
          project(initial, p.template)?.variant === 'portrait'
            ? 'portrait'
            : 'standard';
        if (replace) p.shown = false;
      }
    chosen.variant = 'featured';
    chosen.shown = true;
    move(d.projects, d.projects.indexOf(chosen), 0);
    d.projects.sort((a, b) => Number(b.shown) - Number(a.shown));
  }
  const references = (d, id) =>
    d.projects.filter((p) => p.shots.some((s) => s.asset === id));
  function budget(d) {
    const active = d.projects.filter((p) => p.shown);
    const total = (ids) =>
      [...new Set(ids)].reduce(
        (sum, id) => sum + (assets.get(id)?.bytes ?? 0),
        data.limits.base,
      );
    return {
      covers: total(active.map((p) => p.shots[0]?.asset)),

      limit: data.limits.budget,
    };
  }
  function issues(d) {
    const list = [];
    const add = (target, message, level = 'block') =>
      list.push({ target, message, level });
    checkProfile(d.profile, initial.profile, add);
    for (const p of d.projects)
      checkProjectCard(p, project(initial, p.id), assets, add);
    if (!d.projects.some((x) => x.shown))
      add(
        { group: 'order' },
        'No cards visible. Check the empty Projects section.',
        'review',
      );
    if (d.projects.filter((x) => x.shown && x.variant === 'featured').length > 1)
      add({ group: 'order' }, 'Only one highlighted feature is supported.');
    if (budget(d).covers > data.limits.budget)
      add({ group: 'media' }, 'Unique visible covers exceed the lazy image budget.');
    list.push(...projectIssues(d, initial, data));
    checkProjectIntro(d, add);
    checkCollection(d, data, add);
    const changed = Object.keys(d.stories).filter(
      (uid) => !same(d.stories[uid], initial.stories[uid]),
    );
    for (const uid of new Set([...d.highlights, ...changed]))
      checkStory(uid, d.stories[uid], stories[uid], pulls[uid], add);
    if (!same(d.highlights, initial.highlights) && same(d.subtitle, initial.subtitle))
      add(
        { group: 'contrib', key: 'subtitle' },
        'Check the collection subtitle against these highlights.',
        'review',
      );
    return list;
  }
  return {
    initial,
    draft,
    assets,
    all,
    pulls,
    project,
    feature,
    candidate,
    issues,
    budget,
    references,
  };
}
// The badge counts changed values. Only the source projection on Review is a file diff.
export function countChanges(base, value) {
  if (base === value) return 0;
  if (!base || !value || typeof base !== 'object' || typeof value !== 'object')
    return 1;
  if (Array.isArray(base) && base.some((item) => item?.id)) {
    const ids = (rows) => rows.map((x) => x.id);
    const originals = new Map(base.map((x) => [x.id, x]));
    return (
      Number(!same(ids(base), ids(value))) +
      value.reduce((n, next) => n + countChanges(originals.get(next.id), next), 0)
    );
  }
  let total = 0;
  for (const key of new Set([...Object.keys(base), ...Object.keys(value)]))
    total += countChanges(base[key], value[key]);
  return total;
}
// Keep unavailable facts so drafts and their undo entries remain addressable on refresh.
export function reconcile(previous, next) {
  for (const [uid, old] of Object.entries(previous.pulls)) {
    const fresh = next.pulls[uid];
    if (!fresh) next.pulls[uid] = { ...old, unavailable: true, stars: undefined };
    else if (
      old.slug.toLowerCase() !== fresh.slug.toLowerCase() ||
      old.number !== fresh.number ||
      (typeof old.repoId === 'string' &&
        /^\d+$/.test(old.repoId) &&
        typeof fresh.repoId === 'string' &&
        /^\d+$/.test(fresh.repoId) &&
        old.repoId !== fresh.repoId)
    )
      next.pulls[uid] = { ...old, unavailable: true, stars: undefined };
  }
  for (const [id, asset] of previous.assets)
    if (!asset.original) next.assets.set(id, asset);
  return next;
}
