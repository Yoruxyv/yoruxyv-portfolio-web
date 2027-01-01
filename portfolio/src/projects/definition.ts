// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import authored from '@/content/projects.json' with { type: 'json' };
import provenance from '@/content/provenance.json' with { type: 'json' };
import { parseProjectCatalog as parse, selectProjects } from './project-schema';
export {
  projectCatalogSchema,
  repositoryOwnerPrefix,
  selectProjects,
} from './project-schema';

const screenshots = new Map(
  provenance.project_screenshots.map((item) => [item.name, item]),
);
if (screenshots.size !== provenance.project_screenshots.length)
  throw new Error('Project screenshot identities must be unique.');

/** Resolve the same provenance entry for catalog validation and rendering. */
export function projectScreenshot(name: string) {
  return screenshots.get(name);
}

export function parseProjectCatalog(input: unknown) {
  return parse(input, new Set(screenshots.keys()));
}

export const projectDefinition = parseProjectCatalog(authored);
export const projectSelections = selectProjects(projectDefinition);

/** Catalog decisions, including recentWork: false, take precedence over discovery. */
export function isUnlistedRepository(id: number, slug: string) {
  return !projectDefinition.projects.some(
    ({ repository }) =>
      repository.id === id || repository.slug.toLowerCase() === slug.toLowerCase(),
  );
}
