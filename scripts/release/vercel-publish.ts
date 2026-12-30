// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import assert from 'node:assert/strict';
import { cvPath, sitePages, privacyPages, missingPages } from '#portfolio-site';
import { spawnSync } from 'node:child_process';
import { appendFileSync, renameSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  assertFresh,
  object,
  productionUrl,
  releaseDirectory,
  revalidatedPaths,
  securityHeaders,
  sha256,
  verifiedCv,
  verifyRelease,
} from './vercel-release.ts';

const receiptPath = '.quality/vercel-deployment.json';
const deploymentId = /^dpl_[a-z0-9]+$/i;
const immutableHost = /^[a-z0-9-]+\.vercel\.app$/;
const apexHost = new URL(productionUrl).hostname;
const wwwHost = 'www.' + apexHost;
const verificationDeadline = 45_000;
const retryDelays = [0, 2_000, 5_000, 10_000];
const fingerprintedAsset =
  /^\/(?:_astro\/[\w.-]+\.[\w-]{8}\.[a-z\d]+|profile\/[a-f\d]{64}\.webp)$/;

type PreviousPage = 'matched' | 'different' | 'invalid-identity' | 'unavailable';
type DocumentKind = 'page' | 'missing';
const sourceLink = 'href="https://github.com/Yoruxyv/yoruxyv-portfolio-web/tree/';
type AssetDiagnostics = {
  path: string;
  status: number | null;
  timestamp: string;
  vercelId: string | null;
  vercelCache: string | null;
  mismatch?: {
    expectedBytes: number;
    actualBytes: number;
    expectedSha256: string;
    actualSha256: string;
    previousPage?: PreviousPage;
  };
};

function canRetryAsset(asset?: AssetDiagnostics) {
  return (
    (asset?.status === 404 && fingerprintedAsset.test(asset.path)) ||
    asset?.mismatch?.previousPage === 'matched'
  );
}

class AssetVerificationError extends Error {
  readonly diagnostics: AssetDiagnostics;

  readonly document: DocumentKind | undefined;
  concurrent?: AssetDiagnostics[];

  constructor(message: string, diagnostics: AssetDiagnostics, document?: DocumentKind) {
    super(message);
    this.diagnostics = diagnostics;
    this.document = document;
  }
}

type DeploymentRequest = (url: URL, options: RequestInit) => Promise<Response>;
type Release = ReturnType<typeof verifyRelease>;
type PreviousProduction = {
  id: string;
  project: string;
  lookup: (signal: AbortSignal) => Promise<Record<string, unknown>>;
  bypass?: string | undefined;
};

type VerificationFailure = {
  attempt: number;
  phase: 'identity' | 'alias' | 'assets';
  elapsedMs: number;
  reason: string;
  retryInMs: number | null;
  concurrent?: AssetDiagnostics[];
  timestamp: string;
} & Partial<AssetDiagnostics>;

type Verification = {
  attempts: number;
  failures: VerificationFailure[];
  deadlineExceeded: boolean;
};

const verificationStates = {
  staging: ['staged', 'staging-verified', 'staging-verification-failed'],
  production: ['promoted', 'production-verified', 'production-verification-failed'],
} as const;
type VerificationState =
  (typeof verificationStates)[keyof typeof verificationStates][number];
type ReceiptState = 'promotion-requested' | 'superseded' | VerificationState;
type DeploymentCheck = (signal: AbortSignal) => Promise<void>;

function requestSignal(timeout: number, deadline?: AbortSignal) {
  const signal = AbortSignal.timeout(timeout);
  return deadline ? AbortSignal.any([deadline, signal]) : signal;
}

/** Validate the deployment origin before using a preview credential. */
export function immutableDeploymentUrl(value: string) {
  const url = URL.parse(value);
  assert(
    url &&
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      url.port === '' &&
      url.pathname === '/' &&
      !url.search &&
      !url.hash &&
      immutableHost.test(url.hostname),
    'Invalid immutable deployment URL.',
  );
  return url.href;
}

