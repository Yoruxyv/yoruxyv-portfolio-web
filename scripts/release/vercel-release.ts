// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  cvFile,
  cvPath,
  pageGroups,
  localizedPages,
  missingPages,
  localizedUrls,
  sitePages,
} from '#portfolio-site';

export const productionUrl = 'https://yoruxyv.dev/';
export const releaseDirectory = '.quality/production-release';
export const vercelOutput = '.vercel/output';
const maxUploadBytes = 100_000_000;
const freshWindow = 26 * 60 * 60 * 1_000;
const snapshotKeys = [
  'contributionsObservedAt',
  'profileObservedAt',
  'activityObservedAt',
] as const;

// Apply the same policy to the protected deployment and the verified apex.
// Restrict document capabilities without constraining asset, WebGL or audio loading.
export const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':
    "base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
} as const;

// Both public directory routes and direct file URLs must revalidate.
export const revalidatedPaths = new Set([
  ...sitePages.flatMap(({ path, file, image }) => [path, file, image]),
  'robots.txt',
  'sitemap.xml',
  cvPath,
]);

// Route the language switcher and direct file URLs through the same status
// response as a miss. Only the exact error pages can preempt a real file.
const missingRoute = (src: string, file: string) => ({
  src,
  dest: '/' + file,
  status: 404,
  headers: { 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' },
});

const config = (allowIndexing: boolean) => ({
  version: 3,
  routes: [
    { src: '^/.*$', headers: securityHeaders, continue: true },
    {
      src: '^/.*$',
      ...(allowIndexing
        ? { missing: [{ type: 'host', value: '^yoruxyv\\.dev$' }] }
        : {}),
      headers: { 'X-Robots-Tag': 'noindex' },
      continue: true,
    },
    {
      src: '^/(?:_astro/[^/]+|profile/[a-f0-9]{64}\\.webp)$',
      headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
      continue: true,
    },
    {
      src:
        '^/(?:' +
        Array.from(revalidatedPaths, (p) => p.replaceAll('.', '\\.')).join('|') +
        ')$',
      headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' },
      continue: true,
    },
    ...sitePages.map(({ path, file }) => ({
      src: `^/${path}$`,
      dest: `/${file}`,
    })),
    ...missingPages.map(({ path, file }) =>
      missingRoute('^/' + path.slice(0, -1) + '(?:/(?:index\\.html)?)?$', file),
    ),
    { handle: 'filesystem' },
    // Locale prefixes take priority over the English catch-all, after real files.
    ...missingPages
      .toSorted((a, b) => b.prefix.length - a.prefix.length)
      .map(({ prefix, file }) => missingRoute('^/' + prefix + '.*$', file)),
  ],
});

export const sha256 = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');

/** Reject arrays and null before copying an untrusted JSON object's own entries. */
export function object(value: unknown): Record<string, unknown> {
  assert(
    value && typeof value === 'object' && !Array.isArray(value),
    'Expected a JSON object.',
  );
  return Object.fromEntries(Object.entries(value));
}

/** Reject stale release observations using an epoch-millisecond reference clock. */
export function assertFresh(observations: string[], now = Date.now()) {
  for (const timestamp of observations) {
    const age = now - Date.parse(timestamp);
    assert(
      age >= -300_000 && age <= freshWindow,
      'The release observations are missing, stale or future-dated.',
    );
  }
}

function fileRecord(directory: string, path: string) {
  // Source maps and local configuration must never enter a public bundle.
  assert(
    !/\.(?:map|pem|key|p12|pfx|env|log|sql|sqlite|bak)$|(?:^|\/)(?:credentials|project|auth)\.json$/i.test(
      path,
    ),
    'Private or development file in release.',
  );
  const bytes = readFileSync(join(directory, path));
  if (path === cvPath || path === 'static/' + cvPath)
    assert(bytes.toString('latin1', 0, 5) === '%PDF-', 'Invalid CV PDF header.');
  return { path, bytes: bytes.length, sha256: sha256(bytes) };
}

function inventory(directory: string, relative = '') {
  const entries: { path: string; bytes: number; sha256: string }[] = [];
  for (const entry of readdirSync(join(directory, relative), { withFileTypes: true })) {
    assert(/^[a-z0-9_][a-z0-9_.-]*$/i.test(entry.name), 'Unexpected release path.');
    const path = relative ? relative + '/' + entry.name : entry.name;
    if (entry.isDirectory()) {
      entries.push(...inventory(directory, path));
      continue;
    }
    assert(entry.isFile(), 'Release files must be regular files.');
    entries.push(fileRecord(directory, path));
  }
  return entries.sort((left, right) => (left.path > right.path ? 1 : -1));
}

function releasePages() {
  return pageGroups.flatMap((group) => {
    const pages = localizedUrls(new URL(productionUrl), group);
    const fallback = pages.find((page) => page.locale === 'en');
    assert(fallback);
    const alternates = [...pages, { locale: 'x-default', url: fallback.url }];
    return pages.map((page) => ({ ...page, alternates }));
  });
}

/** Bind the single published CV to the build evidence before any deployment reads. */
export function verifiedCv(files: ReturnType<typeof inventory>, digest: unknown) {
  const documents = files.filter(({ path }) => /\.(?:pdf|docx)$/i.test(path));
  const [cv] = documents;
  assert(
    documents.length === 1 &&
      cv?.path === 'static/' + cvPath &&
      cv.bytes > 0 &&
      cv.sha256 === digest,
    'The release must contain exactly the CV verified by the live build.',
  );
  return cv;
}

// The isolated release job has no project dependencies. Check the emitted native
// anchors as well as the digest of each document validated during the build.
function verifyCvActions(html: string, file: string) {
  const links = (html.match(/<a\s[^<>]*>/g) ?? []).filter((tag) =>
    tag.includes(` href="/${cvPath}"`),
  );
  const view = links.find((tag) => !/\sdownload(?:=|\s|>)/.test(tag));
  const download = links.find((tag) => tag.includes(` download="${cvFile}"`));
  const rel = view?.match(/\srel="([^"]*)"/)?.[1]?.split(/\s+/);
  assert(
    links.length === 2 &&
      view?.includes(' target="_blank"') &&
      rel?.includes('noopener') &&
      rel.includes('noreferrer') &&
      download &&
      !download.includes(' target='),
    `Expected native CV view and download links in ${file}.`,
  );
}

