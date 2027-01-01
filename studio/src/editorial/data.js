// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { validateDraft } from '../../../portfolio/scripts/content/validate-draft.ts';
import { minimumStars } from '../../../portfolio/src/contributions/model.ts';
import {
  lazyImageBudget,
  projectMediaDirectory,
} from '../../../portfolio/src/projects/media.ts';
import {
  screenshotPixelLimit,
  sha256,
} from '../../../portfolio/src/projects/screenshots.ts';
import { avatarByteLimit } from '../../../portfolio/src/profile/snapshot.ts';
import { githubAccount } from '../../../portfolio/src/profile/identity.ts';
import { readCvSource } from '../../../portfolio/src/profile/cv.ts';
import { cvPath, cvFile } from '../../../portfolio/src/seo/site.ts';
import { languages } from '../../../portfolio/src/i18n/locales.ts';
import { freshObservation } from '../../../portfolio/src/shared/freshness.ts';
import { uidForStory } from '../client/identity.js';
import { technologyChoices } from './technologies.js';
import { materialize, currentObservation } from './observations.js';
import { resolve } from 'node:path';
import { revision, studio, regularFile } from '../server/workspace.js';

const domains = [
  'home',
  'experience',
  'projects',
  'contributions',
  'privacy',
  'missing',
  'common',
  'seo',
];
export const folder = (locale) => (locale === 'zh-Hans' ? 'zh' : locale);
export async function readData(work, observation) {
  observation ??= await currentObservation(true);
  await materialize(work, observation);
  const json = async (name) =>
    JSON.parse(await readFile(join(work, 'src', name + '.json'), 'utf8'));
  const profile = await json('content/profile');
  const projects = await json('content/projects');
  const stories = await json('content/stories');
  const provenance = await json('content/provenance');
  const screenshots = provenance.project_screenshots;
  const translations = {};
  const texts = {};
  for (const locale of languages) {
    const lang = folder(locale);
    const catalogs = {};
    for (const name of domains)
      catalogs[name] = await json('i18n/locales/' + lang + '/' + name);
    translations[locale] = catalogs;
    texts[lang] = Object.fromEntries(
      ['home', 'experience', 'projects', 'contributions'].map((k) => [k, catalogs[k]]),
    );
  }
  const retiredFile = await regularFile(
    resolve(studio, '..'),
    'docs/editorial/retired-stories.json',
  );
  const selected = new Set(stories.stories.map(uidForStory));
  const retired = JSON.parse(await readFile(retiredFile, 'utf8')).filter(
    (record) => !selected.has(uidForStory(record)),
  );
  const source = { projects, profile, stories, screenshots, translations, retired };
  await validateDraft(
    { ...source, stories: { ...stories, stories: [...stories.stories, ...retired] } },
    join(work, projectMediaDirectory),
  );
  const { sourceUrls, reportDate, evidenceCommit, executionCommit } = await json(
    'evidence/tachyron/record',
  );
  const pdf = readCvSource(join(work, 'public'));
  const { contributions: archive, profile: observed, activity } = observation;
  const live = !!observed;
  const data = {
    revision:
      revision() + ':' + sha256(Buffer.from(JSON.stringify([source, sha256(pdf)]))),
    retired,
    built: randomUUID(),
    syncedAt: activity?.observedAt ?? archive.observedAt,
    fresh: live && freshObservation(archive.observedAt, Date.now()),
    githubAccount,
    profile,
    projects,
    stories,
    baseIds: stories.stories.map((s) => s.id),
    live: archive,
    recent: activity?.items.map((row) => row.repositoryId) ?? [],
    profileLive: { repositories: observed?.repositories ?? [] },
    texts,
    media: screenshots,
    minimumStars,
    cv: { name: cvFile, url: '/' + cvPath, bytes: pdf.length, sha256: sha256(pdf) },
    limits: {
      budget: lazyImageBudget,
      pixels: screenshotPixelLimit,
      base: provenance.profile_avatar.bytes + avatarByteLimit,
    },
    benchmark: { sourceUrls, reportDate, evidenceCommit, executionCommit },
    ...technologyChoices(projects.projects),
  };
  return { source, data, live, pdf };
}
