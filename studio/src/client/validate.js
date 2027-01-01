// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { uidForPull } from './identity.js';
import { validSlug } from './project-record.js';
import { keys, storyFields, proofKeys } from './model.js';
// Session checkpoints and requests are user-controlled. Validate shape and ownership without
// rejecting incomplete fields that are deliberately still being drafted.
const record = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const text = (x) => typeof x === 'string' && x.length <= 8192;
const exact = (obj, names) =>
  record(obj) &&
  Object.keys(obj).length === names.length &&
  names.every((k) => Object.hasOwn(obj, k));
const language = (x) => exact(x, keys) && keys.every((l) => text(x[l]));
const list = (a, p) => Array.isArray(a) && a.length <= 32 && a.every(p);
export const assert = (test) => {
  if (!test) throw Error('Invalid or incompatible checkpoint.');
};
function localized(x, names) {
  return exact(x, names) && names.every((k) => language(x[k]));
}
function validateProjectRows(p, original) {
  assert(
    list(p.facts, language) &&
      p.facts.length === original.facts.length &&
      list(p.details, language) &&
      list(p.notes, (n) => localized(n, ['heading', 'text'])),
  );
  assert(
    list(
      p.sources,
      (s) =>
        exact(s, ['target', 'label', 'detail']) &&
        text(s.target) &&
        language(s.detail) &&
        language(s.label),
    ),
  );
  assert(list(p.tech, text) && exact(p.rowKeys, Object.keys(original.rowKeys)));
  for (const k of Object.keys(original.rowKeys))
    assert(
      list(p.rowKeys[k], (n) => Number.isSafeInteger(n) && n >= 0) &&
        p.rowKeys[k].length === p[k].length &&
        new Set(p.rowKeys[k]).size === p[k].length,
    );
}

function validateProjectCover(p, model, fileIds) {
  assert(
    list(
      p.shots,
      (s) =>
        exact(s, ['asset', 'alt']) &&
        text(s.asset) &&
        language(s.alt) &&
        (model.assets.get(s.asset)?.original ||
          (/^img-[\da-f-]{12}$/.test(s.asset) && fileIds.has(s.asset))),
    ) && p.shots.length <= 1,
  );
}

function validateProjectRecord(p, model, fileIds) {
  const original = model.project(model.initial, p.id);
  assert(
    original && exact(p, Object.keys(original)) && p.template === original.template,
  );
  assert(
    [p.name, p.slug, p.editorialId, p.repoId].every(text) &&
      typeof p.shown === 'boolean' &&
      typeof p.recentWork === 'boolean',
  );
  assert(['standard', 'featured', 'portrait'].includes(p.variant));
  assert(
    localized(p.copy, Object.keys(original.copy)) &&
      language(p.headline) &&
      language(p.scope),
  );
  validateProjectRows(p, original);
  validateProjectCover(p, model, fileIds);
}

function validateStory(k, story, model) {
  const original = model.initial.stories[k];
  assert(
    Object.hasOwn(model.pulls, k) &&
      exact(story, [...Object.keys(storyFields), 'sources', 'locked', 'code']),
  );
  assert(
    typeof story.code === 'boolean' && story.locked === (original?.locked ?? false),
  );
  assert(
    Object.keys(storyFields).every((f) => language(story[f])) &&
      exact(story.sources, Object.keys(proofKeys)) &&
      Object.values(story.sources).every(text),
  );
  if (!story.locked) return;
  for (const field of ['sources', 'before', 'after', 'code'])
    assert(JSON.stringify(story[field]) === JSON.stringify(original[field]));
}

export function validateDraft(draft, model, fileIds) {
  const initial = model.initial;
  assert(exact(draft, Object.keys(initial)));
  assert([...fileIds].every((id) => /^img-[\da-f-]{12}$/.test(id)));
  assert(
    localized(draft.profile, Object.keys(initial.profile)) &&
      language(draft.projectIntro) &&
      language(draft.subtitle),
  );
  assert(
    Array.isArray(draft.projects) &&
      draft.projects.length === initial.projects.length &&
      new Set(draft.projects.map((p) => p.id)).size === initial.projects.length,
  );
  for (const p of draft.projects) validateProjectRecord(p, model, fileIds);
  assert(
    record(draft.stories) &&
      Object.keys(initial.stories).every((k) => Object.hasOwn(draft.stories, k)),
  );
  assert(
    list(draft.highlights, (k) => text(k) && Object.hasOwn(draft.stories, k)) &&
      new Set(draft.highlights).size === draft.highlights.length &&
      draft.highlights.length <= initial.highlights.length,
  );
  for (const [k, story] of Object.entries(draft.stories))
    validateStory(k, story, model);
}
export function sourceIdentities(draft, model) {
  return Object.keys(draft.stories).map((uid) => {
    const { slug, number, day } = model.pulls[uid];
    return { slug, number, day };
  });
}
export function missingPulls(model, draft, sources) {
  const missing = {};
  assert(
    Array.isArray(sources) && sources.length === Object.keys(draft.stories).length,
  );
  for (const { slug, number, day } of sources) {
    assert(
      validSlug(slug) &&
        Number.isSafeInteger(number) &&
        number > 0 &&
        typeof day === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(day),
    );
    const uid = uidForPull(slug, number);
    assert(Object.hasOwn(draft.stories, uid));
    if (!Object.hasOwn(model.pulls, uid)) {
      missing[uid] = {
        uid,
        slug,
        number,
        day,
        href: 'https://github.com/' + slug + '/pull/' + number,
        unavailable: true,
      };
    }
  }
  return missing;
}
