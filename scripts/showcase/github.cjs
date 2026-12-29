// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Metadata only. Neither this module nor the writer needs npm or a Vercel token.
const assert = require('node:assert/strict');
const process = require('node:process');
const fs = require('node:fs');
const path = require('node:path');
const { Buffer } = require('node:buffer');
const { execFileSync } = require('node:child_process');
const { repo, branch } = require('./contract.cjs');
const { fetch, AbortSignal } = globalThis;
const env = process.env;
const events = ['push', 'schedule', 'workflow_dispatch'];

function admit(run, id) {
  assert(Number.isSafeInteger(id) && Number.isSafeInteger(run.id));
  assert.equal(run.head_repository.full_name, repo);
  assert.equal(run.head_repository.id, id);
  assert.equal(run.head_branch, 'main');
  assert.equal(run.path, '.github/workflows/quality.yml');
  assert.equal(run.conclusion, 'success');
  assert(events.includes(run.event));
  assert.match(run.head_sha, /^[a-f0-9]{40}$/);
  return run;
}
function context(event, env) {
  assert.equal(env.GITHUB_REPOSITORY, repo);
  assert.equal(event.repository.full_name, repo);
  assert.equal(event.repository.default_branch, 'main');
  const owner = event.repository.owner.login,
    id = event.repository.id;
  assert.equal(owner, 'Yoruxyv');
  if (env.GITHUB_EVENT_NAME === 'pull_request') {
    const pr = event.pull_request;
    assert.equal(pr.head.repo.id, id);
    assert.equal(pr.base.ref, 'main');
    assert.equal(pr.user.login, owner);
    assert.equal(env.GITHUB_ACTOR, owner);
    return { id, mode: 'preview' };
  }
  assert.equal(env.GITHUB_REF, 'refs/heads/main');
  if (env.GITHUB_EVENT_NAME === 'workflow_run') {
    assert.equal(event.action, 'completed');
    return { id, mode: 'auto', run: admit(event.workflow_run, id) };
  }
  assert.equal(env.GITHUB_EVENT_NAME, 'workflow_dispatch');
  assert.equal(env.GITHUB_ACTOR, owner);
  const mode = event.inputs.mode;
  assert(['preview', 'refresh', 'initialize'].includes(mode));
  return { id, mode };
}
function eventData() {
  return context(JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH)), env);
}
async function get(suffix, optional = false) {
  assert(env.GH_TOKEN);
  const r = await fetch('https://api.github.com/repos/' + repo + '/' + suffix, {
    redirect: 'error',
    headers: {
      Authorization: 'Bearer ' + env.GH_TOKEN,
      Accept: 'application/vnd.github+json',
    },
    signal: AbortSignal.timeout(15000),
  });
  if (optional && r.status === 404) return null;
  assert.equal(r.status, 200, 'GitHub metadata unavailable (' + r.status + ')');
  return r.json();
}
function ordered(artifacts, id) {
  const list = artifacts.filter(
    (a) =>
      a.name === 'vercel-deployment' &&
      a.workflow_run?.head_branch === 'main' &&
      a.workflow_run.repository_id === id &&
      a.workflow_run.head_repository_id === id,
  );
  for (const a of list) {
    assert(Number.isFinite(Date.parse(a.created_at)) && Number.isSafeInteger(a.id));
    assert(Number.isSafeInteger(a.workflow_run.id));
  }
  return list.sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id,
  );
}
async function receipts(id) {
  const page = await get('actions/artifacts?name=vercel-deployment&per_page=100');
  return ordered(page.artifacts, id);
}
async function base() {
  const ref = await get('git/ref/heads/' + branch, true);
  if (!ref) return { oid: 'empty', record: null };
  assert.equal(ref.ref, 'refs/heads/' + branch);
  const oid = ref.object.sha;
  assert.match(oid, /^[a-f0-9]{40}$/);
  const entry = await get('contents/current/manifest.json?ref=' + oid);
  assert(entry.type === 'file' && entry.encoding === 'base64' && entry.size <= 8192);
  return { oid, record: JSON.parse(Buffer.from(entry.content, 'base64')) };
}
function artifact(files, name) {
  const found = files.filter((a) => a.name === name);
  assert.equal(found.length, 1, 'Expected one ' + name + ' artifact');
  const item = found[0];
  assert(!item.expired && Number.isSafeInteger(item.id), 'Missing or expired ' + name);
  return item;
}
// GitHub CLI extracts only the small receipt from an approved Quality run.
// Never log receipt contents or include them in the candidate.
function receipt(run) {
  const dir = fs.mkdtempSync(path.join(env.RUNNER_TEMP, 'showcase-proof-'));
  execFileSync(
    'gh',
    [
      'run',
      'download',
      String(run.id),
      '--repo',
      repo,
      '--name',
      'vercel-deployment',
      '--dir',
      dir,
    ],
    { timeout: 45000, stdio: 'ignore' },
  );
  assert.deepEqual(fs.readdirSync(dir), ['vercel-deployment.json']);
  const file = path.join(dir, 'vercel-deployment.json');
  const stat = fs.lstatSync(file);
  assert(stat.isFile() && stat.size <= 65536);
  return JSON.parse(fs.readFileSync(file));
}
async function verifiedSource(ctx, api = get, read = receipt) {
  const page = await api('actions/artifacts?name=vercel-deployment&per_page=100');
  const list = ordered(page.artifacts, ctx.id);
  // An automatic event may only use its own run. A preview or manual refresh
  // may pass over confirmed staging-only receipts, never failed promotions.
  if (ctx.run && list[0]?.workflow_run.id !== ctx.run.id) return null;
  for (const item of list.slice(0, 5)) {
    const ref = item.workflow_run;
    const run = admit(await api('actions/runs/' + ref.id), ctx.id);
    assert.equal(run.id, ref.id);
    assert.equal(run.head_sha, ref.head_sha);
    if (ctx.run) assert.equal(run.head_sha, ctx.run.head_sha);
    const files = await api('actions/runs/' + run.id + '/artifacts?per_page=100');
    assert(files.total_count <= 100);
    const proof = artifact(files.artifacts, 'vercel-deployment');
    assert.equal(proof.id, item.id);
    assert(proof.size_in_bytes > 0 && proof.size_in_bytes <= 65536);
    const data = read(run);
    assert.equal(data.revision, run.head_sha);
    if (data.state === 'staging-verified') {
      if (ctx.run) return null;
      continue;
    }
    assert.equal(data.state, 'production-verified', 'No verified production receipt');
    const release = artifact(files.artifacts, 'portfolio-production-release');
    assert(release.size_in_bytes > 0 && release.size_in_bytes <= 101_000_000);
    return {
      data,
      revision: run.head_sha,
      run: run.id,
      archive: release.id,
      fence: list[0].id,
    };
  }
  throw Error('No recent verified production archive. Keep the last preview.');
}
module.exports = { admit, context, eventData, ordered, verifiedSource, receipts, base };
