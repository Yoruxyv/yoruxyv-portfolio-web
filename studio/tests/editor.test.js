// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createModel,
  keys,
  countChanges,
  move,
  reconcile,
  pinned,
} from '../src/client/model.js';
import { resolveTarget } from '../src/client/project-record.js';
import { missingPulls } from '../src/client/checkpoint.js';
import { validateDraft } from '../src/client/validate.js';
import { collectMedia, inspect } from '../src/client/media.js';
import { uidForPull, uidForStory } from '../src/client/identity.js';

const read = (path) =>
  JSON.parse(
    readFileSync(
      new URL('../../portfolio/src/' + path + '.json', import.meta.url),
      'utf8',
    ),
  );
// Exercise the real ownership references without any live GitHub access.
function source() {
  const stories = read('content/stories');
  const domains = ['home', 'experience', 'projects', 'contributions'];
  const locales = (lang) =>
    Object.fromEntries(
      domains.map((key) => [key, read('i18n/locales/' + lang + '/' + key)]),
    );
  return {
    live: read('contributions/historical'),
    profile: read('content/profile'),
    projects: read('content/projects'),
    texts: Object.fromEntries(keys.map((l) => [l, locales(l)])),
    stories,
    baseIds: stories.stories.map((s) => s.id),
    benchmark: read('evidence/tachyron/record'),
    media: read('content/provenance').project_screenshots,
    limits: { base: 100, budget: 10 * 1024 * 1024 },
  };
}
test('The catalog, story order and locale references own the initial model', () => {
  const data = source();
  const m = createModel(data),
    d = m.draft();
  assert.deepEqual(
    d.projects.filter((p) => p.shown).map((p) => p.id),
    data.projects.projects.filter((p) => p.highlighted).map((p) => p.id),
  );
  assert.deepEqual(d.highlights, data.stories.stories.map(uidForStory));
  validateDraft(d, m, new Set());
  assert.equal(countChanges(m.initial, d), 0);
  const first = d.projects[0];
  const key = data.projects.projects
    .find((x) => x.id === first.id)
    .card.description.split('.')
    .slice(1)
    .join('.');
  for (const l of keys)
    assert.equal(first.copy.description[l], data.texts[l].projects[key]);
  first.copy.description.en = 'Draft';
  assert.equal(countChanges(m.initial, d), 1);
  assert.equal(data.texts.en.projects[key], m.initial.projects[0].copy.description.en);
  assert.ok(
    m
      .issues(d)
      .some(
        (i) =>
          i.level === 'review' &&
          i.target.key === 'description' &&
          i.target.lang === 'zh',
      ),
  );
});
test('A replacement flagship keeps all catalog records, activity and protected benchmark identity', () => {
  const data = source(),
    m = createModel(data),
    d = m.draft();
  const former = d.projects.find((p) => p.variant === 'featured'),
    candidate = d.projects.find((p) => !p.shown);
  assert.ok(candidate);
  const preferences = Object.fromEntries(d.projects.map((p) => [p.id, p.recentWork]));
  m.feature(d, candidate.id, true);
  assert.equal(d.projects[0].id, candidate.id);
  assert.deepEqual(
    d.projects.filter((p) => p.variant === 'featured'),
    [candidate],
  );
  assert.equal(former.shown, false);
  assert.deepEqual(
    Object.fromEntries(d.projects.map((p) => [p.id, p.recentWork])),
    preferences,
  );
  m.feature(d, former.id);
  assert.ok(former.shown && candidate.shown);
  const benchmark = data.projects.projects.find((p) => p.card?.evidence);
  const retained = m.project(d, benchmark.id);
  assert.equal(
    resolveTarget(retained, 'report', data),
    data.benchmark.sourceUrls.report,
  );
  retained.repoId = '9';
  assert.equal(resolveTarget(retained, 'report', data), '');
  assert.equal(resolveTarget(retained, 'repository', data), '');
});
test('An unavailable observation keeps drafted stories addressable and flags missing evidence', () => {
  const data = source(),
    m = createModel(data),
    d = m.draft();
  const pull = m.all.find((x) => !x.story);
  d.stories[pull.uid] = m.candidate(pull.uid);
  d.highlights[0] = pull.uid;
  move(d.highlights, 0, 1);
  assert.equal(d.highlights[1], pull.uid);
  assert.equal(d.stories[pull.uid].title.en, pull.title);
  assert.ok(
    m
      .issues(d)
      .some((i) => i.target.id === pull.uid && i.target.key === 'beforeSource'),
  );
  const next = reconcile(
    m,
    createModel({ ...data, live: { ...data.live, repositories: [] } }),
  );
  assert.equal(next.pulls[pull.uid].unavailable, true);
  assert.ok(
    next
      .issues(d)
      .some(
        (i) => i.message.includes('Source unavailable') && i.target.id === pull.uid,
      ),
  );
  validateDraft(d, next, new Set());
  const reset = createModel({ ...data, live: { ...data.live, repositories: [] } });
  const sources = Object.keys(d.stories).map((uid) => m.pulls[uid]);
  const missing = missingPulls(reset, d, sources);
  assert.ok(missing[pull.uid].unavailable);
  assert.equal(missing[pull.uid].href, pull.href);
  assert.equal(missing[pull.uid].stars, undefined);
  assert.throws(() =>
    missingPulls(
      reset,
      d,
      sources.map((item) => ({ ...item, slug: '../untrusted' })),
    ),
  );
  validateDraft(d, { ...reset, pulls: { ...reset.pulls, ...missing } }, new Set());
  assert.notEqual(uidForPull('a/b.c', 8), uidForPull('a/b_dc', 8));
  assert.equal(uidForPull('A/b', 8), uidForPull('a/B', 8));
});
test('Draft validation permits incomplete input but rejects foreign fields, references and edits to locked examples', () => {
  const m = createModel(source());
  const d = m.draft();
  d.profile.role.en = '';
  validateDraft(d, m, new Set());
  assert.ok(
    m
      .issues(d)
      .some(
        (i) =>
          i.target.group === 'profile' &&
          i.target.key === 'role' &&
          i.level === 'block',
      ),
  );
  const reject = (fn) => {
    const copy = structuredClone(d);
    fn(copy);
    assert.throws(() => validateDraft(copy, m, new Set()));
  };
  reject((x) => x.projects.pop());
  reject((x) => x.highlights.push(x.highlights[0]));
  reject((x) => {
    x.profile.synchronizedContact = 'edit';
  });
  reject((x) => {
    x.projects[0].shots[0].asset = '../../other';
  });
  reject((x) => {
    x.projects[0].shots.push(x.projects[0].shots[0]);
  });
  reject((x) => {
    Object.values(x.stories).find((s) => s.locked).before.id = 'Unverified';
  });
  assert.ok(!pinned('https://github.com/org/repo/blob/main/a'));
  assert.equal(resolveTarget(d.projects[0], 'javascript:void(0)', {}), '');
});
test('Image headers, alias-aware budgets, trusted asset keys and undo lifetimes are enforced', () => {
  const m = createModel(source()),
    d = m.draft();
  const [a, b] = d.projects;
  const saved = m.budget(d).covers;
  const previous = m.assets.get(b.shots[0].asset);
  b.shots[0].asset = a.shots[0].asset;
  assert.equal(m.budget(d).covers, saved - previous.bytes);
  const id = 'img-12345678-abc';
  a.shots[0].asset = id;
  assert.throws(() => validateDraft(d, m, new Set()));
  validateDraft(d, m, new Set([id]));
  const assets = new Map(m.assets);
  const url = URL.createObjectURL(new Blob(['temporary']));
  assets.set(id, { id, url });
  collectMedia(assets, [d, m.initial]);
  assert.ok(assets.has(id));
  collectMedia(assets, [m.initial]);
  assert.ok(!assets.has(id));
  assert.equal(assets.size, m.assets.size);
  assert.throws(() => inspect(new Uint8Array(60)), /valid, still/);
  const animated = Buffer.alloc(32);
  animated.write('RIFF');
  animated.write('WEBPVP8X', 8);
  animated[20] = 2;
  assert.throws(() => inspect(animated), /Animated/);
});
