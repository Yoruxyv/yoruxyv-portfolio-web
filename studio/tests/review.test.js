// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { portfolio } from '../src/server/workspace.js';
import { readData } from '../src/editorial/data.js';
import { createModel, move } from '../src/client/model.js';
import { review } from '../src/editorial/review.js';
import { projectDraft } from '../src/editorial/project.js';
import { lossless } from '../src/server/http.js';

const bundle = await readData(portfolio);
const model = createModel(bundle.data);
const check = (draft, images = {}) =>
  review(bundle, { version: bundle.data.built, draft, images });

test('identity projection and real localized patch preserve the existing hidden slots', async () => {
  const { source } = bundle;
  const draft = model.draft();
  assert.deepEqual(projectDraft(source, draft, model).proposed, source);
  const copy = draft.projects[0].copy.description;
  const before = copy.en;
  copy.en = 'Edited in a temporary draft';
  const { changes } = await check(draft);
  assert.deepEqual(changes, [
    {
      file: 'portfolio/src/i18n/locales/en/projects.json',
      path: '/folio-parade.description',
      before,
      after: copy.en,
    },
  ]);
  const en = JSON.parse(
    await readFile(join(portfolio, 'src/i18n/locales/en/projects.json'), 'utf8'),
  );
  assert.equal(en['folio-parade.description'], before);
  move(draft.projects, 0, 1);
  draft.projects[0].editorialId = 'renamed-project';
  const catalog = projectDraft(source, draft, model).proposed.projects.projects;
  assert.deepEqual(
    catalog.filter((p) => p.highlighted).map((p) => p.id),
    draft.projects.filter((p) => p.shown).map((p) => p.editorialId),
  );
  assert.deepEqual(
    catalog.filter((p) => !p.highlighted),
    source.projects.projects.filter((p) => !p.highlighted),
  );
});

test('proposed links, technology, activity, row identities and profile are checked together', async () => {
  const draft = model.draft();
  const item = draft.projects[0];
  item.tech.push('Docker');
  item.recentWork = !item.recentWork;
  item.sources[0].target = 'https://example.com/project';
  item.notes[0].text.id = 'Uraian yang direvisi';
  item.details.reverse();
  item.rowKeys.details.reverse();
  draft.profile.introduction.zh = '这是工作台的预览。';
  const { proposed } = projectDraft(bundle.source, draft, model);
  const card = proposed.projects.projects[0].card;
  assert.deepEqual(card.tech, item.tech);
  assert.equal(proposed.projects.projects[0].recentWork, item.recentWork);
  assert.equal(card.sources[0].target, item.sources[0].target);
  assert.equal(card.details[0], bundle.source.projects.projects[0].card.details.at(-1));
  assert.equal(
    proposed.translations.id.projects['folio-parade.notes.0.text'],
    item.notes[0].text.id,
  );
  assert.equal(
    proposed.translations['zh-Hans'].home['profile.introduction'],
    draft.profile.introduction.zh,
  );
  item.sources[0].target = 'file:///private';
  const result = await check(draft);
  assert.equal(result.valid, false);
  assert(result.issues.some((issue) => issue.includes('projects.json')));
});

test('evidence cannot be dropped or forged and invalid translations remain in the review', async () => {
  const draft = model.draft();
  const uid = draft.highlights[0];
  draft.stories[uid].sources.beforeSource = '';
  const result = await check(draft);
  assert.equal(result.valid, false);
  assert(result.issues.some((issue) => issue.includes('stories.json')));
  assert(result.changes.some((c) => c.path.endsWith('beforeSource') && c.after === ''));
  const invalid = model.draft();
  invalid.projects[0].copy.description.zh = '';
  const missing = await check(invalid);
  assert.equal(missing.valid, false);
  assert(missing.changes.some((c) => c.file.includes('/zh/') && c.after === ''));
  const locked = draft.highlights.find((id) => draft.stories[id].locked);
  draft.stories[locked].before.en = 'Unauthorised';
  await assert.rejects(check(draft), /incompatible/);
});

test('new selection derives upstream identity and never invents technical claims', async () => {
  const draft = model.draft();
  const record = model.all.find((p) => !p.story);
  draft.stories[record.uid] = model.candidate(record.uid);
  draft.highlights[0] = record.uid;
  const next = projectDraft(bundle.source, draft, model).proposed;
  assert.equal(next.stories.stories[0].repository, record.slug);
  assert.equal(next.stories.stories[0].number, record.number);
  assert.equal(next.stories.stories[0].afterSource, '');
  assert.equal((await check(draft)).valid, false);
  assert(Object.hasOwn(draft.stories, model.initial.highlights[0]));
});

test('lossless media is inspected but cannot silently pass as approved provenance', async () => {
  const image = await sharp({
    create: { width: 120, height: 80, channels: 3, background: '#437bbb' },
  })
    .png()
    .toBuffer();
  const result = await lossless(image, bundle.data.limits.pixels);
  const draft = model.draft();
  const id = 'img-000000000001';
  draft.projects[0].shots[0].asset = id;
  const report = await check(draft, { [id]: result.toString('base64') });
  assert.equal(report.valid, false);
  assert.match(report.issues.join(' '), /WEBP 120 × 80.*provenance/);
  await assert.rejects(lossless(result, 10000));
  await assert.rejects(lossless(image, 100));
  await assert.rejects(check(draft, { unexpected: 'secret' }));
});

test('archived stories retain their original evidence and remain outside the starting selection', () => {
  const draft = model.draft();
  assert(bundle.data.retired.length > 0);
  for (const record of bundle.data.retired) {
    const uid = Object.keys(draft.stories).find(
      (id) =>
        model.pulls[id].number === record.number &&
        model.pulls[id].slug === record.repository,
    );
    assert(!draft.highlights.includes(uid));
    const next = structuredClone(draft);
    next.highlights[0] = uid;
    const { proposed } = projectDraft(bundle.source, next, model);
    assert.deepEqual(proposed.stories.stories[0], record);
    assert(
      proposed.translations.en.contributions[
        record.title.substring('@i18n:contributions.'.length)
      ],
    );
  }
});

test('unavailable draft pulls remain reviewable but cannot establish a synchronized fact', async () => {
  const { sourceIdentities } = await import('../src/client/validate.js');
  const draft = model.draft();
  const pull = model.all.find((p) => !Object.hasOwn(draft.stories, p.uid));
  draft.stories[pull.uid] = model.candidate(pull.uid);
  const data = structuredClone(bundle.data);
  data.live.repositories = data.live.repositories
    .map((repo) => ({ ...repo, pulls: repo.pulls.filter((p) => p.id !== pull.id) }))
    .filter((repo) => repo.pulls.length);
  const report = await review(
    { ...bundle, data },
    { version: data.built, draft, images: {}, sources: sourceIdentities(draft, model) },
  );
  assert(!report.valid);
  assert.match(report.issues.join(' '), /unavailable/);
});
