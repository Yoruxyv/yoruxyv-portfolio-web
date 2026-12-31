// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Buffer } = require('node:buffer');
const process = require('node:process');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const {
  repo,
  branch,
  names,
  recipe,
  releaseIdentity,
  readRegular,
  checkSize,
  signature,
  budget,
  hash,
  schedule,
} = require('./contract.cjs');
const { base, context, verifiedSource } = require('./github.cjs');
const { plan, outputValue } = require('./ci.cjs');
const { authorize, lease, snapshot, verifyPublished } = require('./publish.cjs');
const { normalizeManifest, checkFolder, checkMedia } = require('./generate.cjs');
const cap = budget('.');
const revision = 'a'.repeat(40),
  owner = 'Yoruxyv';
const run = {
  head_repository: { full_name: repo, id: 10 },
  head_branch: 'main',
  head_sha: revision,
  id: 80,
  run_attempt: 1,
  path: '.github/workflows/quality.yml',
  conclusion: 'success',
  event: 'schedule',
};
const event = {
  action: 'completed',
  repository: {
    full_name: repo,
    default_branch: 'main',
    owner: { login: owner },
    id: 10,
  },
  workflow_run: run,
};
const env = {
  GITHUB_REPOSITORY: repo,
  GITHUB_REF: 'refs/heads/main',
  GITHUB_EVENT_NAME: 'workflow_run',
};
const proof = {
  revision,
  state: 'production-verified',
  deploymentId: 'dpl_Example',
  verification: { attempts: 1, deadlineExceeded: false },
};
const receipt = {
  id: 111,
  name: 'vercel-deployment',
  created_at: '2026-01-01T01:00:00Z',
  size_in_bytes: 512,
  expired: false,
  digest: 'sha256:' + 'c'.repeat(64),
  workflow_run: {
    id: run.id,
    repository_id: 10,
    head_repository_id: 10,
    head_branch: 'main',
    head_sha: revision,
  },
};
const archive = {
  id: 110,
  name: 'portfolio-production-release',
  size_in_bytes: 12_000_000,
  expired: false,
};
const files = [receipt, archive];
const superseded = {
  revision,
  manifestSha256: 'c'.repeat(64),
  state: 'superseded',
  supersededBy: 'b'.repeat(40),
};

