// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { z } from 'zod';

const defaults = z
  .object({
    run: z.object({ 'working-directory': z.string().optional() }).optional(),
  })
  .optional();
const job = z.object({
  defaults,
  if: z.string().optional(),
  uses: z.string().optional(),
  permissions: z.record(z.string(), z.string()).optional(),
  env: z.record(z.string(), z.string()).optional(),
  outputs: z.record(z.string(), z.string()).optional(),
  steps: z
    .array(
      z.object({
        run: z.string().optional(),
        id: z.string().optional(),
        'working-directory': z.string().optional(),
      }),
    )
    .default([]),
});
function workflow(name: string) {
  const yaml = readFileSync(
    new URL('../../../../.github/workflows/' + name + '.yml', import.meta.url),
    'utf8',
  );
  return z
    .object({
      defaults,
      on: z.record(z.string(), z.unknown()),
      jobs: z.record(z.string(), job),
      permissions: z.record(z.string(), z.string()),
    })
    .parse(parse(yaml));
}
const quality = workflow('quality');
const gate = job.parse(quality.jobs['quality-gate']);
const script = z.string().min(1).parse(gate.steps[0]?.run);
const bash =
  process.platform === 'win32'
    ? resolve(
        execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(),
        '../../../bin/bash.exe',
      )
    : 'bash';

// Exercise the actual GitHub bash step, including errexit. Do not inherit job credentials.
function accepts(overrides: Record<string, string> = {}) {
  const result = spawnSync(bash, ['-e', '-o', 'pipefail', '-s'], {
    input: script,
    timeout: 5000,
    env: {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      GITHUB_EVENT_NAME: 'pull_request',
      PR_TITLE: 'perf(ci): shorten showcase checks',
      SELECTED: 'success',
      CHECKS: 'showcase',
      FOCUSED: 'success',
      SECURITY: 'success',
      SCANS: 'success',
      LINKS: 'success',
      VERIFICATION: 'skipped',
      REQUIRED: '',
      VISUAL: 'skipped',
      STUDIO: 'skipped',
      STUDIO_VERIFIED: '',
      REQUIRE_LIVE: 'false',
      LIVE_SYNC: 'skipped',
      REQUIRE_SHOWCASE: 'true',
      SHOWCASE: 'success',
      CAPTURED: 'success',
      ...overrides,
    },
  });
  if (result.error) throw result.error;
  if (result.status !== 0 && result.status !== 1)
    throw new Error(result.stderr.toString());
  return result.status === 0;
}

it('requires full checks and capture when moving the showcase and its receipt reader', ({
  onTestFinished,
}) => {
  const cwd = mkdtempSync(resolve(tmpdir(), 'showcase-selector-'));
  onTestFinished(() => {
    rmSync(cwd, { recursive: true, force: true });
  });
  const select = quality.jobs.scope?.steps.find(({ id }) => id === 'select');
  const command = z.string().min(1).parse(select?.run);
  // Exercise the shell's actual path expansion against a base without the new selector.
  const output = execFileSync(bash, ['-e', '-o', 'pipefail', '-s'], {
    cwd,
    input: `
      git() {
        if [[ "$1" == cat-file ]]; then return 1; fi
        if [[ "$1" != diff ]]; then exit 2; fi
        printf '%s\\n' "$@"
        return 1
      }
      ${command}
    `,
    timeout: 5000,
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      GITHUB_EVENT_NAME: 'pull_request',
      GITHUB_OUTPUT: 'output',
      GITHUB_STEP_SUMMARY: 'summary',
    },
  }).split(/\r?\n/);
  expect(readFileSync(resolve(cwd, 'output'), 'utf8').trim().split(/\r?\n/)).toEqual([
    'checks=full',
    'showcase=true',
  ]);
  expect(output).toEqual(
    expect.arrayContaining([
      '--no-renames',
      '.github/workflows/readme-showcase.yml',
      '.github/workflows/showcase-capture.yml',
    ]),
  );
  for (const root of ['', 'portfolio/']) {
    expect(output).toContain(root + 'scripts/showcase/');
    expect(output).toContain(root + 'scripts/ci/deployment-receipt.ts');
    expect(output).toContain(root + 'scripts/ci/read-evidence.py');
  }
});

