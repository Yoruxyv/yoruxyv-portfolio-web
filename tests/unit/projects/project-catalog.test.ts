// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { describe, expect, it } from 'vitest';
import { project } from '../../fixtures/editorial';
import {
  parseProjectCatalog as parse,
  selectProjects,
} from '@/projects/project-schema';

const parseProjectCatalog = (input: unknown) => parse(input, new Set(['sample']));
function fixture() {
  const first = project('benchmark', 1424011579);
  const tachyron = {
    ...first,
    repository: { ...first.repository, slug: 'Yoruxyv/tachyron' },
    card: { ...first.card, variant: 'featured', evidence: 'tachyron-cross-device' },
  };
  const second = project('second', 2);
  const third = project('third', 3);
  const fourth = project('fourth', 4);
  const copy = {
    introduction: 'Sample projects',
    projects: [tachyron, second, third, fourth],
  };
  return { copy, tachyron, second, fourth };
}

describe('authored project catalog', () => {
  it('adds a fifth highlight and uses the order of records', () => {
    const { copy, second } = fixture();
    const added = {
      ...second,
      id: 'fifth-project',
      name: 'Fifth project',
      repository: { id: 123, slug: 'sample/fifth-project' },
      recentWork: false,
    };
    copy.projects = [added, ...copy.projects.reverse()];
    const result = selectProjects(parseProjectCatalog(copy));
    expect(result.highlighted.map(({ id }) => id)).toEqual([
      'fifth-project',
      'fourth',
      'third',
      'second',
      'benchmark',
    ]);
    expect(result.recent.some(({ id }) => id === added.id)).toBe(false);
  });

  it('shows three highlights with an independent activity set and a new featured card', () => {
    const { copy, tachyron, second, fourth } = fixture();
    tachyron.highlighted = false;
    second.recentWork = false;
    fourth.card.variant = 'featured';
    const result = selectProjects(parseProjectCatalog(copy));
    expect(result.highlighted.map(({ id }) => id)).toEqual([
      'second',
      'third',
      'fourth',
    ]);
    expect(result.recent.map(({ id }) => id)).toEqual(['benchmark', 'third', 'fourth']);
    expect(result.featured?.id).toBe('fourth');
    expect(result.featured?.card.evidence).toBeUndefined();
  });

  it('rejects invalid records with a filename, record and field', () => {
    const { copy, tachyron, second } = fixture();
    second.id = tachyron.id;
    second.repository.id = tachyron.repository.id;
    second.card.variant = 'featured';
    second.card.screenshot = 'missing';
    expect(() => parseProjectCatalog(copy)).toThrow(
      /projects\.json · benchmark · id · Use a unique/,
    );
    expect(() => parseProjectCatalog(copy)).toThrow(
      /card\.screenshot · Choose an image key/,
    );
    expect(() => parseProjectCatalog(copy)).toThrow(
      /card\.variant · Choose at most one/,
    );
    expect(() => parseProjectCatalog(copy)).toThrow(
      /repository\.id · This repository ID/,
    );
  });

  it('rejects invalid source URLs, unknown fields and evidence on another repository', () => {
    const { copy, tachyron, second } = fixture();
    second.card.sources[0] = {
      label: 'Bad URL',
      detail: 'Example',
      target: 'https://u:p@example.test',
    };
    expect(() => parseProjectCatalog(copy)).toThrow(
      /projects\.1\.card\.sources\.0\.target \("second"\)/,
    );
    expect(() => parseProjectCatalog({ ...copy, misspelled: true })).toThrow(
      /Unrecognized key/,
    );
    tachyron.repository.id = 123;
    const validSources = fixture().copy.projects;
    expect(() =>
      parseProjectCatalog({ ...copy, projects: [tachyron, ...validSources.slice(1)] }),
    ).toThrow(/benchmark · card\.evidence · The historical benchmark belongs/);
  });
});
