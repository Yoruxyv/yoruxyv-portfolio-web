// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { z } from 'zod';
import { pullRequestScope, verificationScope } from '../../../scripts/ci/pr-scope';

vi.mock('node:child_process', () => ({ execFileSync: vi.fn() }));

const guide = 'docs/operations/verification-and-release.md';
const links = 'portfolio/scripts/links/external-links.ts';
const publish = 'portfolio/scripts/release/vercel-publish.ts';
const base = '1'.repeat(40);
const head = '2'.repeat(40);
const ancestor = '3'.repeat(40);

it('runs the checks for the tool even with its regression tests and guide', () => {
  expect(
    verificationScope([guide, 'README.md', 'README.id.md', 'README.zh-CN.md']),
  ).toBe('docs');
  expect(
    verificationScope([guide, links, 'portfolio/tests/unit/ci/ci-stability.test.ts']),
  ).toBe('links');
  expect(
    verificationScope([
      publish,
      guide,
      'portfolio/tests/unit/release/vercel-deployment.test.ts',
    ]),
  ).toBe('release');
  expect(verificationScope([links, publish])).toBe('full');
  expect(verificationScope([])).toBe('full');
});

const capture = 'portfolio/scripts/showcase/capture.cjs';

const editor = 'studio/src/client/app.js';

it('focuses on isolated Studio sources and tests only', () => {
  const editorFiles = [
    editor,
    'studio/src/client/index.html',
    'studio/src/client/style.css',
    'studio/src/client/mark.svg',
    'studio/src/preview/render.js',
    'studio/tests/preview-parity.js',
    'studio/tests/preview-refresh.js',
    'studio/src/preview/bindings/projects.js',
    'studio/src/server/start.js',
    'studio/src/editorial/data.js',
    'studio/tests/server.test.js',
    'studio/tests/e2e/preview.spec.js',
    'studio/tests/unit/model.test.js',
  ];
  for (const path of editorFiles)
    expect(verificationScope([path]), path).toBe('studio');
  expect(verificationScope([...editorFiles, 'studio/README.md'])).toBe('studio');
  expect(verificationScope(['studio/README.md', guide])).toBe('docs');
  for (const path of [
    links,
    capture,
    publish,
    guide,
    'portfolio/src/content/stories.json',
  ])
    expect(verificationScope([editor, path]), path).toBe('full');
});

it('focuses only the reviewed showcase worker and its tests, with optional docs', () => {
  const worker = [
    'adapter.cjs',
    'capture.cjs',
    'capture.test.cjs',
    'contract.test.cjs',
    'encode.cjs',
    'validate.cjs',
  ].map((file) => 'portfolio/scripts/showcase/' + file);
  for (const path of worker) expect(verificationScope([path])).toBe('showcase');
  expect(
    verificationScope([...worker, guide, 'docs/operations/readme-showcase.md']),
  ).toBe('showcase');
  expect(verificationScope(['docs/operations/readme-showcase.md'])).toBe('docs');
  for (const path of [links, publish])
    expect(verificationScope([capture, path])).toBe('full');
});