// A quoted extension can contain commas or escaped quotes. Only split at
// commas outside a quoted value and trim HTTP space and horizontal tab.
function cacheDirectives(headers: Headers) {
  const field = headers.get('cache-control') ?? '';
  const directives: string[] = [];
  let start = 0;
  let quoted = false;
  for (let i = 0; i <= field.length; i++) {
    if (quoted && field[i] === '\\') i++;
    else if (field[i] === '"') quoted = !quoted;
    else if (!quoted && (field[i] === ',' || i === field.length)) {
      directives.push(
        field
          .slice(start, i)
          .replace(/^[ \t]+|[ \t]+$/g, '')
          .toLowerCase(),
      );
      start = i + 1;
    }
  }
  return directives;
}

function checkSecurity(path: string, headers: Headers) {
  for (const [name, value] of Object.entries(securityHeaders))
    assert(headers.get(name) === value, `Unexpected ${name} on /${path}.`);
}

// Both the observed page and the rollback proof must obey the document
// contract. A matching stale body cannot excuse a simultaneous policy failure.
function checkResponse(
  path: string,
  response: Response,
  kind: DocumentKind | undefined,
  expectedNoindex: boolean,
) {
  const missing = kind === 'missing';
  assert(
    response.status === (missing ? 404 : 200),
    missing
      ? `Expected HTTP 404 for /${path}.`
      : `The deployment did not serve /${path}.`,
  );
  const noindex = /\bnoindex\b/i.test(response.headers.get('x-robots-tag') ?? '');
  assert.equal(
    noindex,
    missing || expectedNoindex,
    `The deployment returned an unexpected indexing policy for /${path}.`,
  );
  if (!kind) return;
  assert(
    /^text\/html(?:\s*;|$)/i.test(response.headers.get('content-type') ?? ''),
    'The document must be HTML.',
  );
  assert(
    cacheDirectives(response.headers).includes(
      missing ? 'no-store' : 'must-revalidate',
    ),
    missing
      ? 'The missing page must not be cached.'
      : 'Unversioned release files must revalidate.',
  );
  checkSecurity(path, response.headers);
}

