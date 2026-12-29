// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { parse } from 'yaml';
import { z } from 'zod';

const job = z.object({
  if: z.string().optional(),
  uses: z.string().optional(),
  permissions: z.record(z.string(), z.string()).optional(),
  env: z.record(z.string(), z.string()).optional(),
  outputs: z.record(z.string(), z.string()).optional(),
  steps: z
    .array(z.object({ run: z.string().optional(), id: z.string().optional() }))
    .default([]),
});
function workflow(name: string) {
  const yaml = readFileSync(
    new URL('../../../.github/workflows/' + name + '.yml', import.meta.url),
    'utf8',
  );
  return z
    .object({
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
  expect(capture.steps).toEqual(
    expect.arrayContaining([
      { id: 'contracts', run: 'node --test scripts/showcase/contract.test.cjs' },
      { id: 'tests', run: 'node --test scripts/showcase/capture.test.cjs' },
      { id: 'render', run: 'node scripts/showcase/ci.cjs capture' },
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
