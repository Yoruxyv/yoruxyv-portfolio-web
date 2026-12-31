// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
const console = require('node:console');
const process = require('node:process');
const { Buffer } = require('node:buffer');
// The writer never executes the release, installs modules or launches a browser.
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { branch, repo, names, budget, limit } = require('./contract.cjs');
const { eventData, receipts, base } = require('./github.cjs');
const {
  normalizeManifest,
  checkFolder,
  checkMedia,
  checkRecord,
} = require('./generate.cjs');

function lease(oid, commit) {
  assert(oid === 'empty' || /^[a-f0-9]{40}$/.test(oid));
  assert.match(commit, /^[a-f0-9]{40}$/);
  const ref = 'refs/heads/' + branch;
  assert.equal(ref, 'refs/heads/chore/readme-showcase');
  return [
    'push',
    '--force-with-lease=' + ref + ':' + (oid === 'empty' ? '' : oid),
    'origin',
    commit + ':' + ref,
  ];
}
function authorize({ mode, run }, env, record, oid) {
  assert(
    env.GITHUB_ACTIONS === 'true' && env.SHOWCASE_PUBLISH === 'enabled' && env.GH_TOKEN,
  );
  assert(['auto', 'initialize', 'refresh'].includes(mode));
  assert.equal(oid, env.EXPECTED, 'Generated ref changed');
  assert.equal(
    oid === 'empty',
    mode === 'initialize',
    'Creation requires explicit initialization',
  );
  assert.equal(record.version, 2, 'Expected a new capture manifest');
  assert.equal(record.revision, env.REVISION);
  if (mode === 'auto') assert.equal(record.revision, run.head_sha);
}
function authenticatedGit(env) {
  const credential = Buffer.from('x-access-token:' + env.GH_TOKEN).toString('base64');
  return function git(args, input, binary = false) {
    const result = spawnSync('git', args, {
      input,
      timeout: 45000,
      encoding: binary ? 'buffer' : 'utf8',
      maxBuffer: limit,
      env: {
        PATH: env.PATH,
        HOME: env.HOME,
        GIT_TERMINAL_PROMPT: '0',
        GIT_AUTHOR_NAME: 'github-actions[bot]',
        GIT_AUTHOR_EMAIL: '41898282+github-actions[bot]@users.noreply.github.com',
        GIT_COMMITTER_NAME: 'github-actions[bot]',
        GIT_COMMITTER_EMAIL: '41898282+github-actions[bot]@users.noreply.github.com',
        GIT_CONFIG_COUNT: ['fetch', 'push'].includes(args[0]) ? '1' : '0',
        GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader',
        GIT_CONFIG_VALUE_0: 'AUTHORIZATION: basic ' + credential,
      },
    });
    assert.equal(
      result.status,
      0,
      'Git ' + args[0] + ' failed. Reconcile the ref before any retry.',
    );
    return binary ? result.stdout : result.stdout.trim();
  };
}

// A GitHub token does not silence third-party Git webhooks. This config belongs
// only to the generated snapshot and matches only this one branch.
const config =
  JSON.stringify({ git: { deploymentEnabled: { [branch]: false } } }) + '\n';

// Fetch only the named branch. An empty refmap leaves tracking refs alone.
function fetchSnapshot(git, oid) {
  assert.equal(
    git(['remote', 'get-url', 'origin']).replace(/\.git$/, ''),
    'https://github.com/' + repo,
  );
  git([
    'fetch',
    '--depth=1',
    '--no-tags',
    '--refmap=',
    'origin',
    'refs/heads/' + branch,
  ]);
  assert.equal(git(['rev-parse', 'FETCH_HEAD']), oid, 'Generated ref changed');
}
function checkTree(git, oid) {
  assert.equal(
    git(['cat-file', '-p', oid])
      .split('\n')
      .filter((l) => l.startsWith('parent ')).length,
    0,
  );
  const entries = git(['ls-tree', '-rt', '--format=%(objectmode) %(path)', oid])
    .split('\n')
    .sort();
  const pair = (dir) => [
    '040000 ' + dir,
    ...[...names, 'manifest.json'].map((name) => '100644 ' + dir + '/' + name),
  ];
  const expected = [...pair('current'), '100644 vercel.json'];
  if (entries.includes('040000 previous')) expected.push(...pair('previous'));
  assert.deepEqual(entries, expected.sort(), 'Unexpected generated tree');
  assert.equal(git(['show', oid + ':vercel.json']), config.trim());
}

