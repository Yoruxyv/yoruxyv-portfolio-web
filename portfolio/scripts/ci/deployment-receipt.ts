// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

type Run = { id: number; run_attempt: number; head_sha: string };
type Metadata = Record<string, unknown>;
type Api = (path: string) => unknown;
const publication = 'Stage and publish verified Vercel release';

function page(value: unknown, key: 'jobs' | 'artifacts'): Metadata[] {
  assert(value && typeof value === 'object' && 'total_count' in value);
  const entries: unknown = Reflect.get(value, key);
  assert(
    Array.isArray(entries) &&
      entries.length === value.total_count &&
      entries.length <= 100,
  );
  return entries.map((entry: unknown) => {
    assert(entry && typeof entry === 'object' && !Array.isArray(entry));
    return Object.fromEntries(Object.entries(entry));
  });
}

export function artifact(files: Metadata[], name: string) {
  const found = files.filter((file) => file['name'] === name);
  assert.equal(found.length, 1, 'Expected one ' + name + ' artifact');
  const item = found[0];
  assert(item && item['expired'] === false, 'Missing or expired ' + name);
  const { id, size_in_bytes: size, digest } = item;
  assert(typeof id === 'number' && Number.isSafeInteger(id) && id > 0);
  assert(typeof size === 'number' && Number.isSafeInteger(size) && size > 0);
  return { id, size, digest, name };
}

// Artifact metadata identifies a run, not its attempt. A publication-only
// rerun reuses the original build but uploads a new receipt under the same name.
export async function deploymentEvidence(run: Run, api: Api) {
  assert(Number.isSafeInteger(run.id) && run.id > 0);
  assert(Number.isSafeInteger(run.run_attempt) && run.run_attempt > 0);
  const path = `actions/runs/${run.id}`;
  const files = page(await api(path + '/artifacts?per_page=100'), 'artifacts');
  let candidates = files;
  if (run.run_attempt > 1) {
    const jobs = page(
      await api(`${path}/attempts/${run.run_attempt}/jobs?per_page=100`),
      'jobs',
    );
    const publications = jobs.filter((job) => job['name'] === publication);
    assert.equal(
      publications.length,
      1,
      'Expected one deployment job for this attempt',
    );
    const job = publications[0];
    assert(
      job &&
        job['run_id'] === run.id &&
        job['run_attempt'] === run.run_attempt &&
        job['head_sha'] === run.head_sha &&
        job['conclusion'] === 'success',
      'Unverified deployment attempt',
    );
    candidates = during(job, files);
  }
  return { receipt: artifact(candidates, 'vercel-deployment'), files };
}

function during(job: Metadata, files: Metadata[]) {
  const start = Date.parse(String(job['started_at']));
  const end = Date.parse(String(job['completed_at']));
  return files.filter((file) => {
    const created = Date.parse(String(file['created_at']));
    return start <= created && created <= end;
  });
}

function ranPublication(job: Metadata, run: Run) {
  assert(job['run_id'] === run.id && job['head_sha'] === run.head_sha);
  if (job['conclusion'] === 'skipped') return false;
  const steps: unknown = job['steps'];
  assert(Array.isArray(steps));
  const matches = steps.filter(
    (step: Metadata) => step['name'] === 'Stage, smoke-test, and promote if enabled',
  );
  assert.equal(matches.length, 1, 'Ambiguous prior promotion step.');
  const step: unknown = matches[0];
  assert(step && typeof step === 'object' && 'conclusion' in step);
  return step.conclusion !== 'skipped';
}

function checkPriorReceipt(receipt: unknown, run: Run) {
  assert(
    receipt &&
      typeof receipt === 'object' &&
      'revision' in receipt &&
      receipt.revision === run.head_sha &&
      'state' in receipt &&
      typeof receipt.state === 'string' &&
      !('verification' in receipt),
    'Unverified prior receipt. Reconcile production before starting another release.',
  );
  assert(
    [
      'staged',
      'staging-verification-failed',
      'staging-verified',
      'superseded',
    ].includes(receipt.state),
    'Prior promotion possible. Reconcile production before starting another release.',
  );
}