test('accept owner review only, reject untrusted completions and dispatches', () => {
  assert.equal(context(event, env).mode, 'auto');
  for (const bad of [
    { event: 'pull_request' },
    { head_branch: 'test' },
    { conclusion: 'failure' },
    { path: 'other' },
    { head_repository: { full_name: repo, id: 11 } },
  ]) {
    assert.throws(() => context({ ...event, workflow_run: { ...run, ...bad } }, env));
  }
  const pr = {
    ...event,
    pull_request: {
      head: { repo: { id: 10 } },
      base: { ref: 'main' },
      user: { login: owner },
    },
  };
  const review = { ...env, GITHUB_EVENT_NAME: 'pull_request', GITHUB_ACTOR: owner };
  assert.equal(context(pr, review).mode, 'preview');
  assert.throws(() => context(pr, { ...review, GITHUB_ACTOR: 'someone' }));
  assert.throws(() =>
    context(
      { ...event, inputs: { mode: 'initialize' } },
      {
        ...review,
        GITHUB_EVENT_NAME: 'workflow_dispatch',
        GITHUB_REF: 'refs/heads/other',
      },
    ),
  );
});
function api(list = [receipt], artifacts = files, current = run) {
  return async (url) => {
    if (url.startsWith('actions/artifacts?')) return { artifacts: list };
    if (url.endsWith('/artifacts?per_page=100'))
      return { total_count: artifacts.length, artifacts };
    return current;
  };
}
test('bind receipt and release to one trusted workflow run and skip staging', async () => {
  const ctx = context(event, env);
  const selected = await verifiedSource(ctx, api(), () => proof);
  assert.equal(selected.archive, archive.id);
  assert.equal(selected.fence, receipt.id);
  assert.equal(
    await verifiedSource(ctx, api(), () => ({ ...proof, state: 'staging-verified' })),
    null,
  );
  assert.equal(await verifiedSource(ctx, api([]), () => proof), null);
  await assert.rejects(
    verifiedSource(ctx, api(), () => ({ ...proof, state: 'promoted' })),
  );
  await assert.rejects(
    verifiedSource(ctx, api(), () => ({ ...proof, revision: 'b'.repeat(40) })),
  );
  for (const bad of [
    [receipt],
    [receipt, archive, archive],
    [receipt, { ...archive, expired: true }],
    [{ ...receipt, id: 115 }, archive],
  ]) {
    await assert.rejects(verifiedSource(ctx, api([receipt], bad), () => proof));
  }
});
test('a superseded run cannot publish or borrow another run’s production proof', async () => {
  const ctx = context(event, env);
  const older = {
    ...receipt,
    id: 100,
    created_at: '2025-12-31T23:00:00Z',
    workflow_run: { ...receipt.workflow_run, id: 79 },
  };
  const lookup = (url) =>
    url.includes('runs/79')
      ? api([], [older, archive], { ...run, id: 79 })(url)
      : api([older, receipt])(url);
  const read = (item) => (item.id === older.id ? proof : superseded);
  assert.equal(await verifiedSource(ctx, lookup, read), null);
  const staged = {
    ...superseded,
    deploymentId: 'dpl_stage',
    deploymentUrl: 'https://fixture.vercel.app/',
    stagingVerification: { attempts: 1, deadlineExceeded: false },
  };
  assert.equal(await verifiedSource(ctx, lookup, () => staged), null);
  const manual = await verifiedSource({ mode: 'preview', id: 10 }, lookup, read);
  assert.equal(manual.run, 79);
  assert.equal(manual.fence, receipt.id);
  for (const bad of [
    { supersededBy: revision },
    { supersededBy: 'invalid' },
    { manifestSha256: null },
    { verification: proof.verification },
    { deploymentId: 'dpl_stage' },
    { ...staged, stagingVerification: { attempts: 1, deadlineExceeded: true } },
  ])
    await assert.rejects(
      verifiedSource(ctx, lookup, () => ({ ...superseded, ...bad })),
    );
});
test('use the successful deployment job even when the failed receipt has the larger ID', async () => {
  const retry = { ...run, run_attempt: 2 };
  const ctx = context({ ...event, workflow_run: retry }, env);
  const failed = { ...receipt, id: 18216665280, created_at: '2026-12-30T05:52:43Z' };
  const success = { ...receipt, id: 18216455358, created_at: '2026-12-30T05:59:02Z' };
  const job = {
    name: 'Stage and publish verified Vercel release',
    run_id: retry.id,
    run_attempt: 2,
    head_sha: revision,
    conclusion: 'success',
    started_at: '2026-12-30T05:58:27Z',
    completed_at: '2026-12-30T05:59:05Z',
  };
  const locate = (items, current = job, read = () => proof) =>
    verifiedSource(
      ctx,
      (url) => {
        if (url === 'actions/runs/80/attempts/2/jobs?per_page=100')
          return { total_count: 1, jobs: [current] };
        return api(items, [...items, archive], retry)(url);
      },
      read,
    );
  for (const items of [
    [failed, success],
    [success, failed],
  ]) {
    const selected = await locate(items, job, (item) => {
      assert.equal(item.id, success.id);
      return proof;
    });
    assert.equal(selected.fence, success.id);
    assert.equal(selected.archive, archive.id);
  }
  // A failed or missing current receipt must never revive an earlier success.
  assert.equal(await locate([failed, success], job, () => superseded), null);
  await assert.rejects(
    locate([failed, success], job, (item) =>
      item.id === success.id
        ? { ...proof, state: 'production-verification-failed' }
        : proof,
    ),
  );
  for (const items of [
    [failed],
    [failed, { ...success, expired: true }],
    [success, { ...success, id: 114 }],
  ])
    await assert.rejects(locate(items));
  for (const change of [
    { run_attempt: 1 },
    { head_sha: 'b'.repeat(40) },
    { conclusion: 'failure' },
  ])
    await assert.rejects(locate([failed, success], { ...job, ...change }));
});
test('a later deployment at the same SHA supersedes an out-of-order completion', async () => {
  const newer = {
    ...receipt,
    id: 112,
    workflow_run: { ...receipt.workflow_run, id: 81 },
  };
  assert.equal(
    await verifiedSource(context(event, env), api([receipt, newer]), () =>
      assert.fail(),
    ),
    null,
  );
});
test('receipt digest, deployment identity, deadline and HTML digest are mandatory', () => {
  const manifest = JSON.stringify({
    revision,
    files: [{ path: 'static/index.html', sha256: hash('ok') }],
    pageSha256: { 'index.html': hash('ok') },
  });
  const data = { ...proof, manifestSha256: hash(manifest) };
  assert.equal(releaseIdentity(data, manifest, revision).revision, revision);
  for (const change of [
    { deploymentId: 'bad' },
    { revision: 'c'.repeat(40) },
    { state: 'staged' },
    { state: 'superseded' },
    { verification: { attempts: 1, deadlineExceeded: true } },
  ]) {
    assert.throws(() => releaseIdentity({ ...data, ...change }, manifest, revision));
  }
  assert.throws(() => releaseIdentity(data, manifest + ' ', revision));
  const invalid = manifest.replace(hash('ok'), hash('bad'));
  assert.throws(() =>
    releaseIdentity({ ...data, manifestSha256: hash(invalid) }, invalid, revision),
  );
});
function source() {
  const html =
    '<html lang="en"><link href="/_astro/Portfolio.css"><body><header id="site-header"><a href="/tree/' +
    revision +
    '"></a></header><section id="top"><h1 id="hero-title"></h1>51 merged contributions</section>';
  const keys = [
    '/_astro/Portfolio.css',
    '/_astro/Portfolio.js',
    '/_astro/stage.1.js',
    '/_astro/manrope.woff2',
    ...[
      'painting-shader.glsl',
      'painting-depth.png',
      'starry-night-1080.avif',
      'starry-night-1440.avif',
    ].map((n) => '/media/' + n),
  ];
  return {
    html,
    revision,
    index: Object.fromEntries(keys.map((k) => [k, { key: hash(k) }])),
  };
}
function manifest(key = signature(source())) {
  return {
    version: 1,
    recipe,
    key,
    revision,
    frames: 240,
    durationMs: 4000,
    htmlSha256: hash('html'),
    contributions: 51,
    module: { original: hash('before'), supplied: hash('after') },
    files: names.map((name) => ({ name, bytes: 100, sha256: hash(name) })),
  };
}
test('unchanged release skips before install, visible changes and explicit requests wake capture', (t) => {
  const input = source(),
    key = signature(input),
    previous = manifest(key);
  const html = input.html;
  const next = 'd'.repeat(40);
  assert.equal(signature({ ...input, html: html + '<footer>changed</footer>' }), key);
  assert.equal(
    signature({ ...input, revision: next, html: html.replace(revision, next) }),
    key,
  );
  const verify = t.mock.fn();
  assert.equal(plan('auto', previous, cap, key, verify), false);
  assert.equal(verify.mock.callCount(), 1);
  assert.equal(plan('refresh', previous, cap, key, verify), true);
  for (const mode of ['auto', 'refresh'])
    assert.throws(() => plan(mode, null, cap, key), /mode=initialize/);
  assert.throws(() => plan('initialize', previous, cap, key), /already exists/);
  assert(plan('initialize', null, cap, key));
  assert(plan('preview', null, cap, key));
  assert(
    plan(
      'auto',
      previous,
      cap,
      signature({ ...input, html: html.replace('51 merged', '52 merged') }),
      verify,
    ),
  );
  for (const k of Object.keys(input.index))
    assert.notEqual(
      signature({ ...input, index: { ...input.index, [k]: { key: hash('new') } } }),
      key,
    );
  assert.throws(() => plan('auto', previous, { pairLimit: 199 }, key, verify));
  assert.equal(verify.mock.callCount(), 1);
});
test('v1 and v2 compare the same input and reject ambiguous manifests', (t) => {
  const legacy = manifest();
  const current = normalizeManifest(legacy);
  assert.equal(current.version, 2);
  assert.equal(current.inputSha256, legacy.key);
  assert(!Object.hasOwn(current, 'key'));
  const verify = t.mock.fn();
  assert.equal(plan('auto', current, cap, legacy.key, verify), false);
  assert.equal(verify.mock.callCount(), 1);
  assert.equal(plan('refresh', current, cap, legacy.key), true);
  assert.equal(plan('auto', current, cap, hash('changed')), true);
  for (const bad of [
    { ...legacy, inputSha256: legacy.key },
    { ...current, key: legacy.key },
    { ...current, version: 3 },
    { ...current, version: 1 },
    { ...legacy, version: 2 },
    { ...legacy, key: [legacy.key] },
    { ...current, inputSha256: 'invalid' },
  ])
    assert.throws(() => plan('auto', bad, cap, legacy.key, verify));
  assert.equal(verify.mock.callCount(), 1);
});
test('only a ref 404 can signal absence, never a broken manifest or API failure', async (t) => {
  const token = process.env.GH_TOKEN;
  t.after(() => {
    if (token === undefined) delete process.env.GH_TOKEN;
    else process.env.GH_TOKEN = token;
  });
  process.env.GH_TOKEN = 'fixture';
  const ref = {
    ref: 'refs/heads/' + branch,
    object: { type: 'commit', sha: revision },
  };
  const file = (body) => ({
    type: 'file',
    encoding: 'base64',
    size: Buffer.byteLength(body),
    content: Buffer.from(body).toString('base64'),
  });
  const entry = file(JSON.stringify(manifest()));
  const root = 'https://api.github.com/repos/' + repo + '/';
  let head = ref,
    current = entry;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.redirect, 'error');
    const lookup = url === root + 'git/ref/heads/' + branch;
    if (!lookup)
      assert.equal(url, root + 'contents/current/manifest.json?ref=' + revision);
    const value = lookup ? head : current;
    return typeof value === 'number'
      ? { status: value }
      : { status: 200, json: () => value };
  });
  assert.deepEqual(await base(), { oid: revision, record: manifest() });
  for (head of [401, 403, 429, 502, null, [], {}, { ...ref, ref: 'refs/heads/main' }])
    await assert.rejects(base());
  head = 404;
  assert.deepEqual(await base(), { oid: 'empty', record: null });
  head = ref;
  for (current of [
    401,
    404,
    503,
    null,
    {},
    file('null'),
    file('{'),
    { ...entry, size: 1 },
  ])
    await assert.rejects(base());
});
test('the gallery includes both files, with no extra byte or invalid frame rate', (t) => {
  assert.equal(cap.limit, 16777216);
  assert.equal(checkSize(cap, cap.pairLimit - 1, 1), 0);
  assert.throws(() => checkSize(cap, cap.pairLimit, 1));
  const current = manifest(),
    verify = t.mock.fn();
  for (const bad of [
    ...[120, 144, 180, 239, 241].map((frames) => ({ frames })),
    { durationMs: 3999 },
  ])
    assert.throws(() => plan('auto', { ...current, ...bad }, cap, current.key, verify));
  assert.equal(verify.mock.callCount(), 0);
  assert.equal(schedule().length, 240);
  assert.equal(
    schedule().reduce((a, b) => a + b),
    4000,
  );
  assert.deepEqual(new Set(schedule()), new Set([16, 17]));
});
test('only typed IDs and canonical digests can enter Actions command files', () => {
  for (const name of ['run', 'fence', 'archive']) {
    assert.equal(outputValue(name, 18155088030), '18155088030');
    for (const value of [0, null, [], '11', 1.5, 2 ** 53, -1, '1\ninjected=true'])
      assert.throws(() => outputValue(name, value));
  }
  const sha = '0'.repeat(39) + 'a';
  assert.equal(outputValue('revision', sha), sha);
  assert.equal(outputValue('expected', 'empty'), 'empty');
  assert.equal(outputValue('expected', sha), sha);
  for (const name of ['digest', 'key']) {
    assert.equal(outputValue(name, hash('proof')), hash('proof'));
    assert.throws(() => outputValue(name, sha));
  }
  for (const value of [
    sha + '\n',
    sha + '\rinject=true',
    sha.toUpperCase(),
    [sha],
    'empty',
    hash(sha),
  ])
    assert.throws(() => outputValue('revision', value));
  assert.throws(() => outputValue('unexpected', sha));
});