async function verifyAssetResponse(
  path: string,
  file: Release['files'][number],
  response: Response,
  expectedNoindex: boolean,
  document: DocumentKind | undefined,
) {
  checkResponse(path, response, document, expectedNoindex);
  const cache = cacheDirectives(response.headers);
  if (!document && revalidatedPaths.has(path))
    assert(
      cache.includes('must-revalidate'),
      'Unversioned release files must revalidate.',
    );
  if (path === cvPath) {
    // must-revalidate only applies once a response becomes stale.
    const freshness = cache.filter((d) =>
      /^(?:max-age|s-maxage|immutable)(?:[ \t=]|$)/.test(d),
    );
    assert(
      freshness.includes('max-age=0') &&
        freshness.every((d) => d === 'max-age=0' || d === 's-maxage=0'),
      'The CV must revalidate on every reuse.',
    );
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  const digest = sha256(bytes);
  if (bytes.length !== file.bytes || digest !== file.sha256) {
    return {
      expectedBytes: file.bytes,
      actualBytes: bytes.length,
      expectedSha256: file.sha256,
      actualSha256: digest,
      // Only a negative filter. Never derive the rollback identity from this body.
      candidate:
        document && Buffer.from(bytes).includes(sourceLink) ? document : undefined,
    };
  }
  if (sitePages.some(({ image }) => image === path))
    assert(
      response.headers.get('content-type')?.startsWith('image/jpeg'),
      'The social card must be image/jpeg.',
    );
  if (path === cvPath) {
    assert(
      /^application\/pdf(?:\s*;|$)/i.test(response.headers.get('content-type') ?? ''),
      'The CV must be application/pdf.',
    );
    const disposition = response.headers.get('content-disposition');
    assert(
      !disposition || /^inline(?:[ \t]*;|$)/i.test(disposition),
      'The CV response must allow inline viewing.',
    );
  }
  if (path.startsWith('_astro/') || path.startsWith('profile/'))
    assert(cache.includes('immutable'), 'Fingerprinted assets must be immutable.');
  // With nosniff, a byte-perfect module or stylesheet with the wrong MIME
  // type will still be blocked by the browser.
  const type = response.headers
    .get('content-type')
    ?.split(';')[0]
    ?.trim()
    .toLowerCase();
  if (path.endsWith('.css'))
    assert(type === 'text/css', 'The stylesheet must be text/css.');
  if (path.endsWith('.js') || path.endsWith('.mjs'))
    assert(
      type === 'text/javascript' || type === 'application/javascript',
      'The module must have a JavaScript MIME type.',
    );
  if (!document) checkSecurity(path, response.headers);
  return undefined;
}

function assetDiagnostics(path: string, response?: Response): AssetDiagnostics {
  const vercelId = response?.headers.get('x-vercel-id') ?? '';
  const vercelCache = response?.headers.get('x-vercel-cache') ?? '';
  return {
    path,
    status: response?.status ?? null,
    timestamp: new Date().toISOString(),
    vercelId: /^(?:[a-z]{3}\d+::)+[a-z\d-]{1,100}$/.test(vercelId) ? vercelId : null,
    vercelCache: /^(?:HIT|MISS|STALE|BYPASS|REVALIDATED|PRERENDER)$/.test(vercelCache)
      ? vercelCache
      : null,
  };
}

// Resolve only the recorded rollback ID, never a response header.
function productionIdentity(
  deployment: Record<string, unknown>,
  id: string,
  project: string,
) {
  const meta = object(deployment['meta']);
  const revision = meta['sourceRevision'];
  const manifest = meta['releaseManifestSha256'];
  const host = deployment['url'];
  if (
    deployment['id'] !== id ||
    deployment['projectId'] !== project ||
    deployment['readyState'] !== 'READY' ||
    deployment['target'] !== 'production' ||
    typeof revision !== 'string' ||
    !/^[a-f0-9]{40}$/.test(revision) ||
    typeof manifest !== 'string' ||
    !/^[a-f0-9]{64}$/.test(manifest) ||
    typeof host !== 'string' ||
    !immutableHost.test(host)
  )
    return;
  return { host, revision, manifest, createdAt: deployment['createdAt'] };
}

// An alias can already point to the new ID while one edge still serves the previous page.
async function comparePreviousPage(
  previous: PreviousProduction,
  release: Release,
  path: string,
  kind: DocumentKind,
  mismatch: NonNullable<AssetDiagnostics['mismatch']>,
  request: DeploymentRequest,
  signal: AbortSignal,
): Promise<PreviousPage> {
  signal.throwIfAborted();
  const identity = productionIdentity(
    await previous.lookup(signal),
    previous.id,
    previous.project,
  );
  if (!identity || identity.manifest === release.manifestSha256)
    return 'invalid-identity';
  const { host, revision } = identity;
  signal.throwIfAborted();
  const headers = new Headers();
  if (previous.bypass) headers.set('x-vercel-protection-bypass', previous.bypass);
  const response = await request(new URL(path, 'https://' + host), {
    headers,
    redirect: 'error',
    signal: requestSignal(15_000, signal),
  });
  try {
    checkResponse(path.slice(1), response, kind, true);
  } catch {
    await response.body?.cancel();
    return 'unavailable';
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.includes(sourceLink + revision + '"')) return 'invalid-identity';
  return bytes.length === mismatch.actualBytes &&
    sha256(bytes) === mismatch.actualSha256
    ? 'matched'
    : 'different';
}

// Drain the batch first. A known terminal failure takes precedence over any
// propagation evidence, even when a different response arrives earlier.
async function classifyBatch(
  failures: AssetVerificationError[],
  previous: PreviousProduction | undefined,
  release: Release,
  request: DeploymentRequest,
  deadline?: AbortSignal,
) {
  const first = failures[0];
  if (!first) return;
  const errors = failures.filter(({ diagnostics }) => !canRetryAsset(diagnostics));
  const failure = errors[0] ?? first;
  if (!previous || !deadline || !errors.length) return failure;
  // Cache status describes a CDN lookup, not which deployment handled it.
  const terminal = errors.find((error) => !error.document);
  if (terminal) return terminal;
  for (const error of errors) {
    const { path, mismatch } = error.diagnostics;
    if (!mismatch || !error.document) return error;
    // A failed comparison preserves the original integrity failure. Provider
    // errors, protected URLs and response bodies must stay out of diagnostics.
    mismatch.previousPage = await comparePreviousPage(
      previous,
      release,
      path,
      error.document,
      mismatch,
      request,
      deadline,
    ).catch(() => 'unavailable' as const);
    if (mismatch.previousPage !== 'matched') return error;
  }
  return failure;
}

function verificationTargets(release: Release) {
  // Keep the document out of the initial access probe and require it on every pass.
  const cv = verifiedCv(release.files, release.cvSha256);
  // Keep the existing access probe and verification batches together. Check
  // standalone notices and the CV on every pass after the interactive routes.
  const notices = new Set(privacyPages.map(({ file }) => 'static/' + file));
  const documents = new Set(missingPages.map(({ file }) => 'static/' + file));
  const assets = release.files.filter(
    (file) =>
      file.path.startsWith('static/') &&
      file !== cv &&
      !notices.has(file.path) &&
      !documents.has(file.path),
  );
  assets.push(...release.files.filter((file) => notices.has(file.path)), cv);
  const targets = assets.map<{
    file: Release['files'][number];
    path: string;
    url: string;
    document: DocumentKind | undefined;
  }>((file) => {
    const path = file.path.slice('static/'.length);
    const page = sitePages.find((item) => item.file === path);
    const document: DocumentKind | undefined = page ? 'page' : undefined;
    return { file, path, url: page?.path ?? path, document };
  });
  // Check both the language selector and a real filesystem miss, on the
  // protected deployment before promotion and again on the apex afterwards.
  for (const page of missingPages) {
    const file = release.files.find((item) => item.path === 'static/' + page.file);
    assert(file, 'Missing error document in release.');
    for (const url of [page.path, page.file, page.prefix + 'missing/verification/']) {
      targets.push({ file, path: url, url, document: 'missing' });
    }
  }
  return targets;
}

/**
 * Verify each manifest-listed static response against the release.
 * @param url - Production root or validated immutable deployment URL.
 * @param bypass - Optional preview credential omitted on production requests.
 * @param request - Transport for checking responses without following redirects.
 * @param deadline - Phase cancellation signal shared across requests.
 * @param previous - Recorded rollback target for post-promotion comparisons only.
 * @throws On transport, content or indexing policy failure. Retry belongs to the phase.
 */
export async function smokeDeployment(
  url: string,
  release: Release,
  bypass?: string,
  request: DeploymentRequest = globalThis.fetch,
  deadline?: AbortSignal,
  previous?: PreviousProduction,
) {
  const origin = url === productionUrl ? productionUrl : immutableDeploymentUrl(url);
  const expectedNoindex = origin !== productionUrl || !release.allowIndexing;
  const headers = new Headers();
  if (bypass && origin !== productionUrl)
    headers.set('x-vercel-protection-bypass', bypass);
  const targets = verificationTargets(release);
  const verify = async ({
    file,
    path,
    url: route,
    document,
  }: (typeof targets)[number]) => {
    const target = new URL(route, origin);
    let response: Response | undefined;
    try {
      deadline?.throwIfAborted();
      response = await request(target, {
        headers,
        redirect: 'error',
        signal: requestSignal(15_000, deadline),
      });
      const result = await verifyAssetResponse(
        path,
        file,
        response,
        expectedNoindex,
        document,
      );
      if (!result) return undefined;
      const { candidate, ...mismatch } = result;
      const diagnostics = assetDiagnostics(target.pathname, response);
      diagnostics.mismatch = mismatch;
      const difference =
        mismatch.actualBytes === file.bytes ? 'bytes differ' : 'size differs';
      return new AssetVerificationError(
        `Deployed ${difference} for /${path}.`,
        diagnostics,
        candidate,
      );
    } catch (error) {
      if (response && !response.bodyUsed)
        await response.body?.cancel().catch(() => undefined);
      return new AssetVerificationError(
        error instanceof assert.AssertionError
          ? error.message
          : `Unable to verify ${target.pathname}.`,
        assetDiagnostics(target.pathname, response),
      );
    }
  };

  // Fail closed on the first access check, then drain at most four reads at a
  // time. No request may overlap a retry or the final alias check.
  for (let start = 0; start < targets.length;) {
    const batch = targets.slice(start, start + (start ? 4 : 1));
    const failures = (await Promise.all(batch.map(verify))).filter(
      (failure) => failure !== undefined,
    );
    const failure = await classifyBatch(
      failures,
      origin === productionUrl ? previous : undefined,
      release,
      request,
      deadline,
    );
    if (failure) {
      if (failures.length > 1)
        failure.concurrent = failures
          .filter((other) => other !== failure)
          .map((other) => other.diagnostics);
      throw failure;
    }
    start += batch.length;
  }
}

function verificationFailure(
  error: unknown,
  phase: VerificationFailure['phase'],
  attempt: number,
  elapsedMs: number,
) {
  const assetError = error instanceof AssetVerificationError ? error : undefined;
  const asset = assetError?.diagnostics;
  const retry = canRetryAsset(asset) ? retryDelays[attempt] : undefined;
  const failure: VerificationFailure = {
    attempt,
    elapsedMs,
    reason: assetError?.message ?? phase + ' check failed',
    retryInMs:
      retry !== undefined && elapsedMs + retry < verificationDeadline ? retry : null,
    phase,
    timestamp: new Date().toISOString(),
    ...asset,
    ...(assetError?.concurrent && { concurrent: assetError.concurrent }),
  };
  return { failure, retry };
}

function verificationClock(name: string, cancellation?: AbortSignal) {
  const started = performance.now();
  const expiresAt = started + verificationDeadline;
  const controller = new AbortController();
  const { signal } = controller;
  const message = `${name} verification could not complete within 45 seconds.`;
  const deadline = Promise.withResolvers<never>();
  const cancel = () => {
    controller.abort();
    deadline.reject(
      new Error(cancellation?.aborted ? 'Verification cancelled.' : message),
    );
  };
  const timer = setTimeout(cancel, verificationDeadline);
  cancellation?.addEventListener('abort', cancel, { once: true });
  let exceeded = false;
  const expired = (delay = 0) =>
    performance.now() + delay >= expiresAt ||
    (signal.aborted && !cancellation?.aborted);
  const check = (delay = 0) => {
    assert(!cancellation?.aborted, 'Verification cancelled.');
    exceeded ||= expired(delay);
    assert(!exceeded, message);
  };
  async function wait(delay: number) {
    check(delay);

    let backoff: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        new Promise<void>((resolve) => {
          backoff = setTimeout(resolve, delay);
        }),
        deadline.promise,
      ]);
    } finally {
      clearTimeout(backoff);
    }
    check();
  }
  return {
    signal,
    check,
    wait,
    deadline: deadline.promise,
    elapsed: () => Math.round(performance.now() - started),
    exceeded: () => exceeded || expired(),
    close() {
      cancellation?.removeEventListener('abort', cancel);
      clearTimeout(timer);
      controller.abort();
    },
  };
}

