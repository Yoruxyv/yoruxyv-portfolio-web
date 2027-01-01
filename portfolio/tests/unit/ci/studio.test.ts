// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { z } from 'zod';
import lock from '../../../../package-lock.json';
import root from '../../../../package.json';
import portfolio from '../../../package.json';

// Inspect metadata only. The portfolio must never load Studio code to check it.
const workspace = new URL('../../../../studio/', import.meta.url);
const editor = z
  .object({
    name: z.literal('@yoruxyv/studio'),
    private: z.literal(true),
    version: z.string(),
    engines: z.object({ node: z.string() }),
    scripts: z.record(z.string(), z.string()),
    devDependencies: z.record(z.string(), z.string()),
  })
  .parse(JSON.parse(readFileSync(new URL('package.json', workspace), 'utf8')));

it('registers a private workspace without install hooks or a second lockfile', () => {
  expect(root.workspaces).toEqual(['portfolio', 'studio']);
  expect(editor.engines).toEqual(root.engines);
  expect(lock.packages.studio).toMatchObject({
    name: editor.name,
    version: editor.version,
    engines: editor.engines,
  });
  expect(lock.packages.studio.devDependencies).toEqual(editor.devDependencies);
  expect(lock.packages['node_modules/@yoruxyv/studio']).toMatchObject({
    resolved: 'studio',
    link: true,
  });
  for (const name of ['package-lock.json', 'npm-shrinkwrap.json', 'binding.gyp'])
    expect(existsSync(new URL(name, workspace)), name).toBe(false);
  for (const name of Object.keys(editor.scripts))
    expect(name).not.toMatch(
      /^(?:(?:pre|post)?(?:install|prepare|publish|pack)|prepublishOnly|dependencies)$/,
    );
});

it('keeps Studio out of public dependency declarations and commands', () => {
  for (const manifest of [root, portfolio]) {
    const { scripts, ...metadata } = manifest;
    for (const [field, values] of Object.entries(metadata))
      if (
        /^(?:dependencies|devDependencies|peerDependencies|optionalDependencies)$/.test(
          field,
        )
      )
        expect(JSON.stringify(values), field).not.toMatch(
          /@yoruxyv\/studio|[/:]studio(?:[/"#]|$)/,
        );
    for (const [task, command] of Object.entries(scripts))
      if (manifest === portfolio || !/^studio(?::|$)/.test(task))
        expect(command, task).not.toMatch(/\bstudio\b/);
  }
});

it('keeps Studio tests in a read-only job isolated from the release and public browser matrix', () => {
  const workflow = new URL(
    '../../../../.github/workflows/quality.yml',
    import.meta.url,
  );
  const { studio, visual } = z
    .object({
      jobs: z.object({
        studio: z.looseObject({
          if: z.string(),
          container: z.object({ image: z.string(), options: z.string() }),
          steps: z.array(
            z.looseObject({
              uses: z.string().optional(),
              with: z.record(z.string(), z.unknown()).optional(),
            }),
          ),
        }),
        visual: z.object({ container: z.unknown() }),
      }),
    })
    .parse(parse(readFileSync(workflow, 'utf8'))).jobs;
  expect(studio.if.replace(/\s+/g, ' ')).toBe(
    "(github.event_name == 'pull_request' && (needs.scope.outputs.checks == 'full' || needs.scope.outputs.checks == 'studio')) || (github.event_name == 'workflow_dispatch' && inputs.release == 'quality')",
  );
  expect(studio['permissions']).toEqual({ contents: 'read' });
  expect(studio.container.image).toMatch(
    /^mcr\.microsoft\.com\/playwright@sha256:[a-f\d]{64}$/,
  );
  expect(studio.container).toEqual(visual.container);
  expect(JSON.stringify(studio)).not.toMatch(
    /secrets\.|github\.token|GH_TOKEN|GITHUB_TOKEN/,
  );
  const [checkout, setup, ...checks] = studio.steps;
  expect(checkout?.uses).toMatch(/^actions\/checkout@[a-f0-9]{40}$/);
  expect(checkout?.with?.['persist-credentials']).toBe(false);
  expect(setup?.uses).toMatch(/^actions\/setup-node@[a-f0-9]{40}$/);
  for (const step of checks.slice(1)) expect(step['env']).toEqual({ HOME: '/root' });
  expect(checks).toEqual([
    { run: 'npm ci --ignore-scripts --no-audit --no-fund' },
    expect.objectContaining({
      run: 'git config --global --add safe.directory "$GITHUB_WORKSPACE"',
    }),
    expect.objectContaining({ id: 'source', run: 'npm run studio:check' }),
    expect.objectContaining({
      id: 'browsers',
      run: 'npx --no-install --workspace=studio playwright install --only-shell chromium firefox webkit',
    }),
    expect.objectContaining({ id: 'preview', run: 'npm run studio:e2e' }),
  ]);
  expect(studio['outputs']).toEqual({
    verified:
      "${{ steps.source.outcome == 'success' && steps.browsers.outcome == 'success' && steps.preview.outcome }}",
  });
});