test('manual initialization, preview isolation and optimistic leases', () => {
  const base = {
    GITHUB_ACTIONS: 'true',
    GH_TOKEN: 'test',
    SHOWCASE_PUBLISH: 'enabled',
    EXPECTED: 'empty',
    REVISION: revision,
  };
  const init = { mode: 'initialize' },
    record = normalizeManifest(manifest());
  assert.throws(() => authorize(init, base, manifest(), 'empty'));
  authorize(init, base, record, 'empty');
  for (const mode of ['preview', 'auto', 'refresh'])
    assert.throws(() => authorize({ mode }, base, record, 'empty'));
  assert.throws(() =>
    authorize(init, { ...base, SHOWCASE_PUBLISH: '' }, record, 'empty'),
  );
  assert.throws(() => authorize(init, base, record, revision));
  assert.throws(
    () => authorize(init, { ...base, EXPECTED: revision }, record, revision),
    /explicit initialization/,
  );
  assert.throws(
    () =>
      authorize(
        { mode: 'auto', run },
        { ...base, EXPECTED: revision },
        record,
        'b'.repeat(40),
      ),
    /ref changed/,
  );
  authorize({ mode: 'auto', run }, { ...base, EXPECTED: revision }, record, revision);
  const ref = 'refs/heads/chore/readme-showcase';
  assert.deepEqual(lease('empty', revision), [
    'push',
    '--force-with-lease=' + ref + ':',
    'origin',
    revision + ':' + ref,
  ]);
  assert.equal(
    lease(revision, revision)[1],
    '--force-with-lease=' + ref + ':' + revision,
  );
  assert.throws(() => lease('main', revision));
});