/**
 * Check one staging or production URL against its release under a 45-second deadline.
 * The optional identity callback runs before each pass. Alias checks bracket
 * the asset requests. All checks must respect the shared cancellation signal.
 * The save callback records pending retries and the terminal outcome.
 * @throws After an ineligible failure, exhausted propagation retries
 * or expiry. Callers must stop promotion when verification rejects.
 */
export async function verifyDeployment({
  url,
  release,
  bypass,
  confirmIdentity,
  confirmAlias,
  save,
  request,
  previous,
  signal: cancellation,
}: {
  url: string;
  release: Release;
  bypass?: string | undefined;
  confirmIdentity?: DeploymentCheck | undefined;
  confirmAlias: DeploymentCheck;
  save: (state: VerificationState, verification: Verification) => void;
  request?: DeploymentRequest | undefined;
  previous?: PreviousProduction | undefined;
  signal?: AbortSignal;
}) {
  const production = url === productionUrl;
  const name = production ? 'Production' : 'Staging';
  const [pending, verified, failed] =
    verificationStates[production ? 'production' : 'staging'];
  const clock = verificationClock(name, cancellation);
  const { signal, check: checkDeadline, deadline } = clock;
  const failures: VerificationFailure[] = [];
  let attempts = 0;
  const record = (state: VerificationState) => {
    save(state, {
      attempts,
      failures: [...failures],
      deadlineExceeded: clock.exceeded(),
    });
  };
  try {
    for (const delay of retryDelays) {
      if (delay) await clock.wait(delay);
      checkDeadline();
      attempts++;
      let phase: VerificationFailure['phase'] = 'identity';
      const verifyPass = async () => {
        if (confirmIdentity) {
          await confirmIdentity(signal);
          checkDeadline();
        }
        phase = 'alias';
        await confirmAlias(signal);
        checkDeadline();
        phase = 'assets';
        await smokeDeployment(url, release, bypass, request, signal, previous);
        checkDeadline();
        phase = 'alias';
        await confirmAlias(signal);
        checkDeadline();
      };
      try {
        await Promise.race([verifyPass(), deadline]);
      } catch (error) {
        const { failure, retry } = verificationFailure(
          error,
          phase,
          attempts,
          clock.elapsed(),
        );
        failures.push(failure);
        console.warn(`${name} verification failure`, JSON.stringify(failure));
        checkDeadline();
        if (retry === undefined) throw error;
        checkDeadline(retry);
        record(pending);
        continue;
      }
      checkDeadline();
      record(verified);
      if (attempts > 1)
        console.log(`${name} verification recovered after ${attempts} passes.`);
      return;
    }
  } catch (error) {
    record(failed);
    checkDeadline();
    throw error;
  } finally {
    clock.close();
  }
}

