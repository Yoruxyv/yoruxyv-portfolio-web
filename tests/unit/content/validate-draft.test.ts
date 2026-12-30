// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, it } from 'vitest';
import { validateDraft } from '../../../scripts/content/validate-draft';
import { project, story } from '../../fixtures/editorial';
import profile from '@/content/profile.json';
import provenance from '@/content/provenance.json';
import { catalogs } from '@/i18n/index';
import { approvedContact } from '@/profile/contact-approval';

const contact = {
  email: 'editor@example.test',
  verifiedPublic: true,
  exactExcerpt: '<a href="mailto:editor@example.test">',
  sourceBlobSha: '1'.repeat(40),
  sourceUrl: 'https://github.com/Yoruxyv/Yoruxyv/blob/main/README.md',
};
it('requires affirmative approval matching the reviewed contact', () => {
  expect(approvedContact(contact)).toBe('editor@example.test');
  for (const edit of [
    { verifiedPublic: false },
    { verifiedPublic: 'true' },
    { verifiedPublic: undefined },
    { email: 'different@example.test' },
    { email: 'bad', exactExcerpt: '<a href="mailto:bad">' },
    { sourceBlobSha: 'bad' },
    { sourceUrl: 'https://example.test' },
  ]) {
    expect(() => approvedContact({ ...contact, ...edit })).toThrow(
      'src/profile/contact.json requires a verified public email and matching README approval.',
    );
  }
});

const directory = 'src/assets/project-screenshots';
function draft() {
  // Use the approved bytes, but neither their saved key nor the published selection.
  const screenshots = provenance.project_screenshots.map((item, i) => ({
    ...item,
    name: 'sample-' + String(i),
  }));
  const item = project('unpublished', 77);
  item.card.screenshot = 'sample-0';
  const other = project('unlisted', 78);
  other.highlighted = false;
  other.card.screenshot = 'sample-1';
  return {
    screenshots,
    translations: structuredClone(catalogs),
    profile: { ...profile, role: '@i18n:home.draftRole' },
    projects: { introduction: 'Proposed', projects: [other, item] },
    stories: { subtitle: 'Samples', stories: [story] },
  };
}
function translated() {
  const input = draft();
  for (const catalog of Object.values(input.translations))
    Object.assign(catalog.home, { draftRole: 'Sample' });
  return input;
}
it('checks an unpublished locale reference and delivers only the draft selection', async () => {
  const input = translated();
  const { selections, files } = await validateDraft(input, directory);
  expect(selections.highlighted.map((p) => p.id)).toEqual(['unpublished']);
  expect([...files.keys()]).toEqual([input.screenshots[0]?.file]);
  expect(selections.recent.map((p) => p.id)).toEqual(['unlisted', 'unpublished']);
});

it('rejects inconsistent proposals before consulting the media directory', async () => {
  const validate = (input: ReturnType<typeof draft>) =>
    validateDraft(input, 'not-a-directory');
  await expect(validate(draft())).rejects.toThrow(/profile.json.role/);
  const missing = translated();
  Reflect.deleteProperty(missing.translations.id.home, 'draftRole');
  await expect(validate(missing)).rejects.toThrow(/home.draftRole/);
  const extra = translated();
  Object.assign(extra.translations.id, { unknown: {} });
  await expect(validate(extra)).rejects.toThrow(/id\.unknown/);
  const mismatch = translated();
  Object.assign(mismatch.translations['zh-Hans'].home, { draftRole: '{who}' });
  await expect(validate(mismatch)).rejects.toThrow(/zh-Hans.home.draftRole/);
  const mark = translated();
  Object.assign(mark.translations.en.home, { draftRole: '<em>Missing' });
  await expect(validate(mark)).rejects.toThrow(/markup/);
  const broken = translated();
  broken.screenshots.shift();
  await expect(validate(broken)).rejects.toThrow(/card.screenshot/);
  const duplicate = translated();
  duplicate.projects.projects.push(project('unlisted', 79));
  await expect(validate(duplicate)).rejects.toThrow(/unique editorial ID/);
  const unpinned = translated();
  unpinned.stories.stories = [
    {
      ...story,
      beforeSource: 'https://github.com/Example/Repository/blob/main/test.ts',
    },
  ];
  await expect(validate(unpinned)).rejects.toThrow(/pinned/);
  const path = translated();
  path.screenshots = path.screenshots.map((item) => ({
    ...item,
    file: '../photo.webp',
  }));
  await expect(validate(path)).rejects.toThrow(/Invalid path/);
});

it('rejects a reference to the same published asset under two keys', async () => {
  const input = translated();
  const [first] = input.screenshots;
  if (!first) throw new Error('Expected an approved asset');
  input.screenshots.splice(1, 0, { ...first, name: 'duplicate' });
  await expect(validateDraft(input, directory)).rejects.toThrow(
    /Duplicate screenshot key or filename/,
  );
});