it.each([
  'portfolio/scripts/showcase/publish.cjs',
  'portfolio/scripts/showcase/github.cjs',
  'portfolio/scripts/showcase/contract.cjs',
  'portfolio/scripts/showcase/generate.cjs',
  'portfolio/scripts/showcase/ci.cjs',
  'portfolio/scripts/showcase/new.cjs',
  'portfolio/scripts/showcase/extra/capture.cjs',
  'portfolio/scripts/showcase/capture.cjs.bak',
  'portfolio/scripts/showcase/capture.cjs\n',
  '.github/workflows/readme-showcase.yml',
  '.github/workflows/showcase-capture.yml',
  'portfolio/scripts/ci/merge-playwright.ts',
  'portfolio/src/sky/painting/painting.ts',
  'portfolio/src/pages/index.astro',
  'portfolio/src/feature.ts',
  'portfolio/src/content/profile.json',
  'portfolio/src/i18n/locales.ts',
  'portfolio/src/styles/hero.css',
  'portfolio/tests/e2e/sky/village/activation.spec.ts',
  'portfolio/scripts/ci/playwright/1.txt',
  'portfolio/scripts/ci/playwright-report.ts',
  'portfolio/scripts/performance/live-budget.ts',
  'portfolio/playwright.config.ts',
  '.github/workflows/verify.yml',
  '.github/workflows/security.yml',
  'portfolio/public/media/image.jpg',
  'package.json',
  'portfolio/package.json',
  'studio/package.json',
  'studio/src/index.ts',
  'studio/tests/server.test.ts',
  'studio/tests/e2e/preview.spec.ts',
  'studio/src/server/setup.mjs',
  'studio/src/preview/other.ts',
  'studio/playwright.config.ts',
  'studio/src/client/app.js.bak',
  'studio/src/client/guide.md',
  'studio/src/client/.env',
  'studio/src/server/package.json',
  'studio/src/preview/vite.config.ts',
  'studio/src/preview/unreviewed/server.js',
  'studio/tests/../../portfolio/test.ts',
  'studio/src/client/app.js\n',
  'studio/.cache/app.js',
  'studio/new/unknown.ts',
  'scripts/showcase/capture.cjs',
  'package-lock.json',
  '.nvmrc',
  'portfolio/astro.config.mjs',
  '.github/workflows/quality.yml',
  'portfolio/scripts/ci/pr-scope.ts',
  'portfolio/scripts/links/rendered-links.ts',
  'docs/build.ts',
  'misc.md',
  'docs/a\nREADME.md',
])(
  'requires full verification for %s even alongside documentation and tooling',
  (path) => {
    expect(verificationScope([path])).toBe('full');
    expect(verificationScope([guide, path])).toBe('full');
    expect(verificationScope([links, guide, path])).toBe('full');
    expect(verificationScope([capture, guide, path])).toBe('full');
    expect(verificationScope([editor, path])).toBe('full');
  },
);

function diff(path: string, modes = '100644 100644', status = 'M') {
  return `:${modes} ${base} ${head} ${status}\0${path}\0`;
}

it('compares the complete PR with its merge base and sees changes beyond 300 files', () => {
  const git = vi.mocked(execFileSync);
  const pages = Array.from({ length: 301 }, (_, i) => diff(`docs/${i}.md`)).join('');
  git.mockReturnValueOnce(ancestor).mockReturnValueOnce(pages + diff(links));
  expect(pullRequestScope(base, head)).toBe('links');
  expect(git).toHaveBeenCalledWith(
    'git',
    ['merge-base', '--all', base, head],
    expect.anything(),
  );
  expect(git).toHaveBeenLastCalledWith(
    'git',
    ['diff', '--raw', '--no-abbrev', '--no-renames', '-z', ancestor, head, '--'],
    expect.anything(),
  );
  git.mockReturnValueOnce(ancestor).mockReturnValueOnce(pages + diff(capture));
  expect(pullRequestScope(base, head)).toBe('showcase');
  git
    .mockReturnValueOnce(ancestor)
    .mockReturnValueOnce(diff(editor, '000000 100644', 'A'));
  expect(pullRequestScope(base, head)).toBe('studio');
  git
    .mockReturnValueOnce(ancestor)
    .mockReturnValueOnce(pages + diff('portfolio/src/app.ts'));
  expect(pullRequestScope(base, head)).toBe('full');
});

it('rejects missing, ambiguous or incomplete diffs and non-regular changes', () => {
  const git = vi.mocked(execFileSync);
  expect(pullRequestScope('', head)).toBe('full');
  git.mockReturnValueOnce(ancestor + '\n' + base);
  expect(pullRequestScope(base, head)).toBe('full');
  for (const input of [
    '',
    diff(guide).slice(0, -1),
    diff(guide, '100644 120000', 'T'),
    diff(guide, '000000 120000', 'A'),
    diff(guide, '100644 100755'),
    diff(capture, '100644 000000', 'D'),
    diff(capture, '100644 120000', 'T'),
    diff(capture, '100644 100755'),
    diff(editor, '100644 120000', 'T'),
    diff(editor, '000000 120000', 'A'),
    diff(editor, '100644 100755'),
    diff(editor, '100644 000000', 'D') +
      diff('studio/src/client/view.js', '000000 100644', 'A'),
    diff(capture, '100644 000000', 'D') + diff(guide, '000000 100644', 'A'),
    diff(guide, '100644 000000', 'D') + diff(capture, '000000 100644', 'A'),
    diff('portfolio/src/app.ts', '100644 000000', 'D') +
      diff(guide, '000000 100644', 'A'),
  ]) {
    git.mockReturnValueOnce(ancestor).mockReturnValueOnce(input);
    expect(pullRequestScope(base, head)).toBe('full');
  }
  git.mockImplementationOnce(() => {
    throw new Error('unavailable');
  });
  expect(pullRequestScope(base, head)).toBe('full');
});