const repository = 'https://github.com/Yoruxyv/yoruxyv-portfolio-web';

function verifySourceLinks(html: string, revision: string) {
  assert(
    html.includes(`href="${repository}/tree/${revision}"`) &&
      html.includes(`href="${repository}/blob/${revision}/docs/licensing.md"`),
    'The packaged build must link to source and licensing at the verified revision.',
  );
}

function verifyPages(
  directory: string,
  revision: string,
  files: ReturnType<typeof inventory>,
  pageSha256: Record<string, unknown>,
) {
  const pages = releasePages();
  assert.equal(
    Object.keys(pageSha256).length,
    pages.length,
    'Unexpected localized verification evidence.',
  );
  for (const { file, locale, url, image, alternates } of pages) {
    const digest = pageSha256[file];
    assert(
      typeof digest === 'string' &&
        files.find(({ path }) => path === 'static/' + file)?.sha256 === digest,
      `The packaged HTML differs from the verified build: ${file}.`,
    );
    const html = readFileSync(join(directory, vercelOutput, 'static', file), 'utf8');
    assert(
      html.includes(`<html lang="${locale}">`) &&
        html.includes(`<link rel="canonical" href="${url}">`) &&
        html.includes(`property="og:image" content="${productionUrl}${image}?`),
      `The packaged build must use the production canonical, locale and social image: ${file}.`,
    );
    if (localizedPages.some((page) => page.file === file)) verifyCvActions(html, file);
    for (const alternate of alternates) {
      assert(
        html.includes(
          `<link rel="alternate" hreflang="${alternate.locale}" href="${alternate.url}">`,
        ),
        `Missing reciprocal hreflang in ${file}.`,
      );
    }
    verifySourceLinks(html, revision);
    assert.equal(
      html.match(/<link rel="alternate" hreflang=/g)?.length,
      alternates.length,
      'Unexpected alternate language scope.',
    );
  }
  const sitemap = readFileSync(
    join(directory, vercelOutput, 'static/sitemap.xml'),
    'utf8',
  );
  assert.deepEqual(
    sitemap.match(/<loc>[^<]+<\/loc>/g),
    pages.map(({ url }) => `<loc>${url}</loc>`),
    'The release sitemap must list every locale.',
  );
  assert.deepEqual(
    sitemap.match(/<xhtml:link [^>]+\/>/g),
    pages.flatMap(({ alternates }) =>
      alternates.map(
        ({ locale, url }) =>
          `<xhtml:link rel="alternate" hreflang="${locale}" href="${url}"/>`,
      ),
    ),
    'The release sitemap must keep each page within its own language alternates.',
  );
}