async function api(base: string, path: string, token: string, deadline?: AbortSignal) {
  const response = await fetch(base + path, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
    redirect: 'error',
    signal: requestSignal(20_000, deadline),
  });
  assert(
    response.status === 200,
    `Release API request failed (HTTP ${response.status}).`,
  );
  return object(await response.json());
}

type Lookup = (path: string) => Promise<Record<string, unknown>>;

async function mainRevision(github: Lookup) {
  const ref = await github('git/ref/heads/main');
  const target = object(ref['object']);
  const sha = target['sha'];
  assert(
    ref['ref'] === 'refs/heads/main' &&
      target['type'] === 'commit' &&
      typeof sha === 'string' &&
      /^[a-f0-9]{40}$/.test(sha),
    'Cannot establish the main revision.',
  );
  return sha;
}

// Compare immutable endpoints. Without pagination GitHub returns the tip
// last even when the comparison is truncated to 250 commits.
async function requireDescendant(github: Lookup, base: string, head: string) {
  const comparison = await github(`compare/${base}...${head}`);
  const count = comparison['ahead_by'];
  const commits: unknown = comparison['commits'];
  assert(
    comparison['status'] === 'ahead' &&
      comparison['behind_by'] === 0 &&
      typeof count === 'number' &&
      Number.isSafeInteger(count) &&
      count > 0 &&
      comparison['total_commits'] === count &&
      object(comparison['base_commit'])['sha'] === base &&
      object(comparison['merge_base_commit'])['sha'] === base &&
      Array.isArray(commits) &&
      commits.length === Math.min(count, 250) &&
      object(commits.at(-1))['sha'] === head,
    'Unverified main history. Check for a rollback or divergent commits.',
  );
}