// Minimal RIFF envelopes exercise the dependency-free writer. Only the capture
// job validates decoded pixels. No test needs a network, token or Git ref.
function media(animated) {
  const b = Buffer.alloc(animated ? 44 + 240 * 26 : 30);
  b.write('RIFF');
  b.writeUInt32LE(b.length - 8, 4);
  b.write('WEBP', 8);
  if (animated) {
    b.write('VP8X', 12);
    b.writeUIntLE(959, 24, 3);
    b.writeUIntLE(545, 27, 3);
    b.write('ANIM', 30);
    schedule().forEach((ms, i) => {
      const p = 44 + i * 26;
      b.write('ANMF', p);
      b.writeUInt32LE(18, p + 4);
      b.writeUIntLE(ms, p + 20, 3);
    });
  } else {
    b.write('VP8 ', 12);
    b.writeUInt32LE(10, 16);
    b.writeUInt16LE(1440, 26);
    b.writeUInt16LE(819, 28);
  }
  return b;
}
function candidate(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'showcase-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const record = normalizeManifest(manifest());
  const data = [media(true), media(false)];
  for (const [i, file] of record.files.entries()) {
    file.bytes = data[i].length;
    file.sha256 = hash(data[i]);
    fs.writeFileSync(path.join(dir, file.name), data[i]);
  }
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(record));
  return { dir, record, data };
}
test('missing, corrupt, mismatched and extraneous candidate files stop before writing', (t) => {
  const { dir, record, data } = candidate(t);
  assert.deepEqual(checkFolder(dir, cap, record.inputSha256).record, record);
  assert.throws(() => checkFolder(dir, cap, hash('other')));
  const animation = path.join(dir, names[0]);
  fs.unlinkSync(animation);
  assert.throws(() => checkFolder(dir, cap));
  data[0][64] = 0;
  fs.writeFileSync(animation, data[0]);
  assert.throws(() => checkFolder(dir, cap));
  assert.throws(() =>
    checkMedia({ ...record.files[0], sha256: hash(data[0]) }, data[0]),
  );
  fs.writeFileSync(path.join(dir, 'extra'), 'unexpected');
  assert.throws(() => checkFolder(dir, cap));
});
test('a growing or oversized file fails within the original read bound', (t) => {
  const { dir, data } = candidate(t);
  const file = path.join(dir, names[1]);
  const size = data[1].length;
  assert.throws(() => readRegular(file, size - 1), /oversized/);
  assert.deepEqual(readRegular(file, size), data[1]);
  const read = fs.readSync;
  const intercepted = t.mock.method(
    fs,
    'readSync',
    (...args) => {
      assert.equal(typeof args[0], 'number');
      fs.appendFileSync(file, 'extra');
      return read(...args);
    },
    { times: 1 },
  );
  assert.throws(() => readRegular(file, size), /changed while reading/);
  assert.equal(intercepted.mock.callCount(), 1);
});