function verifyMissingPages(
  directory: string,
  revision: string,
  files: ReturnType<typeof inventory>,
  digests: Record<string, unknown>,
) {
  assert.equal(
    Object.keys(digests).length,
    missingPages.length,
    'Unexpected 404 evidence.',
  );
  for (const { file, locale } of missingPages) {
    const digest = digests[file];
    assert(
      typeof digest === 'string' &&
        files.find(({ path }) => path === 'static/' + file)?.sha256 === digest,
      'Unverified 404 document: ' + file,
    );
    const html = readFileSync(join(directory, vercelOutput, 'static', file), 'utf8');
    assert(
      html.includes(`<html lang="${locale}">`) &&
        html.includes('<meta name="robots" content="noindex">') &&
        !html.includes('rel="canonical"'),
      'Invalid 404 document: ' + file,
    );
    verifySourceLinks(html, revision);
  }
}

function manifest(
  directory: string,
  revision: string,
  evidence: Record<string, unknown>,
  allowIndexing: boolean,
) {
  assert(
    /^[a-f0-9]{40}$/.test(revision),
    'The release requires a full source revision.',
  );
  const observations = snapshotKeys.map((key) => {
    const value = evidence[key];
    assert(typeof value === 'string', 'A synchronized observation is missing.');
    return value;
  });
  assertFresh(observations);
  assert.equal(
    readFileSync(join(directory, vercelOutput, 'config.json'), 'utf8'),
    JSON.stringify(config(allowIndexing)) + '\n',
    'Release routing configuration differs.',
  );
  const files = inventory(join(directory, vercelOutput));
  assert(
    files.every(({ path }) => path === 'config.json' || path.startsWith('static/')),
    'The Vercel output must contain only routing configuration and static files.',
  );
  assert(
    files.reduce((size, file) => size + file.bytes, 0) <= maxUploadBytes,
    'The static release exceeds the Vercel Hobby upload limit.',
  );
  for (const name of [
    ...sitePages.flatMap(({ file, image }) => [file, image]),
    'robots.txt',
    'sitemap.xml',
  ]) {
    assert(
      files.some(({ path, bytes }) => path === 'static/' + name && bytes > 0),
      'A required static release file is missing.',
    );
  }
  const avatarSha256 = evidence['avatarSha256'];
  assert(typeof avatarSha256 === 'string' && /^[a-f0-9]{64}$/.test(avatarSha256));
  assert(
    files.some(
      ({ path, sha256: digest }) =>
        path === `static/profile/${avatarSha256}.webp` && digest === avatarSha256,
    ),
    'The release must contain the verified synchronized avatar.',
  );
  const pageSha256 = object(evidence['pageSha256']);
  const missingSha256 = object(evidence['missingSha256']);
  verifyMissingPages(directory, revision, files, missingSha256);
  const cv = verifiedCv(files, evidence['cvSha256']);
  verifyPages(directory, revision, files, pageSha256);
  const robots = readFileSync(
    join(directory, vercelOutput, 'static/robots.txt'),
    'utf8',
  );
  assert.equal(
    robots.match(/^Sitemap: .*$/gm)?.join('\n') ?? '',
    allowIndexing ? `Sitemap: ${productionUrl}sitemap.xml` : '',
    'The sitemap advertisement must agree with the indexing policy.',
  );
  return {
    revision,
    observations,
    avatarSha256,
    cvSha256: cv.sha256,
    pageSha256,
    missingSha256,
    allowIndexing,
    files,
  };
}