// Read-only in both jobs. A skip needs the same evidence as a rollback source.
function verifyPublished(oid, record, cap, git = authenticatedGit(process.env)) {
  assert.match(oid, /^[a-f0-9]{40}$/);
  checkRecord(record, cap);
  fetchSnapshot(git, oid);
  checkTree(git, oid);
  assert.deepEqual(JSON.parse(git(['show', oid + ':current/manifest.json'])), record);
  const rollback = {};
  for (const file of record.files) {
    const bytes = git(
      ['cat-file', 'blob', oid + ':current/' + file.name],
      undefined,
      true,
    );
    checkMedia(file, bytes);
    rollback[file.name] = bytes;
  }
  return rollback;
}

function snapshot(git, files, oid, previous, cap) {
  assert.equal(
    git(['remote', 'get-url', '--push', 'origin']).replace(/\.git$/, ''),
    'https://github.com/' + repo,
  );
  const tree = (entries) => git(['mktree'], entries.sort().join('\n') + '\n');
  const pairTree = (pair) =>
    tree(
      [...names, 'manifest.json'].map((name) => {
        const blob = git(['hash-object', '-w', '--stdin'], pair[name]);
        return '100644 blob ' + blob + '\t' + name;
      }),
    );
  const current = pairTree(files);
  const guard = git(['hash-object', '-w', '--stdin'], config);
  const entries = [
    '040000 tree ' + current + '\tcurrent',
    '100644 blob ' + guard + '\tvercel.json',
  ];
  if (oid !== 'empty') {
    const rollback = verifyPublished(oid, previous, cap, git);
    const old = git(['rev-parse', oid + ':current']);
    assert.match(old, /^[a-f0-9]{40}$/);
    // A parentless snapshot would reintroduce the v1 finding at a new path and
    // commit. Keep both verified WebPs byte-for-byte and migrate only the JSON.
    let previousTree = old;
    if (previous.version === 1) {
      rollback['manifest.json'] =
        JSON.stringify(normalizeManifest(previous), null, 2) + '\n';
      previousTree = pairTree(rollback);
    }
    entries.push('040000 tree ' + previousTree + '\tprevious');
  }
  return tree(entries);
}
async function publish() {
  const env = process.env,
    ctx = eventData();
  const dir = path.join(env.RUNNER_TEMP, 'pair'),
    cap = budget('.');
  assert.match(env.PLANNED_KEY, /^[a-f0-9]{64}$/);
  const { record, digest, files } = checkFolder(dir, cap, env.PLANNED_KEY);
  assert.equal(digest, env.PAIR_DIGEST, 'Untrusted candidate digest');
  const { oid, record: previous } = await base();
  authorize(ctx, env, record, oid);
  const git = authenticatedGit(env);
  const tree = snapshot(git, files, oid, previous, cap);
  if (
    previous?.files.every((f, i) => f.sha256 === record.files[i].sha256) &&
    normalizeManifest(previous).inputSha256 === record.inputSha256
  ) {
    console.log('The verified media are already current.');
    return;
  }
  // No parents. The verified former pair becomes previous in the same update.
  const commit = git(
    ['commit-tree', tree],
    'chore: refresh verified README preview ' + record.inputSha256.slice(0, 12) + '\n',
  );
  if (String((await receipts(ctx.id))[0]?.id) !== env.FENCE) {
    console.log('A newer deployment receipt superseded this candidate.');
    return;
  }
  // The only remote mutation. Never delete first, force unconditionally or retry a stale lease.
  git(lease(oid, commit));
  const after = await base();
  assert.equal(after.oid, commit, 'Check the ref after an ambiguous publication');
  assert.deepEqual(after.record, record);
  console.log('Published showcase commit ' + commit);
}
module.exports = { lease, authorize, snapshot, verifyPublished };
if (require.main === module)
  publish().catch(() => {
    console.error(
      'Showcase writer stopped. Compare current and previous before a retry.',
    );
    process.exitCode = 1;
  });
