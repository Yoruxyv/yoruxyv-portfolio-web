// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
export function project(id: string, number: number) {
  return {
    id,
    name: id,
    repository: { id: number, slug: 'Example/' + id },
    recentWork: true,
    highlighted: true,
    card: {
      variant: 'standard',
      description: 'A sample',
      role: 'Designer',
      tech: ['TypeScript'],
      headline: 'A demonstration',
      notes: [{ heading: 'Scope', text: 'Overview' }],
      scope: 'Example',
      sources: [{ label: 'Code', detail: 'Source', target: 'repository' }],
      kind: 'Tool',
      stage: 'Live',
      screenshot: 'sample',
      caption: 'Sample UI',
      facts: ['A', 'B'],
      details: ['Detail'],
    },
  };
}

const source =
  'https://github.com/Example/Repository/blob/' + 'a'.repeat(40) + '/test.ts';
export const story = {
  id: 'demo',
  kind: 'Code',
  headline: 'Example',
  repository: 'Example/Repository',
  number: 42,
  problem: 'Problem',
  title: 'Title',
  teaser: 'Teaser',
  validation: 'Unit test',
  change: 'Updated',
  date: '2026-01-02',
  before: 'Before',
  after: 'After',
  code: true,
  excerptNote: 'Excerpt',
  beforeSource: source,
  afterSource: source,
};