const job = z.object({
  defaults: z.object({ run: z.object({ 'working-directory': z.string() }) }).optional(),
  if: z.string().optional(),
  uses: z.string().optional(),
  needs: z.union([z.string(), z.array(z.string())]).optional(),
  steps: z
    .array(z.object({ run: z.string().optional(), if: z.string().optional() }))
    .default([]),
});
const jobs = z
  .object({
    jobs: z.object({
      scope: job,
      verification: job,
      focused: job,
      'focused-security': job,
      'quality-gate': job,
      'live-sync': job,
      visual: job,
    }),
  })
  .parse(
    parse(
      readFileSync(
        new URL('../../../../.github/workflows/quality.yml', import.meta.url),
        'utf8',
      ),
    ),
  ).jobs;

it('uses the base selector only for PRs and preserves security on each path', () => {
  for (const job of [jobs.focused, jobs.visual, jobs['live-sync']])
    expect(job.defaults?.run['working-directory']).toBe('portfolio');
  const selector = jobs.scope.steps.at(-1)?.run;
  expect(selector).toContain('checks=full');
  expect(selector).toContain('if [[ "$GITHUB_EVENT_NAME" == pull_request ]]');
  expect(selector).toContain('git show "$BASE_SHA:portfolio/scripts/ci/pr-scope.ts"');
  expect(jobs.verification.uses).toBe('./.github/workflows/verify.yml');
  expect(jobs.verification.if).toBe("needs.scope.outputs.checks == 'full'");
  expect(jobs['focused-security'].uses).toBe('./.github/workflows/security.yml');
  expect(jobs['focused-security'].if).toBe(jobs.focused.if);
  expect(jobs.focused.if).toBe(
    "github.event_name == 'pull_request' && needs.scope.outputs.checks != 'full'",
  );
  expect(jobs.focused.steps).toEqual(
    expect.arrayContaining([
      { run: 'npm run format:check' },
      { run: 'npx --no-install vitest run tests/unit/ci' },
      {
        run: 'npx --no-install vitest run tests/unit/release',
        if: "needs.scope.outputs.checks == 'release'",
      },
    ]),
  );
  expect(jobs.visual.if).toContain("needs.scope.outputs.checks == 'full' &&");
  expect(jobs['live-sync'].if).toContain("needs.scope.outputs.checks == 'release'");
  expect(
    jobs['live-sync'].steps.find(({ run }) => run === 'npm run lighthouse:check')?.if,
  ).toBe(jobs.verification.if);
});

it('requires the selected jobs and rejects any other result combination', () => {
  const gate = jobs['quality-gate'];
  expect(gate.needs).toEqual([
    'scope',
    'showcase',
    'verification',
    'focused',
    'focused-security',
    'live-sync',
    'visual',
    'studio',
    'external-links',
  ]);
  const script = gate.steps[0]?.run;
  expect(script).toContain('test "$SELECTED" = success');
  expect(script).toContain('full:success:success:skipped:skipped)');
  for (const scope of ['docs', 'links', 'release', 'showcase', 'studio']) {
    expect(script).toContain(scope + ':skipped:skipped:success:success');
  }
  expect(script).toContain(
    '*) echo "::error::Unexpected verification results for $CHECKS"; exit 1',
  );
  expect(script).toContain('test "$LINKS" = success');
  expect(script).toContain('test "$LINKS" = skipped');
  expect(script).toContain('test "$REQUIRED" = success');
  expect(script).toContain('test "$SCANS" = success');
  expect(script).toContain('Use a Conventional Commit pull request title.');
});