test('the writer keeps the validated bytes even if the artifact paths are replaced', (t) => {
  const { dir, record, data } = candidate(t);
  const verified = checkFolder(dir, cap, record.inputSha256);
  const expected = [...data, fs.readFileSync(path.join(dir, 'manifest.json'))];
  for (const n of [...names, 'manifest.json']) {
    const file = path.join(dir, n);
    fs.unlinkSync(file);
    fs.writeFileSync(file, 'replacement');
  }
  const blobs = [];
  function git(args, input) {
    if (args[0] === 'remote') return 'https://github.com/' + repo;
    if (args[0] === 'hash-object') blobs.push(input);
    else assert.equal(args[0], 'mktree');
    return revision;
  }
  snapshot(git, verified.files, 'empty', null, cap);
  assert.deepEqual(blobs.slice(0, 3), expected);
});

const layout = [
  '040000 current',
  '100644 current/living-painting.webp',
  '100644 current/starry-night-hero.webp',
  '100644 current/manifest.json',
  '100644 vercel.json',
];
test('unchanged inputs require the observed root, exact tree, manifest and both WebPs', (t) => {
  const { record, data } = candidate(t);
  let entries = layout,
    head = revision,
    stored = record;
  const guard = JSON.stringify({ git: { deploymentEnabled: { [branch]: false } } });
  const calls = [];
  function git(args) {
    calls.push(args[0]);
    switch (args[0]) {
      case 'remote':
        return 'https://github.com/' + repo;
      case 'fetch':
        assert.deepEqual(args.slice(-2), ['origin', 'refs/heads/' + branch]);
        return '';
      case 'rev-parse':
        return head;
      case 'ls-tree':
        return entries.join('\n');
      case 'show':
        return args[1].endsWith('vercel.json') ? guard : JSON.stringify(stored);
      case 'cat-file':
        return args[1] === '-p'
          ? 'tree ' + revision
          : data[names.findIndex((n) => args[2] === revision + ':current/' + n)];
      default:
        assert.fail('Unexpected Git command');
    }
  }
  const unchanged = () =>
    plan('auto', record, cap, record.inputSha256, () =>
      verifyPublished(revision, record, cap, git),
    );
  assert.equal(unchanged(), false);
  assert.equal(calls.filter((c) => c === 'fetch').length, 1);
  const reject = () => assert.throws(unchanged, /last successful writer/);
  for (const path of [...names, 'manifest.json', 'vercel.json']) {
    entries = layout.filter((line) => !line.endsWith(path));
    reject();
  }
  entries = [...layout, '100644 unexpected'];
  reject();
  entries = layout.map((line) => line.replace('100644', '120000'));
  reject();
  entries = layout;
  head = 'b'.repeat(40);
  reject();
  head = revision;
  stored = { ...record, contributions: 1 };
  reject();
  stored = record;
  for (const [i, offset] of [
    [0, 64],
    [0, 24],
    [0, 0],
    [1, 26],
    [1, 8],
  ]) {
    const bytes = data[i],
      file = record.files[i];
    bytes[offset] ^= 1;
    reject();
    file.sha256 = hash(bytes);
    reject();
    bytes[offset] ^= 1;
    file.sha256 = hash(bytes);
  }
  assert.equal(unchanged(), false);
});

