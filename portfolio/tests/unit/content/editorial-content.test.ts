// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, it } from 'vitest';
import { story } from '../../fixtures/editorial';
import profileSource from '@/content/profile.json';
import storySource from '@/content/stories.json';
import retired from '../../../../docs/editorial/retired-stories.json';
import { parseContributionStories } from '@/contributions/stories';
import {
  localizedProfile,
  parseProfileContent,
  profile as originalProfile,
} from '@/profile/editorial';

it('derives public profile facts from one editable record', () => {
  const authored = structuredClone(profileSource);
  authored.name = { given: 'Sample', family: 'Valerie' };
  authored.education.institution = 'Universitas Mikroskil';
  authored.role = 'Software engineer';
  authored.location = 'Bandung';
  authored.education.program = 'Computing';
  authored.education.article = 'a';
  authored.education.status = 'graduate';
  const profile = parseProfileContent(authored);
  expect(profile.displayName).toBe('Sample Valerie');
  expect(profile.seo.title).toBe(`Sample Valerie | ${originalProfile.seo.topic}`);
  expect(profile.heroEyebrow).toBe('Software engineer · Bandung');
  expect(profile.profileLocation).toBe('Bandung · Computing graduate');
  expect(profile.educationIntro).toContain(
    'Computing graduate of Universitas Mikroskil, Bandung',
  );
  expect(profile.personDescription).toContain(
    'a Computing graduate and open-source contributor',
  );
});

it.each([
  ['en', 'Computer Science'],
  ['id', 'Teknik Informatika'],
  ['zh-Hans', '计算机科学'],
] as const)('describes the current study program in %s', (locale, program) => {
  const { education } = localizedProfile(locale);
  expect(education).toMatchObject({
    program,
    status: 'student',
    institution: 'Universitas Mikroskil',
  });
});

it('rejects an invalid social link and reports its source field', () => {
  const authored = structuredClone(profileSource);
  authored.socials.linkedin = 'javascript:alert(1)';
  expect(() => parseProfileContent(authored)).toThrow(
    /profile\.json · socials\.linkedin/,
  );
});

it('keeps the approved production story destinations and dates', () => {
  const { stories, subtitle } = parseContributionStories(storySource);
  expect(subtitle).toBe(storySource.subtitle);
  expect(stories.map(({ url, date }) => [url, date])).toEqual([
    ['https://github.com/github/spec-kit/pull/5871', '16 Dec 2026'],
    ['https://github.com/openclaw/openclaw/pull/223384', '30 Dec 2026'],
    ['https://github.com/alibaba/open-code-review/pull/2112', '30 Nov 2026'],
  ]);
});

it('retains the previous contribution evidence for reuse', () => {
  const { stories } = parseContributionStories({
    subtitle: storySource.subtitle,
    stories: retired,
  });
  expect(stories.map(({ url }) => url)).toEqual([
    'https://github.com/astral-sh/ruff/pull/31587',
    'https://github.com/career-ops-hq/career-ops/pull/5690',
  ]);
  expect(stories[1]).toMatchObject({
    date: '24 Oct 2026',
    url: 'https://github.com/career-ops-hq/career-ops/pull/5690',
    diffUrl: 'https://github.com/career-ops-hq/career-ops/pull/5690/files',
    beforeSource: retired[1]?.beforeSource,
  });
  expect(stories[0]?.date).toBe('7 Dec 2026');
});

it('rejects a duplicate story ID and unpinned source', () => {
  const original = story;
  const draft = { subtitle: 'Samples' };
  expect(() =>
    parseContributionStories({ ...draft, stories: [original, original] }),
  ).toThrow(/stories\.json · demo · id/);
  const unpinned = {
    ...original,
    beforeSource: 'https://github.com/example/repository/blob/main/demo.md',
  };
  expect(() => parseContributionStories({ ...draft, stories: [unpinned] })).toThrow(
    /stories\.0\.beforeSource.*pinned to a full commit SHA/,
  );
});

it('preserves draft order and formats independent pull destinations', () => {
  const records = [{ ...story, id: 'another', number: 95 }, story];
  const { stories } = parseContributionStories({
    subtitle: 'Samples',
    stories: records,
  });
  expect(stories.map((item) => item.number)).toEqual([95, 42]);
  expect(stories[1]).toMatchObject({
    date: '2 Jan 2026',
    url: 'https://github.com/Example/Repository/pull/42',
    diffUrl: 'https://github.com/Example/Repository/pull/42/files',
    beforeSource: story.beforeSource,
  });
});