/**
 * Copy dist into a new release directory and write Vercel configuration and manifest.
 * @param directory - Must not exist. A failure can leave partial output here.
 * @param revision - Full commit SHA required in the HTML source and licensing links.
 * @param evidence - Live observation and digest records for the exact static build.
 * @param allowIndexing - Opt in to indexing at the edge. Defaults to noindex.
 * @returns The release manifest after validation. Never deploy a partial directory.
 */
export function packageRelease(
  dist: string,
  directory: string,
  revision: string,
  evidence: unknown,
  allowIndexing = false,
) {
  const source = inventory(dist);
  mkdirSync(directory, { recursive: false });
  const output = join(directory, vercelOutput);
  mkdirSync(output, { recursive: true });
  cpSync(dist, join(output, 'static'), {
    recursive: true,
    errorOnExist: true,
    force: false,
  });
  writeFileSync(
    join(output, 'config.json'),
    JSON.stringify(config(allowIndexing)) + '\n',
  );
  const release = manifest(directory, revision, object(evidence), allowIndexing);
  assert.deepEqual(
    release.files.filter(({ path }) => path.startsWith('static/')),
    source.map((file) => ({ ...file, path: 'static/' + file.path })),
    'The packaged static inventory differs from the source.',
  );
  writeFileSync(
    join(directory, 'manifest.json'),
    JSON.stringify(release, null, 2) + '\n',
  );
  return release;
}

/**
 * Reconstruct the release from disk for the expected revision. Any manifest
 * mismatch rejects the artifact before deployment.
 */
export function verifyRelease(directory: string, revision: string) {
  const stored = readFileSync(join(directory, 'manifest.json'), 'utf8');
  const metadata = object(JSON.parse(stored));
  const allowIndexing = metadata['allowIndexing'];
  assert(typeof allowIndexing === 'boolean', 'The release indexing policy is missing.');
  const observations = metadata['observations'];
  assert(
    Array.isArray(observations) &&
      observations.length === snapshotKeys.length &&
      observations.every(
        (value: unknown): value is string => typeof value === 'string',
      ),
    'Invalid release observations.',
  );
  const reconstructed = manifest(
    directory,
    revision,
    {
      ...Object.fromEntries(
        snapshotKeys.map((key, index) => [key, observations[index]]),
      ),
      avatarSha256: metadata['avatarSha256'],
      cvSha256: metadata['cvSha256'],
      pageSha256: metadata['pageSha256'],
      missingSha256: metadata['missingSha256'],
    },
    allowIndexing,
  );
  assert(
    stored === JSON.stringify(reconstructed, null, 2) + '\n',
    'Release manifest or payload changed.',
  );
  return { ...reconstructed, manifestSha256: sha256(Buffer.from(stored)) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const revision = process.env.RELEASE_SHA ?? process.env.GITHUB_SHA ?? '';
  const directory = process.argv[3] ?? releaseDirectory;
  if (process.argv[2] === 'package') {
    packageRelease(
      'dist',
      directory,
      revision,
      JSON.parse(readFileSync('.quality/live-build.json', 'utf8')),
      process.env.PORTFOLIO_ALLOW_INDEXING === '1',
    );
  } else {
    assert.equal(process.argv[2], 'verify');
    const release = verifyRelease(directory, revision);
    console.log(
      `Verified ${release.files.length} files at ${release.revision}, manifest ${release.manifestSha256}.`,
    );
  }
}
