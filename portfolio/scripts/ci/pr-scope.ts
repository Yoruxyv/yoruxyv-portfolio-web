// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const docs =
  /^(?:README(?:\.id|\.zh-CN)?|studio\/README|CHANGELOG|CONTRIBUTING|SECURITY|docs\/(?:[\w-]+\/)*[\w.-]+)\.md$/;
// Only the isolated editor's source and tests. New directories, install inputs,
// config files and any change crossing the workspace boundary require full CI.
const studio =
  /^studio\/(?:src\/(?:client|editorial|preview(?:\/bindings)?|server)\/[a-zA-Z][\w-]*\.(?:js|css|html|svg)|tests\/(?:(?:(?:e2e|unit)\/)?[a-zA-Z][\w-]*\.(?:test|spec)\.js|preview-(?:parity|refresh)\.js))$/;
const links = new Set([
  'portfolio/scripts/links/external-links.ts',
  'portfolio/tests/unit/ci/ci-stability.test.ts',
]);
const release = new Set([
  'portfolio/scripts/release/vercel-publish.ts',
  'portfolio/scripts/release/vercel-release.ts',
  'portfolio/tests/unit/release/vercel-deployment.test.ts',
  'portfolio/tests/unit/ci/release.test.ts',
]);

// Only the offline worker and tests. The planner and every module loaded by
// the credentialed writer (including generate.cjs) stay under full verification.
const showcase = new Set([
  'portfolio/scripts/showcase/adapter.cjs',
  'portfolio/scripts/showcase/capture.cjs',
  'portfolio/scripts/showcase/capture.test.cjs',
  'portfolio/scripts/showcase/contract.test.cjs',
  'portfolio/scripts/showcase/encode.cjs',
  'portfolio/scripts/showcase/validate.cjs',
]);

/** Only ordinary Markdown and one known tooling area may share a focused run. */
export function verificationScope(paths: string[]) {
  if (!paths.length) return 'full';
  const code = paths.filter((path) => !docs.test(path));
  if (!code.length) return 'docs';
  if (paths.every((path) => path === 'studio/README.md' || studio.test(path)))
    return 'studio';
  if (code.every((path) => links.has(path))) return 'links';
  if (code.every((path) => release.has(path))) return 'release';
  if (code.every((path) => showcase.has(path))) return 'showcase';
  return 'full';
}

/** Read both sides of renames without path quoting or the hosted file-list limit. */
export function pullRequestScope(base: string, head: string) {
  if (![base, head].every((sha) => /^[a-f0-9]{40}$/.test(sha))) return 'full';
  try {
    const git = (...args: string[]) =>
      execFileSync('git', args, {
        encoding: 'utf8',
        timeout: 15_000,
        maxBuffer: 8 * 1024 * 1024,
      });
    const ancestor = git('merge-base', '--all', base, head).trim();
    if (!/^[a-f0-9]{40}$/.test(ancestor)) return 'full';
    const fields = git(
      'diff',
      '--raw',
      '--no-abbrev',
      '--no-renames',
      '-z',
      ancestor,
      head,
      '--',
    ).split('\0');
    if (fields.pop() !== '' || fields.length % 2) return 'full';
    const paths: string[] = [];
    for (let i = 0; i < fields.length; i += 2) {
      // Deletions (including rename sources), symlinks and mode changes need full CI.
      const path = fields[i + 1];
      if (
        !path ||
        !/^:(?:100644|000000) 100644 [a-f0-9]{40} [a-f0-9]{40} [AM]$/.test(
          fields[i] ?? '',
        )
      )
        return 'full';
      paths.push(path);
    }
    return verificationScope(paths);
  } catch {
    console.warn(
      '::warning::Unable to read the complete PR diff. Running full verification.',
    );
    return 'full';
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(pullRequestScope(process.env.BASE_SHA ?? '', process.env.HEAD_SHA ?? ''));
}
