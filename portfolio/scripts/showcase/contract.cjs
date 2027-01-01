// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Keep this file free of browser and image dependencies. Both jobs check the budget.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const { Buffer } = require('node:buffer');
// Check and read one handle. On Windows Node has no O_NOFOLLOW, so also
// compare the opened file identity with the directory entry before reading.
function readRegular(filename, max) {
  const { O_RDONLY, O_NOFOLLOW, O_NONBLOCK } = fs.constants;
  const fd = fs.openSync(filename, O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd);
    assert(stat.isFile() && stat.size <= max, 'Invalid or oversized artifact file');
    if (!O_NOFOLLOW) {
      const entry = fs.lstatSync(filename);
      assert(
        entry.isFile() && entry.dev === stat.dev && entry.ino === stat.ino,
        'Unexpected artifact link or replacement',
      );
    }
    const data = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < data.length) {
      const n = fs.readSync(fd, data, offset, data.length - offset);
      if (!n) break;
      offset += n;
    }
    assert.equal(offset, stat.size, 'Artifact changed while reading');
    return data.subarray(0, offset);
  } finally {
    fs.closeSync(fd);
  }
}
const file = (root, p) => readRegular(path.join(root, p), 100_000_000);
// The gallery and scanner policy belong to the checkout even in workspace runs.
const repositoryRoot = path.resolve(path.dirname(module.filename), '../../..');
const repo = 'Yoruxyv/yoruxyv-portfolio-web';
const branch = 'chore/readme-showcase';
const raw =
  'https://raw.githubusercontent.com/' + repo + '/refs/heads/' + branch + '/current/';
