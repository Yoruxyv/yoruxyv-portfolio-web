// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import profile from '@/content/profile.json';
import projects from '@/content/projects.json';
import stories from '@/content/stories.json';
import provenance from '@/content/provenance.json';
import { catalogs } from '@/i18n/index';
import contact from '@/profile/contact.json';
import { approvedContact } from '@/profile/contact-approval';
import { projectMediaDirectory, validatePublicImages } from '@/projects/media';
import { validateDraft } from './validate-draft';

approvedContact(contact);
const { files } = await validateDraft(
  {
    profile,
    projects,
    stories,
    translations: catalogs,
    screenshots: provenance.project_screenshots,
  },
  projectMediaDirectory,
);
await validatePublicImages();
console.log(`Validated authored content and ${files.size} selected screenshots.`);
