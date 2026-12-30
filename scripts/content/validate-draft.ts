// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { z } from 'zod';
import { text } from '@/content/editorial-schema';
import { parseContributionStories } from '@/contributions/story-schema';
import { languages } from '@/i18n/locales';
import { lookupMessage, richToken } from '@/i18n/messages';
import { parseProfileRecord } from '@/profile/profile-schema';
import { parseProjectCatalog, selectProjects } from '@/projects/project-schema';
import { screenshotManifest, validateScreenshots } from '@/projects/screenshots';

const catalogs = z.record(
  z.enum(languages),
  z.record(z.string(), z.record(z.string(), text)),
);
type Catalogs = z.infer<typeof catalogs>;

function signature(value: string, field: string) {
  if (/<\/?[a-z][^>]*>/i.test(value.replace(richToken, '')))
    throw new Error('Invalid translation markup at ' + field);
  const tokens = value.match(/\{\w+\}|<\/?(?:em|b|strong|link|time)>|<br>/g) ?? [];
  return tokens.sort().join(' ');
}

function sameKeys(reference: object, proposed: object, path: string) {
  const keys = new Set([...Object.keys(reference), ...Object.keys(proposed)]);
  for (const key of keys) {
    if (!Object.hasOwn(reference, key) || !Object.hasOwn(proposed, key))
      throw new Error('Translation keys differ at ' + path + '.' + key);
  }
}

function checkCatalog(
  english: Catalogs['en'],
  proposed: Catalogs['en'],
  locale: string,
) {
  sameKeys(english, proposed, locale);
  for (const [domain, strings] of Object.entries(proposed)) {
    sameKeys(english[domain] ?? {}, strings, locale + '.' + domain);
    checkMessages(english, strings, domain, locale);
  }
}

function checkMessages(
  english: Catalogs['en'],
  strings: Record<string, string>,
  domain: string,
  locale: string,
) {
  for (const [id, value] of Object.entries(strings)) {
    const key = domain + '.' + id;
    const reference = lookupMessage(english, key);
    if (signature(reference, key) !== signature(value, locale + '.' + key))
      throw new Error(`Translation variables or markup differ at ${locale}.${key}`);
  }
}

function checkReferences(value: unknown, messages: Catalogs, path: string) {
  if (typeof value === 'string' && value.startsWith('@i18n:')) {
    try {
      lookupMessage(messages.en, value.slice(6));
    } catch {
      throw new Error(`Unknown translation key at ${path}`);
    }
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value))
      checkReferences(child, messages, path + '.' + key);
  }
}

interface Draft {
  profile: unknown;
  stories: unknown;
  projects: unknown;
  translations: unknown;
  screenshots: unknown;
}

/** Check a complete proposed set. The caller supplies a trusted media directory.
 * No saved editorial records, write access or network access are required.
 */
export async function validateDraft(draft: Draft, directory: string) {
  const screenshots = screenshotManifest.parse(draft.screenshots);
  const projects = parseProjectCatalog(
    draft.projects,
    new Set(screenshots.map((item) => item.name)),
  );
  const profile = parseProfileRecord(draft.profile);
  const stories = parseContributionStories(draft.stories);
  const translations = catalogs.parse(draft.translations);
  for (const locale of languages)
    checkCatalog(translations.en, translations[locale], locale);
  for (const [file, record] of Object.entries({ profile, projects, stories }))
    checkReferences(record, translations, 'src/content/' + file + '.json');
  const selections = selectProjects(projects);
  const files = await validateScreenshots(
    screenshots,
    selections.screenshots,
    directory,
  );
  return { selections, files };
}
