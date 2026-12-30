// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { productionUrl, sha256, object } from '../release/vercel-release.ts';
import {
  artifact,
  deploymentEvidence,
  readEvidence,
} from '../ci/deployment-receipt.ts';
import { renderedInventory, servingHome } from './external-links.ts';
import { cvPath } from '#portfolio-site';

type Home = Awaited<ReturnType<typeof servingHome>>;

/** A successful build (even one with the correct SHA) is not proof of promotion.
 * Bind the same-run receipt, release bytes and inventory to the actual response. */
export function deployedInventory(
  home: Home,
  document: unknown,
  receipt: unknown,
  now = Date.now(),
) {
  const release = object(receipt);
  const inventory = object(document);
  const raw = inventory['manifest'];
  assert.equal(release['state'], 'production-verified');
  assert.equal(release['revision'], home.revision);
  assert(typeof raw === 'string');
  assert.equal(sha256(Buffer.from(raw)), release['manifestSha256']);
  const manifest = object(JSON.parse(raw));
  const revision = manifest['revision'];
  assert(typeof revision === 'string' && /^[a-f0-9]{40}$/.test(revision));
  assert.equal(revision, home.revision);
  assert.deepEqual(manifest['observations'], inventory['observations']);
  assert.deepEqual(manifest['observations'], release['observations']);
  const pages = object(manifest['pageSha256']);
  const digest = pages['index.html'];
  assert(typeof digest === 'string' && /^[a-f0-9]{64}$/.test(digest));
  assert.equal(digest, home.digest);
  const { urls, localFiles } = renderedInventory(document, home.revision, true, now);
  assert(localFiles && urls.length);
  const files = manifest['files'];
  assert(Array.isArray(files));
  const paths = new Map(
    files.map((value: unknown) => {
      const file = object(value);
      return [file['path'], file['sha256']];
    }),
  );
  assert.equal(paths.get('static/index.html'), home.digest);
  for (const file of localFiles) assert(paths.has('static/' + file));
  for (const file of Object.keys(pages)) {
    assert.equal(paths.get('static/' + file), pages[file]);
    assert(file.endsWith('index.html') && localFiles.includes(file));
    assert(urls.includes(productionUrl + file.slice(0, -'index.html'.length)));
  }
  assert(paths.has('static/' + cvPath));
  return {
    ...inventory,
    revision,
    digest,
    urls: [
      ...new Set([
        ...urls,
        productionUrl + cvPath,
        ...localFiles
          .filter((file) => !file.endsWith('.html'))
          .map((file) => productionUrl + file),
      ]),
    ],
  };
}

function gh(...args: string[]) {
  return execFileSync('gh', args, {
    encoding: 'utf8',
    timeout: 20_000,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

async function discover() {
  const output = process.env.GITHUB_OUTPUT;
  const repo = process.env.GITHUB_REPOSITORY;
  const branch = process.env.DEFAULT_BRANCH;
  assert(output && repo && branch);
  const home = await servingHome();
  const runs = gh(
    'run',
    'list',
    '--repo',
    repo,
    '--workflow',
    'quality.yml',
    '--branch',
    branch,
    '--commit',
    home.revision,
    '--status',
    'success',
    '--limit',
    '15',
    '--json',
    'databaseId,event,attempt',
    '--jq',
    '.[] | select(.event == "push" or .event == "schedule" or .event == "workflow_dispatch") | [.databaseId,.attempt] | @tsv',
  );
  // A manual staging run or a more recent rebuild of the same commit may
  // precede the actual deployment. Never execute files from a downloaded run.
  const api = (path: string): unknown =>
    JSON.parse(gh('api', 'repos/' + repo + '/' + path));
  for (const row of runs.trim().split(/\r?\n/).slice(0, 4)) {
    if (!/^\d+\t\d+$/.test(row)) continue;
    const [id, attempt] = row.split('\t').map(Number);
    assert(id && attempt);
    try {
      const { receipt, files } = await deploymentEvidence(
        { id, run_attempt: attempt, head_sha: home.revision },
        api,
      );
      const verified = deployedInventory(
        home,
        readEvidence(artifact(files, 'external-links-rendered'), repo),
        readEvidence(receipt, repo),
      );
      const dir = mkdtempSync(join(tmpdir(), 'published-links-'));
      const path = join(dir, 'verified.json');
      writeFileSync(path, JSON.stringify(verified));
      // Workflow outputs come from the verified release manifest. The public
      // page only establishes which release matches the serving deployment.
      appendFileSync(
        output,
        `inventory=${path}\nrevision=${verified.revision}\ndigest=${verified.digest}\n`,
      );
      console.log(
        `Verified serving release ${home.revision} from Quality run ${id}, attempt ${attempt}, receipt ${receipt.id}.`,
      );
      return;
    } catch {
      console.log(
        `Run ${id} attempt ${attempt} has no matching fresh production evidence.`,
      );
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await discover();
  } catch {
    console.log(
      'Could not establish the serving release. Continuing authored coverage.',
    );
  }
}