/** Only an observed, proven forward move can retire an unpublished release.
 * Check the serving revision too, including when a rerun finds main rewound
 * to its own SHA. The final check only needs the already anchored candidate. */
export async function successor(github: Lookup, revision: string, serving = revision) {
  let head = await mainRevision(github);
  if (serving !== revision && serving !== head)
    await requireDescendant(github, serving, head);
  if (head === revision) return;
  // A second merge during comparison is safe only if that transition also
  // moves forward. Bound the proof and reject an unstable or rewound ref.
  let base = revision;
  for (let i = 0; i < 3; i++) {
    await requireDescendant(github, base, head);
    const current = await mainRevision(github);
    if (current === head) return head;
    assert(
      current !== revision && current !== base,
      'Main changed during ancestry verification.',
    );
    base = head;
    head = current;
  }
  assert.fail('Main did not stabilize during ancestry verification.');
}

async function verifyDomains() {
  const paths = new Set(sitePages.flatMap(({ path, image }) => [path, image]));
  paths.add(cvPath);
  for (const path of paths) {
    const response = await fetch(`https://${wwwHost}/${path}`, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
    await response.body?.cancel();
    assert(
      [301, 308].includes(response.status) &&
        response.headers.get('location') === productionUrl + path,
      'Configure www to permanently redirect to the HTTPS apex and preserve paths before promoting.',
    );
  }
  const apex = await fetch(productionUrl, {
    redirect: 'manual',
    signal: AbortSignal.timeout(15_000),
  });
  await apex.body?.cancel();
  assert.equal(
    apex.status,
    200,
    'The apex must serve the current production deployment before promotion.',
  );
}

/** Return the serving deployment ID only for a direct alias in the expected project. */
export function servingDeployment(alias: Record<string, unknown>, project: string) {
  const id = alias['deploymentId'];
  assert(
    alias['projectId'] === project &&
      !alias['redirect'] &&
      typeof id === 'string' &&
      deploymentId.test(id),
    'The production alias has no verifiable deployment in this project.',
  );
  return id;
}

function cli(
  args: string[],
  token: string,
  project: string,
  owner: string,
  directory: string,
) {
  const executable = process.env.VERCEL_CLI_PATH;
  assert(executable, 'The pinned Vercel CLI is unavailable.');
  const result = spawnSync(
    process.execPath,
    [executable, ...args, '--token', token, '--cwd', directory],
    {
      encoding: 'utf8',
      timeout: 300_000,
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        CI: '1',
        VERCEL_PROJECT_ID: project,
        VERCEL_ORG_ID: owner,
        VERCEL_TELEMETRY_DISABLED: '1',
      },
    },
  );
  assert(
    !result.error && result.status === 0,
    'Vercel CLI failed. Inspect the Vercel deployment dashboard for details.',
  );
  return result.stdout.trim();
}