/** Pin the unique build before staging. A manual rerun cannot turn a
 * potentially completed promotion into a successful pre-promotion skip. */
export function publicationInput(
  run: Run,
  api: Api,
  read: (file: ReturnType<typeof artifact>) => unknown,
) {
  assert(Number.isSafeInteger(run.id) && run.id > 0);
  assert(Number.isSafeInteger(run.run_attempt) && run.run_attempt > 0);
  const path = `actions/runs/${run.id}`;
  const files = page(api(path + '/artifacts?per_page=100'), 'artifacts');
  const release = artifact(files, 'portfolio-production-release');
  assert(
    typeof release.digest === 'string' && /^sha256:[a-f0-9]{64}$/.test(release.digest),
  );
  const prior = files.filter((file) => file['name'] === 'vercel-deployment');
  const checked = new Set<number>();
  if (run.run_attempt > 1) {
    const jobs = page(api(path + '/jobs?filter=all&per_page=100'), 'jobs');
    for (let attempt = 1; attempt < run.run_attempt; attempt++) {
      const matches = jobs.filter(
        (job) => job['name'] === publication && job['run_attempt'] === attempt,
      );
      const job = matches[0];
      assert(
        job && matches.length === 1,
        'Missing or ambiguous prior publication job.',
      );
      if (!ranPublication(job, run)) continue;
      const item = artifact(during(job, prior), 'vercel-deployment');
      checkPriorReceipt(read(item), run);
      assert(!checked.has(item.id));
      checked.add(item.id);
    }
  }
  assert.equal(checked.size, prior.length, 'Unattributed prior deployment evidence.');
  return release.id;
}

function download(path: string, maxBuffer: number) {
  return execFileSync('gh', ['api', path], {
    timeout: 20_000,
    maxBuffer,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
}

// Never let name-based extraction choose a different attempt. Verify the
// compressed bytes before opening the single bounded JSON member in memory.
export function readEvidence(
  item: ReturnType<typeof artifact>,
  repo: string,
  fetchZip = download,
): unknown {
  const receipt = item.name === 'vercel-deployment';
  assert(receipt || item.name === 'external-links-rendered');
  const limit = receipt ? 65_536 : 1_048_576;
  assert(item.size <= limit && typeof item.digest === 'string');
  const zip = fetchZip(`repos/${repo}/actions/artifacts/${item.id}/zip`, limit);
  assert.equal(zip.length, item.size);
  assert.equal(
    'sha256:' + createHash('sha256').update(zip).digest('hex'),
    item.digest,
    'Artifact digest mismatch',
  );
  const json = execFileSync(
    process.platform === 'win32' ? 'python' : 'python3',
    [
      '-I',
      '-B',
      fileURLToPath(new URL('./read-evidence.py', import.meta.url)),
      receipt ? 'vercel-deployment.json' : 'rendered-links.json',
      String(limit),
    ],
    {
      input: zip,
      timeout: 5000,
      maxBuffer: limit,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore'],
    },
  );
  return JSON.parse(json);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {
    GITHUB_REPOSITORY: repo,
    GITHUB_OUTPUT: output,
    GITHUB_SHA: sha,
  } = process.env;
  assert(repo && output && sha);
  if (process.env.GITHUB_EVENT_NAME === 'push')
    assert.equal(
      process.env.FORCED_PUSH,
      'false',
      'Reconcile forced or ambiguous main movement.',
    );
  const id = publicationInput(
    {
      id: Number(process.env.GITHUB_RUN_ID),
      run_attempt: Number(process.env.GITHUB_RUN_ATTEMPT),
      head_sha: sha,
    },
    (path) =>
      JSON.parse(download(`repos/${repo}/${path}`, 4_194_304).toString()) as unknown,
    (file) => readEvidence(file, repo),
  );
  appendFileSync(output, `archive=${id.toFixed(0)}\n`);
}
