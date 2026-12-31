// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Metadata only. Neither this module nor the writer needs npm or a Vercel token.
const assert = require('node:assert/strict');
const process = require('node:process');
const fs = require('node:fs');
const { Buffer } = require('node:buffer');
const { repo, branch } = require('./contract.cjs');
const {
  artifact,
  deploymentEvidence,
  readEvidence,
} = require('../ci/deployment-receipt.ts');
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
  const { fetch, AbortSignal } = globalThis;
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
  const data = await r.json();
  assert(
    data && typeof data === 'object' && !Array.isArray(data),
    'Invalid GitHub metadata',
  );
  return data;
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
  if (ref === null) return { oid: 'empty', record: null };
  assert.equal(ref.ref, 'refs/heads/' + branch);
  assert.equal(ref.object.type, 'commit');
  const oid = ref.object.sha;
  assert.match(oid, /^[a-f0-9]{40}$/);
  const entry = await get('contents/current/manifest.json?ref=' + oid, true);
  const message =
    'Check current/manifest.json against the last successful writer. Do not initialize an existing ref.';
  assert(
    entry?.type === 'file' &&
      entry.encoding === 'base64' &&
      Number.isSafeInteger(entry.size) &&
      entry.size > 0 &&
      entry.size <= 8192 &&
      typeof entry.content === 'string',
    message,
  );
  const bytes = Buffer.from(entry.content, 'base64');
  assert.equal(bytes.length, entry.size, message);
  try {
    const record = JSON.parse(bytes);
    assert(record && typeof record === 'object' && !Array.isArray(record));
    return { oid, record };
  } catch (cause) {
    throw new Error(message, { cause });
  }
}
function checkSupersession(data) {
  assert.match(data.supersededBy, /^[a-f0-9]{40}$/);
  assert.notEqual(data.supersededBy, data.revision);
  assert.match(data.manifestSha256, /^[a-f0-9]{64}$/);
  assert.equal(data.verification, undefined);
  if (
    'deploymentId' in data ||
    'deploymentUrl' in data ||
    'stagingVerification' in data
  ) {
    assert.match(data.deploymentId, /^dpl_[a-z0-9]+$/i);
    assert.match(data.deploymentUrl, /^https:\/\/[a-z0-9-]+\.vercel\.app\/$/);
    const check = data.stagingVerification;
    assert(Number.isSafeInteger(check?.attempts) && check.attempts > 0);
    assert.equal(check.deadlineExceeded, false);
  }
}
async function verifiedSource(ctx, api = get, read = readEvidence) {
  const page = await api('actions/artifacts?name=vercel-deployment&per_page=100');
  const list = ordered(page.artifacts, ctx.id);
  // An automatic event may only use its own run. A preview or manual refresh
  // may pass over confirmed non-publications, never failed promotions.
  if (ctx.run && list[0]?.workflow_run.id !== ctx.run.id) return null;
  // A staging-only rerun can contribute several receipts but only one source.
  const seen = new Set();
  for (const item of list) {
    if (seen.has(item.workflow_run.id)) continue;
    if (seen.size === 5) break;
    seen.add(item.workflow_run.id);
    const ref = item.workflow_run;
    const run = admit(await api('actions/runs/' + ref.id), ctx.id);
    assert.equal(run.id, ref.id);
    assert.equal(run.head_sha, ref.head_sha);
    if (ctx.run) {
      assert.equal(run.head_sha, ctx.run.head_sha);
      if (run.run_attempt !== ctx.run.run_attempt) return null;
    }
    const { receipt: proof, files } = await deploymentEvidence(run, api);
    assert.equal(proof.id, item.id);
    const data = read(proof, repo);
    assert.equal(data.revision, run.head_sha);
    if (data.state === 'superseded') checkSupersession(data);
    if (data.state === 'staging-verified' || data.state === 'superseded') {
      if (ctx.run) return null;
      continue;
    }
    assert.equal(data.state, 'production-verified', 'No verified production receipt');
    const release = artifact(files, 'portfolio-production-release');
    assert(release.size <= 101_000_000);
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
