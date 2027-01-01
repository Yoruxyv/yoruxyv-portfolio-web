// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, it } from 'vitest';
import projects from '@/content/projects.json';
import projectSchema from '@/content/projects.schema.json';
import stories from '@/content/stories.json';
import storySchema from '@/content/stories.schema.json';
import { githubSlug } from '@/profile/snapshot';

const project = projectSchema.properties.projects.items.properties;
const story = storySchema.properties.stories.items.properties;

for (const [name, pattern] of [
  ['project', project.repository.properties.slug.pattern],
  ['story', story.repository.pattern],
] as const) {
  it(`accepts current repositories and enforces the same ${name} slug grammar in editors and at runtime`, () => {
    // JSON Schema patterns have no external flags.
    const editor = new RegExp(pattern);
    function check(value: string, valid: boolean) {
      expect(editor.test(value), value).toBe(valid);
      expect(githubSlug.safeParse(value).success, value).toBe(valid);
    }
    for (const { repository } of projects.projects) check(repository.slug, true);
    for (const { repository } of stories.stories) check(repository, true);
    for (const slug of ['An-Owner/Mixed_Repo.js', 'org/.github', 'dev1/first'])
      check(slug, true);
    for (const slug of [
      '',
      'invalid_owner/repo',
      'owner.name/repo',
      'é/repo',
      '/repo',
      'owner/',
      'owner/.',
      'owner/..',
      'owner/a b',
      'owner/repo/sub',
      'owner/repo?ref=x',
      'owner/repo#readme',
      'owner/%2f',
      'owner/repo\n',
    ])
      check(slug, false);
  });
}
