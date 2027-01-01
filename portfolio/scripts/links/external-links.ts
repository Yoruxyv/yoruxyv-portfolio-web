// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { execFileSync, spawnSync } from 'node:child_process';
import {
  appendFileSync,
  globSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import {
  manualReview,
  retryable,
  observations,
  recordResults,
  reproduction,
  reviewDeadline,
} from './report.ts';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { productionUrl, sha256, assertFresh } from '../release/vercel-release.ts';
import { cvPath, sitePages, socialImage } from '#portfolio-site';

// shortcut: the two current Pages metadata URLs, removed when the portfolio launches.
const prelaunchFiles = new Map([
  ['https://yoruxyv.github.io/hans-portfolio-web/', 'index.html'],
  ['https://yoruxyv.github.io/hans-portfolio-web/social-card.jpg', 'social-card.jpg'],
]);
const prReleaseFiles = new Map(
  sitePages
    .filter(({ path }) => path !== '')
    .flatMap(({ path, file, image }) => [
      [new URL(path, productionUrl).href, file] as const,
      [
        new URL(`${image}?v=${socialImage.version}`, productionUrl).href,
        image,
      ] as const,
    ]),
);
const artifactNames = new Set([...prelaunchFiles.values(), ...prReleaseFiles.values()]);
type RenderedInventory = { urls: string[]; localFiles: string[] | null };

/** Return only recognized nonempty release targets under the supplied directory. */
export function checkedArtifactFiles(directory: string) {
  const files = new Set(
    globSync('**/*', { cwd: directory }).map((path) => path.replaceAll('\\', '/')),
  );
  return [...artifactNames].filter((name) => {
    if (!files.has(name)) return false;
    const entry = statSync(join(directory, name));
    return entry.isFile() && entry.size > 0;
  });
}

/**
 * Separate network targets from URLs checked against the local artifact.
 * pagesDisabled selects the legacy Pages targets. pullRequest adds localized
 * preview targets. Missing inventory evidence yields unavailable, distinct
 * from a verified inventory that lacks a required file.
 */
export function planPrelaunchScan(
  urls: string[],
  inventory: RenderedInventory | undefined,
  pagesDisabled: boolean,
  pullRequest = false,
) {
  const localTargets = new Map([
    ...(pagesDisabled ? prelaunchFiles : []),
    ...(pullRequest ? prReleaseFiles : []),
  ]);
  const relevant = new Set([...urls, ...(inventory?.urls ?? [])]);
  const local = [...localTargets]
    .filter(([url]) => relevant.has(url))
    .map(([url, file]) => ({
      url,
      file,
      status:
        inventory?.localFiles == null
          ? 'unavailable'
          : inventory.localFiles.includes(file)
            ? 'verified'
            : 'missing',
    }));
  return { urls: urls.filter((url) => !localTargets.has(url)), local };
}

function recentObservations(values: unknown, now: number) {
  if (
    !Array.isArray(values) ||
    values.length !== 3 ||
    !values.every((value: unknown) => typeof value === 'string')
  )
    return false;
  try {
    assertFresh(values, now);
    return true;
  } catch {
    return false;
  }
}

/**
 * Strip fragments from credential-free HTTPS links. Return undefined for rejected input.
 */
export function normalizeUrl(value: string) {
  if (!/^https:\/\//i.test(value)) return;
  const url = URL.parse(value);
  if (!url || url.username || url.password) return;
  url.hash = '';
  return url.href;
}

/** Deduplicate and sort head URLs absent from the comparison inventory. */
export function introducedUrls(base: string[], head: string[]) {
  const previouslyChecked = new Set(base);
  return [...new Set(head)].filter((url) => !previouslyChecked.has(url)).sort();
}

/** Combine source changes with rendered candidates when rendering changed. */
export function planPrScan(
  before: string[],
  after: string[],
  inventory: string[],
  renderingChanged: boolean,
) {
  const authored = new Set(introducedUrls(before, after));
  const rendered = introducedUrls(before, inventory).filter(
    (url) => renderingChanged || authored.has(url),
  );
  return {
    urls: introducedUrls([], [...rendered, ...authored]),
    rendered: rendered.length,
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function canonicalUrls(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every(
      (entry: unknown) => typeof entry === 'string' && normalizeUrl(entry) === entry,
    )
  );
}

/**
 * Validate rendered URLs and optional artifact filenames for this revision.
 * Production requires all three synchronization timestamps to pass the
 * inventory age check against now in epoch milliseconds.
 * @throws On mismatched mode or revision, stale evidence or malformed entries.
 */
export function renderedInventory(
  document: unknown,
  revision: string,
  production: boolean,
  now = Date.now(),
): RenderedInventory {
  if (!document || typeof document !== 'object')
    throw new Error('Missing rendered inventory.');
  if (!('revision' in document) || document.revision !== revision)
    throw new Error('Rendered inventory revision does not match the checkout.');
  if (!('production' in document) || document.production !== production)
    throw new Error('Rendered inventory was built in the wrong mode.');
  if (
    production &&
    (!('observations' in document) || !recentObservations(document.observations, now))
  )
    throw new Error(
      'Rendered inventory has missing or stale synchronized observations.',
    );
  if (!('urls' in document) || !canonicalUrls(document.urls))
    throw new Error('Malformed rendered URL inventory.');
  const localFiles = 'localFiles' in document ? document.localFiles : null;
  if (localFiles !== null && !validArtifactFiles(localFiles))
    throw new Error('Rendered inventory contains invalid artifact filenames.');
  return { urls: document.urls, localFiles };
}

function validArtifactFiles(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every(
      (entry: unknown) => typeof entry === 'string' && artifactNames.has(entry),
    )
  );
}

type Finding = { url: string; status: { code?: number; text: string } };
/** Separate definitive missing pages from transient or inconclusive checks. */
export function classifyLink(status: Finding['status'], timedOut = false) {
  const { code, text } = status;
  if (code === 404 || code === 410) return 'broken';
  if (
    timedOut ||
    code === 429 ||
    (code !== undefined && code >= 500 && code <= 599) ||
    /(?:timed out|connection reset|temporary failure)/i.test(text)
  )
    return 'transient';
  return 'inconclusive';
}

function git(...args: string[]) {
  return execFileSync('git', args, {
    cwd: new URL('../../../', import.meta.url),
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  });
}

// Git reports repository-relative names on either side of the migration.
const dailySource =
  /^(?:portfolio\/)?src\/content\/(?:profile|projects|stories)\.json$/;

/** Include both maintained guides without treating Studio code as public output. */
export function auditsAuthoredLinks(path: string) {
  return /^(?:(?:studio\/)?README\.md|docs\/.*\.md|(?:portfolio\/)?src\/content\/provenance\.json)$/.test(
    path,
  );
}

/** Identify changes that need a rendered inventory, including shared installation inputs. */
export function affectsRendering(path: string) {
  return /^(?:package-lock\.json$|(?:portfolio\/)?(?:src\/|public\/|scripts\/build\/|astro[^/]*\.mjs$|package\.json$))/.test(
    path,
  );
}

function collectSource(
  binary: string,
  directory: string,
  revision: string,
  paths?: Set<string>,
  daily = false,
) {
  const files = git('ls-tree', '-rz', revision)
    .split('\0')
    .flatMap((entry) => {
      const match = /^100(?:644|755) blob ([a-f\d]{40})\t([^\0]+)$/.exec(entry);
      const blob = match?.[1];
      const path = match?.[2];
      if (!blob || !path || (paths && !paths.has(path))) return [];
      if (
        !auditsAuthoredLinks(path) &&
        !(
          paths &&
          /^(?:README\.(?:id|zh-CN)|CHANGELOG|CONTRIBUTING|SECURITY)\.md$/.test(path)
        ) &&
        !(daily && dailySource.test(path)) &&
        !(
          paths &&
          affectsRendering(path) &&
          /\.(?:astro|html|json|ts|mjs|css|svg)$/.test(path)
        )
      )
        return [];
      return [{ path, blob }];
    });
  return extractUrls(
    binary,
    directory,
    files.map(({ path, blob }) => ({
      name: path,
      content: git('cat-file', 'blob', blob),
    })),
  );
}

function extractUrls(
  binary: string,
  directory: string,
  files: { name: string; content: string }[],
) {
  if (files.length === 0) return [];
  const paths = files.map(({ name, content }, index) => {
    const file = join(directory, `input-${index}${extname(name)}`);
    writeFileSync(file, content);
    return file;
  });
  const output = execFileSync(
    binary,
    ['--dump', '--scheme', 'https', '--no-progress', ...paths],
    {
      cwd: directory,
      encoding: 'utf8',
      timeout: 30_000,
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  return output.split(/\r?\n/).flatMap((line) => normalizeUrl(line) ?? []);
}

function findings(value: unknown): Finding[] {
  if (!record(value)) throw new Error('Malformed Lychee results.');
  return Object.values(value).flatMap((group) => {
    if (!Array.isArray(group)) throw new Error('Malformed Lychee response group.');
    return group.map((entry: unknown) => {
      if (
        !record(entry) ||
        typeof entry['url'] !== 'string' ||
        !record(entry['status']) ||
        typeof entry['status']['text'] !== 'string'
      )
        throw new Error('Malformed Lychee response.');
      const { text, code } = entry['status'];
      if (code !== undefined && typeof code !== 'number')
        throw new Error('Malformed Lychee HTTP status.');
      return {
        url: entry['url'],
        status: code === undefined ? { text } : { text, code },
      };
    });
  });
}

function scan(binary: string, urls: string[]) {
  const result = spawnSync(
    'sudo',
    [
      '-u',
      'nobody',
      '--',
      '/usr/bin/env',
      '-i',
      'LANG=C.UTF-8',
      binary,
      '--config',
      '/dev/null',
      '--user-agent',
      'YoruxyvPortfolioLinkAudit/1.0 (+https://github.com/Yoruxyv/yoruxyv-portfolio-web/issues)',
      '--no-progress',
      '--format',
      'json',
      '--scheme',
      'https',
      '--exclude-all-private',
      '--host-concurrency',
      '3',
      '--max-retries',
      '0',
      '--timeout',
      '10',
      '--default-extension',
      'txt',
      '-',
    ],
    {
      cwd: '/tmp',
      input: urls.join('\n') + '\n',
      encoding: 'utf8',
      timeout: 135_000,
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  if (result.error || (result.status !== 0 && result.status !== 2))
    throw new Error(`Lychee scanner failed (exit ${result.status ?? 'unavailable'}).`);
  const report: unknown = JSON.parse(result.stdout);
  return classifyReport(report, urls.length, result.status);
}

/** Reconcile Lychee output against the expected URL count and scanner exit code. */
export function classifyReport(report: unknown, expected: number, exitCode: number) {
  if (exitCode !== 0 && exitCode !== 2) throw new Error('Lychee scanner failed.');
  if (!record(report)) throw new Error('Malformed Lychee report.');
  const errors = findings(report['error_map']);
  const timeouts = findings(report['timeout_map']);
  const excluded = findings(report['excluded_map']);
  if (
    report['total'] !== expected ||
    errors.length !== report['errors'] ||
    timeouts.length !== report['timeouts'] ||
    excluded.length !== report['excludes'] ||
    report['successful'] !==
      expected - errors.length - timeouts.length - excluded.length ||
    report['unknown'] !== 0 ||
    report['unsupported'] !== 0 ||
    errors.length + timeouts.length > 0 !== (exitCode === 2)
  )
    throw new Error('Lychee results do not account for the supplied links.');
  return {
    excluded,
    failed: [
      ...errors.map(({ url, status }) => ({
        url,
        status,
        kind: classifyLink(status),
        timedOut: false,
      })),
      ...timeouts.map(({ url, status }) => ({
        url,
        status,
        kind: classifyLink(status, true),
        timedOut: true,
      })),
    ],
  };
}

function summary(message: string) {
  console.log(message);
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) appendFileSync(file, message + '\n\n');
}

type Mode = 'pr' | 'daily' | 'full';

/** Decide the audit outcome after the single transient retry, keeping all findings visible. */
export function auditOutcome(
  mode: Mode,
  findings: ReturnType<typeof classifyReport>['failed'],
  now = Date.now(),
) {
  const broken = findings.filter(({ kind }) => kind === 'broken').length;
  const inconclusive = findings.length - broken;
  const review = findings.filter((entry) => manualReview(entry, now));
  return {
    broken,
    inconclusive,
    review,
    failed: broken > 0 || (mode === 'full' && inconclusive > review.length),
  };
}

type Scan = ReturnType<typeof scan>;

function reportAttempt(attempt: string, result: Scan) {
  summary(
    `${attempt} showed ${result.failed.length} unresolved and ${result.excluded.length} excluded by scanner policy.`,
  );
  for (const { url, status } of [...result.failed, ...result.excluded]) {
    const target = new URL(url);
    console.log(
      '%s %s %s',
      attempt,
      status.code ?? 'transport',
      target.origin + target.pathname,
    );
  }
  if (result.excluded.length) process.exitCode = 1;
}

async function reportReview(
  urls: string[],
  first: Scan,
  second: Scan | undefined,
  review: Scan['failed'],
) {
  const history = await recordResults(observations(urls, first, second));
  for (const url of history.recovered)
    summary('Scanner access restored for ' + url + '.');
  for (const { url, status } of review) {
    // Only reviewed public destinations can enter annotations or summaries.
    const message = `Manual review required for ${url}. The scanner received HTTP ${status.code} and could not verify the page.`;
    if (process.env.GITHUB_EVENT_NAME === 'schedule' && history.changed(url))
      console.warn('::warning::' + message);
    summary(
      message + (url === reproduction ? ' Review expires ' + reviewDeadline + '.' : ''),
    );
  }
}

function loadInventory(revision: string, production: boolean, required = false) {
  try {
    const document: unknown = JSON.parse(
      readFileSync(process.env.LINK_INVENTORY ?? '', 'utf8'),
    );
    const links = renderedInventory(document, revision, production);
    summary(`Verified rendered inventory with ${links.urls.length} URLs.`);
    return links;
  } catch (error) {
    const reason =
      error instanceof Error && error.message.startsWith('Rendered inventory')
        ? error.message
        : 'Rendered inventory is missing or unreadable.';
    if (required) {
      summary(`Rendered coverage unavailable. ${reason}`);
      throw new Error('Comprehensive audit requires the local rendered inventory.', {
        cause: error,
      });
    }
    summary(`Rendered coverage unavailable. ${reason} Checking authored URLs.`);
    return undefined;
  }
}

/** Full PRs must account for the rendered site even when the authored diff is empty. */
export function completePrInventory(inventory: RenderedInventory | undefined) {
  return Boolean(
    inventory?.urls.length &&
    sitePages.every(
      ({ file, image }) =>
        inventory.localFiles?.includes(file) && inventory.localFiles.includes(image),
    ),
  );
}

/** Read only the fixed HTTPS apex. The response never selects a network host or executable. */
export async function servingHome(request = globalThis.fetch) {
  const response = await request(productionUrl, {
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status !== 200) throw new Error('Serving homepage unavailable.');
  const body = Buffer.from(await response.arrayBuffer());
  const revision =
    /href="https:\/\/github\.com\/Yoruxyv\/yoruxyv-portfolio-web\/tree\/([0-9a-f]{40})"/.exec(
      body.toString(),
    )?.[1];
  if (!revision) throw new Error('Missing production source marker.');
  return { revision, digest: sha256(body) };
}

const registered = new Set([
  productionUrl,
  productionUrl + cvPath,
  ...prReleaseFiles.keys(),
  ...sitePages.map(({ image }) => productionUrl + image),
]);

/** Only exact release targets absent from an older deployment may be deferred.
 * Never discard a destination linked by the serving release or an unregistered URL. */
export function scheduledTargets(
  source: string[],
  rendered: string[],
  serving: string[] | undefined,
  sameRevision: boolean,
) {
  const live = new Set(serving);
  const pending = sameRevision
    ? []
    : [...registered].filter((url) => url !== productionUrl && !live.has(url));
  const urls = introducedUrls(pending, [
    ...source,
    ...rendered,
    ...live,
    ...registered,
  ]);
  return { urls, pending };
}

function reportDeployment(
  revision: string,
  served: string | undefined,
  verified: boolean,
  mode: Mode,
) {
  summary(
    'Checkout ' + revision + '. Serving revision ' + (served || 'unavailable') + '.',
  );
  if (verified) return;
  summary(
    'Partial coverage. No fresh verified deployment inventory could be bound to the apex.',
  );
  if (mode === 'full' || !served) process.exitCode = 1;
}

function localPages(binary: string, directory: string) {
  const pages = extractUrls(
    binary,
    directory,
    globSync('portfolio/dist/**/*.html').map((name) => ({
      name,
      content: readFileSync(name, 'utf8'),
    })),
  );
  if (pages.length === 0)
    throw new Error('Comprehensive audit did not find rendered URLs.');
  return pages;
}

/** A missing receipt can require a fallback build. In that case observe the
 * apex at scan time and keep unverified response data out of workflow files. */
export async function scanIdentity(
  mode: Mode,
  env: NodeJS.ProcessEnv = process.env,
  read = servingHome,
) {
  if (mode === 'pr' || env.LINK_PRODUCTION !== 'true') return;
  if (env.LINK_REUSED_PRODUCTION === 'true')
    return { revision: env.LINK_SERVING_REVISION, digest: env.LINK_SERVING_DIGEST };
  const current = await read().catch(() => undefined);
  if (!current) return;
  console.log('Fallback observation of serving commit ' + current.revision + '.');
  return {
    revision:
      current.revision === env.GITHUB_SHA ? env.GITHUB_SHA : 'different from checkout',
    digest: current.digest,
  };
}

function scheduledCandidates(
  binary: string,
  directory: string,
  mode: 'daily' | 'full',
  revision: string,
  served: string | undefined,
) {
  const managed = process.env.LINK_PRODUCTION === 'true';
  const reuse = process.env.LINK_REUSED_PRODUCTION === 'true';
  const sameRevision = !managed || revision === served;
  const source = collectSource(
    binary,
    directory,
    revision,
    undefined,
    mode === 'daily' || !sameRevision,
  );
  const inventory = loadInventory(
    reuse ? (served ?? '') : revision,
    reuse,
    mode === 'full',
  );
  if (managed) reportDeployment(revision, served, reuse && Boolean(inventory), mode);
  const rendered = inventory?.urls.slice() ?? [];
  if (mode === 'full' && !reuse) rendered.push(...localPages(binary, directory));
  const { urls, pending } = scheduledTargets(
    source,
    rendered,
    reuse ? inventory?.urls : undefined,
    sameRevision,
  );
  for (const url of pending) summary('Pending publication verification: ' + url);
  return { urls, inventory };
}

function collectCandidates(
  binary: string,
  directory: string,
  mode: Mode,
  served: string | undefined,
) {
  const revision = git('rev-parse', 'HEAD').trim();
  if (mode === 'pr') {
    const baseSha = process.env.LINK_BASE_SHA ?? '';
    if (!/^[a-f\d]{40}$/.test(baseSha))
      throw new Error('PR base revision is unavailable.');
    const base = git('merge-base', baseSha, revision).trim();
    const paths = new Set(
      git('diff', '--name-only', '--no-renames', '-z', base, revision).split('\0'),
    );
    const before = collectSource(binary, directory, base, paths);
    const after = collectSource(binary, directory, revision, paths);
    const renderingChanged = [...paths].some((path) => affectsRendering(path));
    // A focused PR has no build. Its complete candidate set is the authored diff.
    const required = renderingChanged || process.env.LINK_AUTHORED_ONLY !== 'true';
    const inventory = required ? loadInventory(revision, false) : undefined;
    if (required && !completePrInventory(inventory)) {
      // Keep scanning authored URLs so an artifact failure cannot hide a broken link.
      summary('Full PR verification requires rendered URLs and all localized targets.');
      process.exitCode = 1;
    }
    const plan = planPrScan(before, after, inventory?.urls ?? [], renderingChanged);
    summary(
      `Rendered inventory contributes ${plan.rendered} of ${plan.urls.length} PR candidates.`,
    );
    return { urls: plan.urls, inventory };
  }
  return scheduledCandidates(binary, directory, mode, revision, served);
}

function reportPrelaunch(plan: ReturnType<typeof planPrelaunchScan>) {
  for (const { url, file, status } of plan.local) {
    summary(`Pre-launch target ${url}. Local artifact ${file}: ${status}.`);
    if (status === 'missing') process.exitCode = 1;
  }
}

/** Do not describe an unstable deployment as a confirmed broken URL.
 * A changed origin is a coverage failure. Preserve every unrelated finding. */
export async function reconcilePromotion(
  mode: Mode,
  remaining: ReturnType<typeof classifyReport>['failed'],
  digest: string | undefined,
  read = servingHome,
) {
  const affected = (f: (typeof remaining)[number]) =>
    f.kind === 'broken' && f.url.startsWith(productionUrl);
  if (mode === 'pr' || !digest || !remaining.some(affected)) return remaining;
  const current = await read().catch(() => undefined);
  if (current?.digest === digest) return remaining;
  for (const { url } of remaining.filter(affected))
    console.log('Unstable production response', new URL(url).pathname);
  summary(
    'Production changed or could not be confirmed during the scan. First-party failures require verification against the new deployment.',
  );
  process.exitCode = 1;
  return remaining.filter((entry) => !affected(entry));
}

async function run() {
  const started = Date.now();
  const mode = process.env.LINK_MODE;
  const binary = process.env.LYCHEE_BIN;
  if (!binary || (mode !== 'pr' && mode !== 'daily' && mode !== 'full'))
    throw new Error('Missing scanner configuration.');
  const directory = mkdtempSync(join(tmpdir(), 'portfolio-urls-'));
  try {
    const identity = await scanIdentity(mode);
    const candidates = collectCandidates(binary, directory, mode, identity?.revision);
    const plan = planPrelaunchScan(
      candidates.urls,
      candidates.inventory,
      process.env.LINK_PAGES_DISABLED === 'true',
      mode === 'pr',
    );
    reportPrelaunch(plan);
    const { urls } = plan;
    summary(`External links (${mode}): ${urls.length} candidate URLs.`);
    if (urls.length === 0) {
      if (mode !== 'pr' && candidates.urls.length === 0)
        throw new Error('Scheduled or manual audit found no external URLs.');
      return;
    }
    const first = scan(binary, urls);
    reportAttempt('Initial scan', first);
    const retry = first.failed.filter(retryable);
    let second: Scan | undefined;
    let remaining = first.failed;
    if (retry.length > 0) {
      summary(`Retrying ${retry.length} transient link responses once.`);
      second = scan(
        binary,
        retry.map(({ url }) => url),
      );
      reportAttempt('Retry', second);
      remaining = [
        ...first.failed.filter((entry) => !retryable(entry)),
        ...second.failed,
      ];
    }
    remaining = await reconcilePromotion(mode, remaining, identity?.digest);
    const { broken, inconclusive, review, failed } = auditOutcome(mode, remaining);
    await reportReview(urls, first, second, review);
    summary(
      `Confirmed broken: ${broken}. Inconclusive: ${inconclusive}. Excluded by scanner policy: ${first.excluded.length + (second?.excluded.length ?? 0)}. Time: ${Math.round((Date.now() - started) / 1_000)}s.`,
    );
    if (failed) process.exitCode = 1;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await run();
  } catch {
    summary(
      'Scanner failure. Verify the binary, URL inputs, egress setup, and report completeness.',
    );
    process.exitCode = 1;
  }
}