/** Verify one artifact and retain the last durable transition on interruption.
 * Only pre-promotion checks may report supersession. */
export async function publish(
  directory = releaseDirectory,
  receiptFile = receiptPath,
  runCli = cli,
) {
  const {
    VERCEL_TOKEN: token,
    VERCEL_PROJECT_ID: project,
    VERCEL_ORG_ID: owner,
    GITHUB_TOKEN: githubToken,
    GITHUB_SHA: revision,
    GITHUB_REPOSITORY: repo,
  } = process.env;
  assert(
    token && project && owner && githubToken && revision && repo,
    'Production release configuration is incomplete.',
  );
  assert(
    /^prj_[a-z0-9]+$/i.test(project) && /^(?:team_)?[a-z0-9]+$/i.test(owner),
    'The Vercel project or owner ID is invalid.',
  );
  assert.equal(
    process.env.GITHUB_REF,
    'refs/heads/main',
    'The production job requires main.',
  );
  const release = verifyRelease(directory, revision);
  const scope = owner.startsWith('team_') ? '?teamId=' + encodeURIComponent(owner) : '';
  const vercel = (path: string, deadline?: AbortSignal) =>
    api('https://api.vercel.com', path + scope, token, deadline);
  const promote = process.env.PROMOTE_PRODUCTION === 'true';
  const productionAlias = '/v4/aliases/' + apexHost;
  const apex = await vercel(productionAlias);
  const servingAlias =
    !promote && apex['redirect'] === wwwHost
      ? '/v4/aliases/' + wwwHost
      : productionAlias;
  const previous = servingDeployment(
    servingAlias === productionAlias ? apex : await vercel(servingAlias),
    project,
  );
  const github: Lookup = (path) =>
    api('https://api.github.com', `/repos/${repo}/${path}`, githubToken);
  let id: string | undefined;
  const details: {
    deploymentUrl?: string;
    stagingVerification?: Verification;
    verification?: Verification;
  } = {};
  const save = (state: ReceiptState, supersededBy?: string) => {
    const receipt = {
      revision,
      manifestSha256: release.manifestSha256,
      observations: release.observations,
      allowIndexing: release.allowIndexing,
      previousProductionId: previous,
      deploymentId: id,
      state,
      supersededBy,
      ...details,
    };
    const temporary = receiptFile + '.tmp';
    writeFileSync(temporary, JSON.stringify(receipt, null, 2) + '\n');
    renameSync(temporary, receiptFile);
  };
  const confirmOwner = async () => {
    assert.equal(
      servingDeployment(await vercel(productionAlias), project),
      previous,
      'The production domain moved after verification.',
    );
  };
  const superseded = async (serving = revision) => {
    const next = await successor(github, revision, serving);
    if (next) await confirmOwner();
    assertFresh(release.observations);
    if (!next) return false;
    save('superseded', next);
    const message = `Superseded by ${next} ${id ? 'after staging verification' : 'before staging'}. No promotion requested for ${revision}.`;
    console.log('::notice title=Release superseded::' + message);
    if (process.env.GITHUB_STEP_SUMMARY)
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, message + '\n');
    return true;
  };
  if (promote) {
    const live = productionIdentity(
      await vercel('/v13/deployments/' + previous),
      previous,
      project,
    );
    assert(live, 'Cannot establish the serving production revision.');
    if (await superseded(live.revision)) return;
    // Scheduled builds can have different observations at the same commit.
    // A still-fresh archive from yesterday must not roll back today's data.
    if (live.revision === revision && live.manifest !== release.manifestSha256) {
      const created = live.createdAt;
      assert(
        typeof created === 'number' &&
          Number.isSafeInteger(created) &&
          created > 0 &&
          release.observations.every((stamp) => Date.parse(stamp) > created),
        'Cannot prove the same-revision refresh is newer than production.',
      );
    }
  }
  const url = immutableDeploymentUrl(
    runCli(
      [
        'deploy',
        '--prebuilt',
        '--prod',
        '--skip-domain',
        '--yes',
        '--meta',
        'sourceRevision=' + revision,
        '--meta',
        'releaseManifestSha256=' + release.manifestSha256,
      ],
      token,
      project,
      owner,
      directory,
    ),
  );
  const stagedHost = new URL(url).hostname;
  details.deploymentUrl = url;
  save('staged');
  await verifyDeployment({
    url,
    release,
    bypass: process.env.VERCEL_AUTOMATION_BYPASS_SECRET,
    confirmIdentity: async (signal) => {
      const staged = await vercel('/v13/deployments/' + stagedHost, signal);
      signal.throwIfAborted();
      const found = staged['id'];
      const metadata = object(staged['meta']);
      assert(
        typeof found === 'string' &&
          deploymentId.test(found) &&
          (id === undefined || found === id) &&
          staged['projectId'] === project &&
          staged['readyState'] === 'READY' &&
          staged['target'] === 'production' &&
          metadata['releaseManifestSha256'] === release.manifestSha256 &&
          metadata['sourceRevision'] === revision,
        'The staged deployment identity does not match the release.',
      );
      if (id === undefined) {
        id = found;
        save('staged');
      }
    },
    confirmAlias: async (signal) => {
      assert.equal(
        servingDeployment(await vercel(servingAlias, signal), project),
        previous,
        'The production domain moved while staging. Inspect both deployments before proceeding.',
      );
    },
    save: (state, result) => {
      details.stagingVerification = result;
      save(state);
    },
  });
  assert(id, 'The staged deployment identity is unavailable.');
  console.log(`Verified staged deployment ${id} at ${url}.`);
  if (!promote) return;

  await verifyDomains();
  const current = await vercel('/v9/projects/' + project);
  assert.equal(
    current['autoAssignCustomDomains'],
    false,
    'Disable automatic production domain assignment in Vercel before promoting.',
  );
  assert.equal(
    current['commandForIgnoringBuildStep'],
    'test "$VERCEL_ENV" = production',
    'Set the production-only Ignored Build Step in Vercel before promoting.',
  );
  await confirmOwner();
  if (await superseded()) return;
  // GitHub and Vercel have no joint transaction. From this point on even
  // a timeout may mean the alias moved. Never reclassify or redeploy here.
  save('promotion-requested');
  runCli(['promote', id, '--yes'], token, project, owner, directory);
  save('promoted');
  await verifyDeployment({
    url: productionUrl,
    release,
    previous: {
      id: previous,
      project,
      lookup: (signal) => vercel('/v13/deployments/' + previous, signal),
      bypass: process.env.VERCEL_AUTOMATION_BYPASS_SECRET,
    },
    confirmAlias: async (signal) => {
      assert.equal(
        servingDeployment(await vercel(productionAlias, signal), project),
        id,
        'The production domain does not point to the verified deployment.',
      );
    },
    save: (state, result) => {
      details.verification = result;
      save(state);
    },
  });
  console.log(`Verified production deployment ${id}. Previous deployment ${previous}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await publish();
  } catch (error) {
    // Child output, fetch errors and assertion values may include credentials or protected URLs.
    console.error(
      error instanceof assert.AssertionError || error instanceof AssetVerificationError
        ? error.message
        : 'Deployment verification failed. Inspect the deployment dashboard and saved receipt.',
    );
    process.exitCode = 1;
  }
}