test('snapshot retains only the last verified pair and refuses damaged rollback media', (t) => {
  const { dir, record, data } = candidate(t);
  const { files: validated } = checkFolder(dir, cap, record.inputSha256);
  const old = 'e'.repeat(40),
    trees = [],
    blobs = [];
  let previous = record;
  function git(args, input) {
    switch (args[0]) {
      case 'remote':
        return 'https://github.com/' + repo;
      case 'hash-object':
        blobs.push(input);
        return 'a'.repeat(40);
      case 'mktree':
        trees.push(input);
        return 'b'.repeat(40);
      case 'fetch':
        return '';
      case 'cat-file':
        return args[1] === '-p'
          ? 'tree ' + old
          : data[names.findIndex((n) => args[2].endsWith('/' + n))];
      case 'rev-parse':
        return args[1] === 'FETCH_HEAD' ? revision : old;
      case 'ls-tree':
        return [
          ...layout,
          ...layout
            .filter((line) => line.includes('current'))
            .map((line) => line.replace('current', 'previous')),
        ].join('\n');
      case 'show':
        return args[1].endsWith('vercel.json')
          ? JSON.stringify({ git: { deploymentEnabled: { [branch]: false } } })
          : JSON.stringify(previous);
      default:
        assert.fail('Unexpected Git command');
    }
  }
  snapshot(git, validated, 'empty', null, cap);
  assert(!trees.at(-1).includes('previous'));
  snapshot(git, validated, revision, record, cap);
  assert(trees.at(-1).includes(old + '\tprevious'));
  assert.equal(trees.at(-1).trim().split('\n').length, 3);
  const { inputSha256, ...fields } = record;
  previous = { ...fields, version: 1, key: inputSha256 };
  snapshot(git, validated, revision, previous, cap);
  assert(trees.at(-1).includes('b'.repeat(40) + '\tprevious'));
  assert.deepEqual(blobs.slice(-3, -1), data);
  assert.deepEqual(JSON.parse(blobs.at(-1)), record);
  data[1][0] = 0;
  assert.throws(() => snapshot(git, validated, revision, previous, cap));
});