const names = ['living-painting.webp', 'starry-night-hero.webp'];
const historical = ['docs/assets/showcase/' + names[0], 'docs/assets/' + names[1]];
const urls = names.map((n) => raw + n);
const limit = 16 * 1024 * 1024;
// Bump this recipe for capture, validation or encoding changes that require a refresh.
const captureFps = 60;
const frameCount = captureFps * 4;
const recipe = 'hero-2/1280x728@960x546/1440x819/4s/swift60/photo85-5/86-6';
function schedule(count = frameCount) {
  return Array.from(
    { length: count },
    (_, i) => Math.round(((i + 1) * 4000) / count) - Math.round((i * 4000) / count),
  );
}
function budget(root = repositoryRoot) {
  let fixed, hero;
  for (const doc of ['README.md', 'README.id.md', 'README.zh-CN.md']) {
    const body = file(root, doc).toString();
    const refs = [
      ...body.matchAll(/<(?:source|img)\b[^>]*?\s(?:srcset|src)="([^"]+)"/g),
    ].map((m) => m[1]);
    assert.equal(refs.length, body.match(/<(?:source|img)\b/g)?.length);
    assert(!/!\[[^\]]*\]\(/.test(body), 'Reconcile new Markdown images');
    const pair = refs.slice(0, 2);
    assert(
      [urls, historical].some((a) => a.every((p, i) => pair[i] === p)),
      'Unknown hero pair',
    );
    if (hero) assert.deepEqual(pair, hero, 'Hero drift across languages');
    hero = pair;
    const rest = [...new Set(refs.slice(2))].sort();
    if (fixed) assert.deepEqual(rest, fixed, 'Gallery drift across languages');
    fixed = rest;
  }
  let used = 0;
  for (const asset of fixed) {
    assert(
      /^docs\/assets\/showcase\/[a-z0-9-]+\.webp$/.test(asset),
      'Unknown media path',
    );
    const stat = fs.lstatSync(path.join(root, asset));
    assert(stat.isFile() && stat.size > 0);
    used += stat.size;
  }
  assert(
    fixed.length >= 20 && used > 0 && used < limit,
    'Review missing or oversized gallery',
  );
  return { limit, used, pairLimit: limit - used };
}
function checkSize(budget, animated, still) {
  assert(
    Number.isSafeInteger(animated) &&
      Number.isSafeInteger(still) &&
      animated > 0 &&
      still > 0 &&
      animated + still <= budget.pairLimit,
    'README pair exceeds budget',
  );
  return budget.pairLimit - animated - still;
}
function releaseIdentity(receipt, manifestBytes, revision) {
  assert.match(revision, /^[a-f0-9]{40}$/);
  assert.match(receipt.manifestSha256, /^[a-f0-9]{64}$/);
  assert.equal(receipt.state, 'production-verified');
  assert.equal(receipt.revision, revision);
  assert.match(receipt.deploymentId, /^dpl_[a-z0-9]+$/i);
  assert(
    Number.isSafeInteger(receipt.verification?.attempts) &&
      receipt.verification.attempts >= 1 &&
      receipt.verification.deadlineExceeded === false,
  );
  assert.equal(hash(manifestBytes), receipt.manifestSha256, 'Wrong release artifact');
  const m = JSON.parse(manifestBytes);
  assert.equal(m.revision, revision);
  assert.match(m.pageSha256['index.html'], /^[a-f0-9]{64}$/);
  assert.equal(
    m.files.find((f) => f.path === 'static/index.html')?.sha256,
    m.pageSha256['index.html'],
  );
  return m;
}
function fromRelease(directory, receipt, revision) {
  const manifest = releaseIdentity(receipt, file(directory, 'manifest.json'), revision);
  const entries = Object.create(null);
  let total = 0;
  const paths = new Set();
  const types = {
    html: 'text/html; charset=utf-8',
    js: 'application/javascript',
    css: 'text/css',
    avif: 'image/avif',
    png: 'image/png',
    woff2: 'font/woff2',
    svg: 'image/svg+xml',
    webp: 'image/webp',
    glsl: 'application/octet-stream',
  };
  for (const { path: p, sha256, bytes } of manifest.files) {
    assert.match(
      p,
      /^(?:config\.json|static\/(?:[a-zA-Z0-9_][a-zA-Z0-9_.-]*\/)*[a-zA-Z0-9_][a-zA-Z0-9_.-]*)$/,
    );
    assert(!paths.has(p.toLowerCase()), 'Duplicate release path');
    paths.add(p.toLowerCase());
    assert.match(sha256, /^[a-f0-9]{64}$/);
    assert(Number.isSafeInteger(bytes) && bytes >= 0);
    total += bytes;
    assert(total <= 100_000_000, 'Oversized release');
    const filename = path.join(directory, '.vercel/output', p);
    const body = readRegular(filename, bytes);
    assert(
      body.length === bytes && hash(body) === sha256,
      'Release inventory mismatch',
    );
    if (p === 'config.json') continue;
    const url = p === 'static/index.html' ? '/' : p.slice(6);
    assert(!Object.hasOwn(entries, url));
    entries[url] = { key: sha256, mime: types[path.extname(p).slice(1)], bytes, body };
  }
  return source(entries, revision);
}
function source(index, expected) {
  function asset(url) {
    assert(
      /^\/[A-Za-z0-9_./-]*$/.test(url) && !url.includes('..') && !url.includes('//'),
    );
    const e = index[url];
    assert(e?.mime, 'Unrecognized browser resource ' + url);
    assert.match(e.key, /^[a-f0-9]{64}$/);
    const body = Buffer.from(e.body);
    if (e.bytes !== undefined) assert.equal(body.length, e.bytes);
    assert.equal(hash(body), e.key, 'Unexpected asset digest for ' + url);
    return { contentType: e.mime, body };
  }
  const html = asset('/').body.toString();
  const revision = html.match(
    /href="https:\/\/github\.com\/Yoruxyv\/yoruxyv-portfolio-web\/tree\/([a-f0-9]{40})"/,
  )?.[1];
  assert(revision && (!expected || revision === expected), 'Source mismatch');
  assert(
    html.includes('<link rel="canonical" href="https://yoruxyv.dev/">') &&
      html.includes('<html lang="en">'),
  );
  return { revision, html, index, asset };
}
// A date or avatar below the crop, a new release SHA and a refresh timestamp alone
// must not wake the browser. Shared compiled CSS and entry chunks err on the safe side.
function signature(input) {
  const { html, index, revision } = input;
  const region = html.match(
    /<body\b[^>]*>[\s\S]*?<header\b[^>]*id="site-header"[^>]*>[\s\S]+?<section\b[^>]*id="top"[^>]*>[\s\S]+?<\/section>/g,
  );
  assert.equal(region?.length, 1, 'Review changed header or hero boundaries');
  const visible = region[0].replace('/tree/' + revision + '"', '/tree/REV"');
  assert(
    visible.includes('id="hero-title"') && visible.includes('merged contributions'),
  );
  const dependencies = Object.keys(index).filter(
    (p) =>
      /^\/media\/(?:painting-shader\.glsl|painting-depth\.png|starry-night-(?:1080|1440)\.avif)$/.test(
        p,
      ) ||
      /^\/_astro\/(?:manrope[^/]*\.woff2|(?:stage|train|painting|Portfolio)[^/]*\.js)$/.test(
        p,
      ),
  );
  for (const match of html.matchAll(
    /<(?:script|link)\b[^>]*(?:src|href)="(\/_astro\/[^"]+\.(?:js|css|woff2))"[^>]*>/g,
  ))
    dependencies.push(match[1]);
  for (const required of [
    'painting-shader.glsl',
    'painting-depth.png',
    'starry-night-1080.avif',
    'starry-night-1440.avif',
  ])
    assert(dependencies.includes('/media/' + required));
  for (const ext of ['.js', '.css', '.woff2'])
    assert(dependencies.some((p) => p.endsWith(ext)));
  const assets = [...new Set(dependencies)].sort().map((p) => {
    assert.match(index[p]?.key, /^[a-f0-9]{64}$/);
    return [p, index[p].key];
  });
  const styles = html.match(/<style\b[^>]*>[\s\S]*?<\/style>/g) || [];
  const inline = [
    ...html.matchAll(
      /<script\b(?![^>]*(?:application\/ld\+json|src=))[^>]*>[\s\S]*?<\/script>/g,
    ),
  ].map((m) => m[0]);
  return hash(JSON.stringify([recipe, visible, styles, inline, assets]));
}
module.exports = {
  hash,
  readRegular,
  repositoryRoot,
  repo,
  branch,
  names,
  urls,
  limit,
  recipe,
  captureFps,
  budget,
  checkSize,
  signature,
  fromRelease,
  frameCount,
  schedule,
  releaseIdentity,
};