it('shares one read-only capture and keeps the writer outside the PR graph', () => {
  const release = workflow('readme-showcase');
  const worker = workflow('showcase-capture');
  const call = job.parse(quality.jobs.showcase);
  expect(Object.keys(release.on).sort()).toEqual(['workflow_dispatch', 'workflow_run']);
  expect(Object.keys(worker.on)).toEqual(['workflow_call']);
  expect(Object.keys(worker.jobs)).toEqual(['capture']);
  expect(call.uses).toBe('./.github/workflows/showcase-capture.yml');
  expect(release.jobs.capture?.uses).toBe(call.uses);
  expect(call.permissions).toEqual({ actions: 'read', contents: 'read' });
  expect(worker.permissions).toEqual(call.permissions);
  expect(call.if).toContain("needs.scope.outputs.showcase == 'true'");
  expect(call.if).toContain(
    'github.event.pull_request.head.repo.full_name == github.repository',
  );
  expect(call.if).toContain('github.actor == github.repository_owner');
  expect(gate.env).toMatchObject({
    REQUIRE_SHOWCASE: '${{ needs.scope.outputs.showcase }}',
    SHOWCASE: '${{ needs.showcase.result }}',
    CAPTURED: '${{ needs.showcase.outputs.verified }}',
  });
  expect(worker.on.workflow_call).toMatchObject({
    outputs: { verified: { value: '${{ jobs.capture.outputs.verified }}' } },
  });
  const capture = job.parse(worker.jobs.capture);
  const writer = job.parse(release.jobs.publish);
  for (const [file, task] of [
    [worker, capture],
    [release, writer],
  ] as const) {
    for (const step of task.steps.filter(({ run }) => run)) {
      expect(
        step['working-directory'] ??
          task.defaults?.run?.['working-directory'] ??
          file.defaults?.run?.['working-directory'] ??
          '.',
      ).toBe('.');
    }
  }
  expect(writer.steps.flatMap(({ run }) => (run ? [run] : []))).toEqual([
    'node portfolio/scripts/showcase/publish.cjs',
  ]);
  const install = capture.steps.find(({ run }) => run?.includes('npm ci'))?.run;
  expect(install).toContain('npm ci --ignore-scripts --no-audit --no-fund');
  expect(install).toContain(
    'npx --no-install --workspace=portfolio playwright install chromium --only-shell',
  );
  expect(capture.steps).toEqual(
    expect.arrayContaining([
      {
        id: 'contracts',
        run: 'node --test portfolio/scripts/showcase/contract.test.cjs',
      },
      { id: 'locate', run: 'node portfolio/scripts/showcase/ci.cjs locate' },
      { id: 'plan', run: 'node portfolio/scripts/showcase/ci.cjs plan' },
      { id: 'tests', run: 'node --test portfolio/scripts/showcase/capture.test.cjs' },
      { id: 'render', run: 'node portfolio/scripts/showcase/ci.cjs capture' },
    ]),
  );
  for (const step of ['contracts', 'tests', 'render']) {
    expect(capture.outputs?.verified).toContain(
      'steps.' + step + ".outcome == 'success'",
    );
  }
  expect(capture.outputs?.verified).toContain("steps.render.outputs.digest != ''");
  expect(capture.outputs?.verified).toContain(
    "steps.save.outputs.artifact-id != '' && steps.save.outcome",
  );
});

const full = {
  CHECKS: 'full',
  STUDIO: 'success',
  STUDIO_VERIFIED: 'success',
  VERIFICATION: 'success',
  REQUIRED: 'success',
  VISUAL: 'success',
  FOCUSED: 'skipped',
  SECURITY: 'skipped',
  SCANS: '',
  LINKS: 'skipped',
  REQUIRE_LIVE: 'true',
  LIVE_SYNC: 'success',
};
const unrelated = { REQUIRE_SHOWCASE: 'false', SHOWCASE: 'skipped', CAPTURED: '' };
const studio = {
  ...unrelated,
  CHECKS: 'studio',
  STUDIO: 'success',
  STUDIO_VERIFIED: 'success',
};

it('connects the Studio result and step evidence to the required gate', () => {
  expect(gate.env).toMatchObject({
    STUDIO: '${{ needs.studio.result }}',
    STUDIO_VERIFIED: '${{ needs.studio.outputs.verified }}',
  });
});

it('requires Studio evidence on full and isolated runs and rejects unexpected execution', () => {
  expect(accepts(studio)).toBe(true);
  expect(accepts({ ...studio, SECURITY: 'skipped' })).toBe(false);
  expect(accepts({ ...studio, LINKS: 'skipped' })).toBe(false);
  expect(accepts({ ...studio, GITHUB_EVENT_NAME: 'push' })).toBe(false);
  expect(accepts({ ...studio, CHECKS: 'docs' })).toBe(false);
  expect(accepts({ STUDIO: 'success', STUDIO_VERIFIED: 'success' })).toBe(false);
});

it.each(['STUDIO', 'STUDIO_VERIFIED'])(
  'rejects skipped, missing and unsuccessful %s',
  (key) => {
    for (const status of ['skipped', 'failure', 'cancelled', '']) {
      expect(accepts({ ...studio, [key]: status })).toBe(false);
      expect(accepts({ ...full, [key]: status })).toBe(false);
    }
  },
);

it('requires the trial for focused and mixed showcase changes, including its output', () => {
  expect(accepts()).toBe(true);
  expect(accepts(full)).toBe(true);
  expect(accepts(unrelated)).toBe(false);
  for (const key of ['SHOWCASE', 'CAPTURED']) {
    for (const status of ['skipped', 'failure', 'cancelled', '']) {
      expect(accepts({ [key]: status })).toBe(false);
      expect(accepts({ ...full, [key]: status })).toBe(false);
    }
  }
  for (const key of [
    'REQUIRE_SHOWCASE',
    'SELECTED',
    'FOCUSED',
    'SECURITY',
    'SCANS',
    'LINKS',
  ]) {
    expect(accepts({ [key]: '' })).toBe(false);
  }
  expect(accepts({ GITHUB_EVENT_NAME: 'push' })).toBe(false);
});

it('retains existing gate decisions and rejects unexpected job activity', () => {
  for (const scope of ['docs', 'links', 'release']) {
    expect(accepts({ ...unrelated, CHECKS: scope })).toBe(true);
    expect(accepts({ CHECKS: scope })).toBe(false);
  }
  expect(accepts({ ...unrelated, ...full })).toBe(true);
  expect(accepts({ ...unrelated, ...full, REQUIRED: '' })).toBe(false);
  expect(accepts({ ...unrelated, CHECKS: 'release', REQUIRE_LIVE: 'true' })).toBe(
    false,
  );
  expect(accepts({ PR_TITLE: 'invalid' })).toBe(false);
  expect(accepts({ LIVE_SYNC: 'success' })).toBe(false);
});
