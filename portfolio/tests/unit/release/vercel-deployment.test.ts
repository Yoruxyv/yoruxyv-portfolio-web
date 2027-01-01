// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import {
  cvFile,
  cvPath,
  pageGroups,
  localizedPages,
  missingPages,
  localizedUrls,
  sitePages,
} from '@/seo/site';
import { z } from 'zod';
import {
  immutableDeploymentUrl,
  publish,
  servingDeployment,
  smokeDeployment,
  successor,
  verifyDeployment,
} from '../../../scripts/release/vercel-publish';
import {
  packageRelease,
  securityHeaders,
  productionUrl,
  sha256,
  vercelOutput,
  verifyRelease,
} from '../../../scripts/release/vercel-release';

const revision = 'a'.repeat(40);
const stagingUrl = 'https://portfolio-immutable.vercel.app/';
const stylesheet = '/_astro/Portfolio.BLxsuRJV.css';
const cvCache = 'public, max-age=0, must-revalidate';
const workspaces: string[] = [];
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  for (const path of workspaces.splice(0))
    rmSync(path, { recursive: true, force: true });
});

type VerificationOptions = Parameters<typeof verifyDeployment>[0];

// The first access check runs alone. The next four reads drain as one batch.
function firstBatch(avatar: string) {
  return ['/engineering/', '/id/engineering/', '/id/', '/', avatar];
}

function allRequests(avatar: string) {
  return [
    ...firstBatch(avatar),
    '/robots.txt',
    '/sitemap.xml',
    '/social-card-id.jpg',
    '/social-card-zh.jpg',
    '/social-card.jpg',
    '/zh/engineering/',
    '/zh/',
    '/id/privacy/',
    '/privacy/',
    '/zh/privacy/',
    '/' + cvPath,
    ...['/', '/id/', '/zh/'].flatMap((home) => [
      home + 'lost/',
      home + 'lost/index.html',
      home + 'missing/verification/',
    ]),
  ];
}

// Keep errors on the same response path as real files so shared deployment
// headers apply to both. Override only the error document's own properties.
function missingDocument(url: URL) {
  return missingPages.find(({ path, file, prefix }) =>
    [path, file, prefix + 'missing/verification/'].includes(url.pathname.slice(1)),
  );
}

const missingHeaders = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
};

function verificationFixture(
  phase: 'staging' | 'production' = 'production',
  sizes?: Record<string, number>,
  asset = stylesheet,
) {
  const { dist, directory, evidence } = fixture(sizes);
  if (phase === 'staging') {
    mkdirSync(join(dist, '_astro'));
    writeFileSync(
      join(dist, asset.slice(1)),
      asset === stylesheet ? 'a{color:navy}' : 'export {}',
    );
  }
  packageRelease(dist, directory, revision, evidence);
  const release = verifyRelease(directory, revision);
  const avatar = `/profile/${release.avatarSha256}.webp`;
  const confirmAlias = vi
    .fn<VerificationOptions['confirmAlias']>()
    .mockResolvedValue(undefined);
  const confirmIdentity = vi
    .fn<NonNullable<VerificationOptions['confirmIdentity']>>()
    .mockResolvedValue(undefined);
  const save = vi.fn<VerificationOptions['save']>();
  const respond = (url: URL) => {
    const missing = missingDocument(url);
    const file =
      missing?.file ??
      sitePages.find(({ path }) => '/' + path === url.pathname)?.file ??
      url.pathname.slice(1);
    return new Response(readFileSync(join(dist, file)), {
      status: missing ? 404 : 200,
      headers: {
        'Content-Type':
          file === cvPath
            ? 'application/pdf'
            : file.endsWith('.jpg')
              ? 'image/jpeg'
              : file.endsWith('.html')
                ? 'text/html'
                : 'text/plain',
        'Cache-Control': [avatar, asset].includes(url.pathname)
          ? 'immutable'
          : file === cvPath
            ? cvCache
            : 'must-revalidate',
        ...(missing && missingHeaders),
        'X-Robots-Tag': 'noindex',
        ...securityHeaders,
        ...(url.pathname === asset && {
          'Content-Type':
            asset === stylesheet ? 'text/css' : 'text/javascript; charset=utf-8',
        }),
      },
    });
  };
  const verification = (
    request: VerificationOptions['request'],
    previous?: VerificationOptions['previous'],
  ) =>
    verifyDeployment({
      url: phase === 'staging' ? stagingUrl : productionUrl,
      release,
      bypass: phase === 'staging' ? 'fixture-bypass' : undefined,
      confirmIdentity: phase === 'staging' ? confirmIdentity : undefined,
      confirmAlias,
      save,
      request,
      previous,
    });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  return {
    avatar,
    dist,
    directory,
    confirmAlias,
    confirmIdentity,
    save,
    respond,
    verification,
    release,
  };
}

const nextRevision = 'b'.repeat(40);

function mainRef(sha: string) {
  return { ref: 'refs/heads/main', object: { type: 'commit', sha } };
}

function ahead(base: string, ...commits: string[]) {
  return {
    status: 'ahead',
    ahead_by: commits.length,
    behind_by: 0,
    total_commits: commits.length,
    base_commit: { sha: base },
    merge_base_commit: { sha: base },
    commits: commits.map((sha) => ({ sha })),
  };
}

it('allows only the last of several rapid main merges to proceed', async () => {
  const revisions = [revision, nextRevision, 'c'.repeat(40), 'd'.repeat(40)];
  const latest = 'd'.repeat(40);
  const github = (path: string) => {
    if (path === 'git/ref/heads/main') return Promise.resolve(mainRef(latest));
    const index = revisions.findIndex((base) => path === `compare/${base}...${latest}`);
    expect(index).toBeGreaterThanOrEqual(0);
    return Promise.resolve(
      ahead(revisions[index] ?? '', ...revisions.slice(index + 1)),
    );
  };
  for (const candidate of revisions.slice(0, 3))
    expect(await successor(github, candidate)).toBe(latest);
  expect(await successor(github, latest, revision)).toBeUndefined();
  const rapid = vi
    .fn()
    .mockResolvedValueOnce(mainRef(nextRevision))
    .mockResolvedValueOnce(ahead(revision, nextRevision))
    .mockResolvedValueOnce(mainRef(latest))
    .mockResolvedValueOnce(ahead(nextRevision, latest))
    .mockResolvedValueOnce(mainRef(latest));
  expect(await successor(rapid, revision)).toBe(latest);
  expect(rapid).toHaveBeenNthCalledWith(4, `compare/${nextRevision}...${latest}`);
});

it('rejects rollbacks, divergent or incomplete comparisons and movement during proof', async () => {
  const valid = ahead(revision, nextRevision);
  for (const change of [
    { status: 'behind' },
    { status: 'diverged' },
    { behind_by: 1 },
    { ahead_by: 0 },
    { ahead_by: '1' },
    { total_commits: 2 },
    { commits: [] },
    { commits: [{ sha: revision }] },
    { base_commit: { sha: nextRevision } },
    { merge_base_commit: { sha: nextRevision } },
  ]) {
    await expect(
      successor(
        (path) =>
          Promise.resolve(
            path.startsWith('git/') ? mainRef(nextRevision) : { ...valid, ...change },
          ),
        revision,
      ),
    ).rejects.toThrow();
  }
  const moved = vi
    .fn()
    .mockResolvedValueOnce(mainRef(nextRevision))
    .mockResolvedValueOnce(valid)
    .mockResolvedValueOnce(mainRef(revision));
  await expect(successor(moved, revision)).rejects.toThrow('changed during');
  // A rerun at a rewound main must not overwrite the newer live deployment.
  await expect(
    successor(
      (path) =>
        Promise.resolve(
          path.startsWith('git/') ? mainRef(revision) : { status: 'behind' },
        ),
      revision,
      nextRevision,
    ),
  ).rejects.toThrow('history');
});

// Exercise the real manifest, both smoke passes, CLI ordering and durable
// receipt writes. These substitutes never send a request or spawn Vercel.
function publicationFixture() {
  const { directory, release, respond } = verificationFixture('staging');
  const receipt = join(directory, '..', 'attempt.json');
  const summary = join(directory, '..', 'summary.md');
  for (const [name, value] of Object.entries({
    GITHUB_TOKEN: 'fixture',
    GITHUB_REPOSITORY: 'owner/project',
    GITHUB_REF: 'refs/heads/main',
    GITHUB_SHA: revision,
    GITHUB_STEP_SUMMARY: summary,
    VERCEL_PROJECT_ID: 'prj_fixture',
    VERCEL_ORG_ID: 'team_fixture',
    VERCEL_TOKEN: 'fixture',
    PROMOTE_PRODUCTION: 'true',
  }))
    vi.stubEnv(name, value);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const original = 'dpl_previous';
  const staged = 'dpl_stage';
  const deployment = {
    projectId: 'prj_fixture',
    readyState: 'READY',
    target: 'production',
    meta: { sourceRevision: revision, releaseManifestSha256: release.manifestSha256 },
  };
  const onRequest: (url: URL) => Response | undefined = () => undefined;
  const onCli: (command: string) => void = () => undefined;
  const state = {
    main: revision,
    alias: original,
    promoted: false,
    stage: { ...deployment, id: staged },
    live: {
      ...deployment,
      meta: { ...deployment.meta },
      id: original,
      url: 'previous.vercel.app',
      createdAt: Date.now() - 3600000,
    },
    onRequest,
    onCli,
  };
  const history: string[] = [];
  const read = () =>
    z.record(z.string(), z.unknown()).parse(JSON.parse(readFileSync(receipt, 'utf8')));
  const command = (args: string[]) => {
    const action = args[0] ?? '';
    history.push(action);
    if (action === 'promote') {
      expect(read()['state']).toBe('promotion-requested');
      expect(args).toEqual(['promote', staged, '--yes']);
    } else expect(args).toContain('--skip-domain');
    state.onCli(action);
    if (action === 'promote') {
      state.promoted = true;
      state.alias = staged;
    }
    return stagingUrl;
  };
  const respondApi = (url: URL) => {
    if (url.pathname.startsWith('/v4/aliases/'))
      return { projectId: 'prj_fixture', deploymentId: state.alias };
    if (url.pathname === '/v13/deployments/' + original) return state.live;
    if (url.pathname === '/v13/deployments/' + new URL(stagingUrl).hostname)
      return state.stage;
    if (url.pathname === '/v9/projects/prj_fixture')
      return {
        autoAssignCustomDomains: false,
        commandForIgnoringBuildStep: 'test "$VERCEL_ENV" = production',
      };
    throw Error('Unexpected Vercel endpoint');
  };
  const request = (url: URL) => {
    const injected = state.onRequest(url);
    if (injected) return injected;
    if (url.hostname === 'api.github.com') {
      if (url.pathname === '/repos/owner/project/git/ref/heads/main')
        return Response.json(mainRef(state.main));
      if (
        url.pathname ===
        '/repos/owner/project/compare/' + revision + '...' + nextRevision
      )
        return Response.json(ahead(revision, nextRevision));
      throw Error('Unexpected GitHub endpoint');
    }
    if (url.hostname === 'api.vercel.com') return Response.json(respondApi(url));
    if (url.hostname === 'www.yoruxyv.dev')
      return Response.redirect(productionUrl + url.pathname.slice(1), 308);
    if (url.origin === new URL(productionUrl).origin && !state.promoted)
      return new Response();
    return respond(url);
  };
  vi.stubGlobal('fetch', (url: string | URL) => Promise.resolve(request(new URL(url))));
  return {
    state,
    history,
    read,
    receipt,
    summary,
    directory,
    publish: () => publish(directory, receipt, command),
  };
}

it.each(['before staging', 'during staging', 'during smoke', 'after verification'])(
  'records a proven successor %s without promoting',
  async (when) => {
    const f = publicationFixture();
    const early = when === 'before staging';
    if (early) f.state.main = nextRevision;
    f.state.onCli = () => {
      if (when === 'during staging') f.state.main = nextRevision;
    };
    f.state.onRequest = (url) => {
      if (
        (when === 'during smoke' && url.href === stagingUrl) ||
        (when === 'after verification' && url.pathname.startsWith('/v9/'))
      )
        f.state.main = nextRevision;
      return undefined;
    };
    await f.publish();
    const receipt = f.read();
    expect(f.history).toEqual(early ? [] : ['deploy']);
    expect(receipt).toMatchObject({
      state: 'superseded',
      revision,
      supersededBy: nextRevision,
      previousProductionId: 'dpl_previous',
    });
    expect(receipt['verification']).toBeUndefined();
    if (early) {
      expect(receipt['deploymentId']).toBeUndefined();
      expect(receipt['deploymentUrl']).toBeUndefined();
      expect(receipt['stagingVerification']).toBeUndefined();
    } else
      expect(receipt).toMatchObject({
        deploymentId: 'dpl_stage',
        stagingVerification: { attempts: 1, deadlineExceeded: false },
      });
    expect(readFileSync(f.summary, 'utf8')).toContain('No promotion requested');
  },
);

it.each(['stable', 'during promotion', 'during production smoke'])(
  'finishes production checks with main movement %s',
  async (when) => {
    const f = publicationFixture();
    f.state.onCli = (action) => {
      if (action === 'promote' && when === 'during promotion')
        f.state.main = nextRevision;
    };
    f.state.onRequest = (url) => {
      if (
        f.state.promoted &&
        when === 'during production smoke' &&
        url.href === productionUrl
      )
        f.state.main = nextRevision;
      return undefined;
    };
    await f.publish();
    expect(f.history).toEqual(['deploy', 'promote']);
    expect(f.read()).toMatchObject({
      state: 'production-verified',
      deploymentId: 'dpl_stage',
      previousProductionId: 'dpl_previous',
      verification: { attempts: 1, deadlineExceeded: false },
    });
    expect(f.read()['supersededBy']).toBeUndefined();
  },
);

it('rejects an older same-revision snapshot, but permits a new scheduled refresh', async () => {
  const f = publicationFixture();
  f.state.live.meta.releaseManifestSha256 = 'f'.repeat(64);
  const created = f.state.live.createdAt;
  f.state.live.createdAt = Date.now();
  await expect(f.publish()).rejects.toThrow('same-revision');
  expect(f.history).toEqual([]);
  f.state.live.createdAt = created;
  await f.publish();
  expect(f.read()['state']).toBe('production-verified');
});

it('keeps an explicitly staged release outside the promotion policy', async () => {
  const f = publicationFixture();
  vi.stubEnv('PROMOTE_PRODUCTION', 'false');
  f.state.main = nextRevision;
  await f.publish();
  expect(f.history).toEqual(['deploy']);
  expect(f.read()['state']).toBe('staging-verified');
});

it('fails closed on unavailable, unauthenticated, malformed or ambiguous main evidence', async () => {
  const f = publicationFixture();
  for (const response of [
    new Response(null, { status: 401 }),
    new Response(null, { status: 503 }),
    new Response('invalid JSON'),
    Response.json(null),
    Response.json({}),
    Response.json(mainRef('abc')),
    Response.json({ ...mainRef(nextRevision), ref: 'refs/heads/test' }),
    Response.json({
      ref: 'refs/heads/main',
      object: { type: 'tag', sha: nextRevision },
    }),
    Response.json(mainRef(nextRevision), { status: 202 }),
  ]) {
    f.state.onRequest = (url) =>
      url.hostname === 'api.github.com' ? response : undefined;
    await expect(f.publish()).rejects.toThrow();
  }
  f.state.main = nextRevision;
  f.state.onRequest = (url) =>
    url.pathname.includes('/compare/')
      ? new Response(null, { status: 403 })
      : undefined;
  await expect(f.publish()).rejects.toThrow('403');
  expect(f.history).toEqual([]);
  expect(existsSync(f.receipt)).toBe(false);
});

it.each(['alias', 'ownership', 'smoke', 'header', 'build', 'expired', 'history'])(
  'a newer revision cannot excuse a staged %s failure',
  async (failure) => {
    const f = publicationFixture();
    f.state.onCli = () => {
      f.state.main = nextRevision;
      if (failure === 'alias') f.state.alias = 'dpl_changed';
      if (failure === 'ownership') f.state.stage.projectId = 'prj_other';
      if (failure === 'build') f.state.stage.meta.sourceRevision = nextRevision;
      if (failure === 'expired')
        vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 27 * 3600000);
    };
    f.state.onRequest = (url) => {
      if (failure === 'history' && url.pathname.includes('/compare/'))
        return Response.json({ status: 'diverged' });
      if (url.href === stagingUrl && failure === 'smoke')
        return new Response('bad', { status: 500 });
      if (url.href === stagingUrl && failure === 'header')
        return new Response('bad', { headers: { 'Content-Type': 'text/html' } });
      return undefined;
    };
    await expect(f.publish()).rejects.toThrow();
    expect(f.history).toEqual(['deploy']);
    expect(f.read()['state']).toBe(
      ['expired', 'history'].includes(failure)
        ? 'staging-verified'
        : 'staging-verification-failed',
    );
  },
);

it.each(['CLI rejected', 'outcome unknown', 'production verification'])(
  'retains recovery evidence after promotion when %s',
  async (failure) => {
    const f = publicationFixture();
    f.state.onCli = (action) => {
      if (action !== 'promote') return;
      f.state.main = nextRevision;
      if (failure === 'outcome unknown') f.state.alias = 'dpl_stage';
      if (failure !== 'production verification') throw Error(failure);
    };
    f.state.onRequest = (url) =>
      f.state.promoted && url.href === productionUrl
        ? new Response(null, { status: 500 })
        : undefined;
    await expect(f.publish()).rejects.toThrow();
    expect(f.history).toEqual(['deploy', 'promote']);
    expect(f.read()).toMatchObject({
      state:
        failure === 'production verification'
          ? 'production-verification-failed'
          : 'promotion-requested',
      previousProductionId: 'dpl_previous',
    });
  },
);

it('validates the release before allowing an early exit', async () => {
  const f = publicationFixture();
  f.state.main = nextRevision;
  writeFileSync(join(f.directory, 'manifest.json'), '{}');
  await expect(f.publish()).rejects.toThrow('indexing policy');
  expect(f.history).toEqual([]);
});

it('accepts whole Cache-Control flags with mixed case, spaces and horizontal tabs', async () => {
  const { respond, verification } = verificationFixture();
  for (const [before, after] of [
    [' ', ''],
    [' \t', '\t '],
  ]) {
    await verification((url) => {
      const response = respond(url);
      const flag = response.headers
        .get('cache-control')
        ?.split(', ')
        .at(-1)
        ?.toUpperCase();
      response.headers.set(
        'cache-control',
        `public, ext="one,two",${before}${flag}${after}, max-age=0`,
      );
      return Promise.resolve(response);
    });
  }
});

it.each(['immutable', 'must-revalidate'])(
  'rejects near matches, quoted values and non-HTTP whitespace for %s',
  async (flag) => {
    const { respond, verification, save } = verificationFixture();
    for (const value of [
      `not-${flag}`,
      `${flag}-later`,
      `other=${flag}`,
      `other="one,${flag},two"`,
      `other="escaped\\",${flag},end"`,
      `\u00a0${flag}`,
      `${flag}\u00a0`,
      `\v${flag}`,
      `${flag}\f`,
    ]) {
      const check = verification((url) => {
        const response = respond(url);
        if (response.headers.get('cache-control') === flag)
          response.headers.set('cache-control', 'public, ' + value);
        return Promise.resolve(response);
      });
      await expect(check, value).rejects.toThrow(
        flag === 'immutable' ? 'must be immutable' : 'must revalidate',
      );
      expect(save.mock.lastCall?.[1].attempts).toBe(1);
    }
  },
);

it('bounds reads and finishes all integrity checks before final alias confirmation', async () => {
  const { confirmAlias, respond, verification } = verificationFixture();
  let active = 0;
  let peak = 0;
  await verification(async (url) => {
    expect(confirmAlias).toHaveBeenCalledTimes(1);
    peak = Math.max(peak, ++active);
    await Promise.resolve();
    active--;
    return respond(url);
  });
  expect(peak).toBe(4);
  expect(active).toBe(0);
  expect(confirmAlias).toHaveBeenCalledTimes(2);
});

it('a concurrent integrity failure prevents retry of an immutable 404', async () => {
  const { avatar, respond, verification, save } = verificationFixture();
  const request = vi.fn(async (url: URL) => {
    if (url.pathname === avatar) return new Response(null, { status: 404 });
    if (url.pathname === '/id/engineering/') {
      const response = respond(url);
      const bytes = new Uint8Array(await response.arrayBuffer());
      bytes[0] = 0;
      return new Response(bytes, { headers: response.headers });
    }
    return respond(url);
  });
  await expect(verification(request)).rejects.toThrow('Deployed bytes differ');
  expect(request).toHaveBeenCalledTimes(5);
  expect(request.mock.calls.map(([url]) => url.pathname)).toContain(avatar);
  expect(save.mock.lastCall?.[1]).toMatchObject({
    attempts: 1,
    failures: [{ path: '/id/engineering/' }],
  });
});

const previousHost = 'portfolio-previous.vercel.app';
const previousId = 'dpl_previous';
const project = 'prj_portfolio';

// Synthetic pages reproduce the incident lengths. The scheduled refresh changed
// the manifest on the same revision, while the earlier push changed the revision.
function propagationFixture(path = '/engineering/', oldSize = 1200, newSize = 1200) {
  const missing = missingDocument(new URL(path, productionUrl));
  const key = missing ? '/' + missing.path : path;
  const checks = verificationFixture('production', { [key]: newSize });
  const sourceRevision = path === '/' ? revision : 'b'.repeat(40);
  const oldPage = Buffer.from(
    `<a href="https://github.com/Yoruxyv/yoruxyv-portfolio-web/tree/${sourceRevision}">Previous</a>`.padEnd(
      oldSize,
    ),
  );
  const deployment = {
    id: previousId,
    projectId: project,
    url: previousHost,
    readyState: 'READY',
    target: 'production',
    meta: { sourceRevision, releaseManifestSha256: 'c'.repeat(64) },
  };
  const lookup = vi
    .fn<NonNullable<VerificationOptions['previous']>['lookup']>()
    .mockResolvedValue(deployment);
  const previous = { id: previousId, project, lookup, bypass: 'fixture-secret' };
  const cached = (body = oldPage) =>
    new Response(body, {
      status: missing ? 404 : 200,
      headers: {
        ...securityHeaders,
        'content-type': 'text/html',
        'cache-control': missing ? 'no-store' : 'public, max-age=0, must-revalidate',
        'x-vercel-cache': 'HIT',
        'x-robots-tag': 'noindex',
      },
    });
  const request = vi.fn<NonNullable<VerificationOptions['request']>>((url) =>
    Promise.resolve(url.pathname === path ? cached() : checks.respond(url)),
  );
  const run = () => checks.verification(request, previous);
  return { ...checks, run, cached, oldPage, deployment, lookup, request, previous };
}

// Run 52703722943 served the prior 17,932-byte zh error page on a MISS.
// Keep synthetic source links and bodies so no hosted artifact is needed.
it.each([
  ['/zh/lost/', 'MISS'],
  ['/lost/index.html', 'HIT'],
  ['/id/missing/verification/', 'MISS'],
  ['/zh/engineering/', 'MISS'],
  ['/id/privacy/', 'MISS'],
  ['/', 'MISS'],
])('rechecks %s after a verified previous document on %s', async (path, cache) => {
  vi.useFakeTimers({ now: 0 });
  const { run, request, respond, save, lookup, oldPage, cached, avatar } =
    propagationFixture(path, 17_932, 17_932);
  let stale = true;
  request.mockImplementation((url) => {
    if (url.pathname !== path || !stale) return Promise.resolve(respond(url));
    const response = cached();
    response.headers.set('x-vercel-cache', cache);
    if (url.hostname === previousHost) stale = false;
    return Promise.resolve(response);
  });
  await Promise.all([run(), vi.advanceTimersByTimeAsync(2_000)]);
  expect(lookup).toHaveBeenCalledOnce();
  expect(
    request.mock.calls
      .filter(([url]) => url.hostname === previousHost)
      .map(([url]) => url.pathname),
  ).toEqual([path]);
  const routes = allRequests(avatar);
  expect(request.mock.calls.slice(-routes.length).map(([url]) => url.pathname)).toEqual(
    routes,
  );
  expect(save.mock.lastCall?.[0]).toBe('production-verified');
  expect(save.mock.lastCall?.[1]).toMatchObject({
    attempts: 2,
    failures: [
      {
        path,
        status: path.includes('lost') || path.includes('missing') ? 404 : 200,
        vercelCache: cache,
        mismatch: {
          previousPage: 'matched',
          actualBytes: oldPage.length,
          actualSha256: sha256(oldPage),
          expectedBytes: 17_932,
        },
      },
    ],
  });
});

it.each([
  'Content-Security-Policy',
  'X-Content-Type-Options',
  'content-type',
  'cache-control',
  'x-robots-tag',
])('rejects a previous error document with missing %s before lookup', async (name) => {
  const { run, request, respond, cached, lookup, save } =
    propagationFixture('/zh/lost/');
  request.mockImplementation((url) => {
    if (url.pathname !== '/zh/lost/') return Promise.resolve(respond(url));
    const response = cached();
    response.headers.delete(name);
    return Promise.resolve(response);
  });
  await expect(run()).rejects.toThrow();
  expect(lookup).not.toHaveBeenCalled();
  expect(save.mock.lastCall?.[1].attempts).toBe(1);
});

it.each(['corrupt', 'soft 404', 'protected policy', 'protected status'])(
  'rejects %s even on the same error route with matching lengths',
  async (fault) => {
    const path = '/zh/lost/';
    const { run, request, respond, cached, oldPage, save } = propagationFixture(
      path,
      17_932,
      17_932,
    );
    request.mockImplementation((url) => {
      if (url.pathname !== path) return Promise.resolve(respond(url));
      const protectedRead = url.hostname === previousHost;
      const bytes = Buffer.from(oldPage);
      if (!protectedRead && fault === 'corrupt') bytes[bytes.length - 1] = 0;
      const response = cached(bytes);
      response.headers.set('x-vercel-cache', 'MISS');
      if (protectedRead && fault === 'protected policy')
        response.headers.delete('cache-control');
      if (fault === (protectedRead ? 'protected status' : 'soft 404'))
        return Promise.resolve(new Response(bytes, { headers: response.headers }));
      return Promise.resolve(response);
    });
    await expect(run()).rejects.toThrow();
    expect(save.mock.lastCall?.[0]).toBe('production-verification-failed');
    expect(save.mock.lastCall?.[1].attempts).toBe(1);
  },
);

it.each([
  ['50246127828', '/id/', 205_825, 205_825],
  ['50470759488', '/', 202_883, 205_250],
] as const)(
  'rechecks the full apex after a proven previous page in run %s',
  async (_, path, oldSize, newSize) => {
    vi.useFakeTimers({ now: 0 });
    const { run, release, respond, oldPage, request, save, confirmAlias, lookup } =
      propagationFixture(path, oldSize, newSize);
    const done = run();
    await vi.advanceTimersByTimeAsync(1_999);
    expect(confirmAlias).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledOnce();
    expect(save.mock.lastCall?.[0]).toBe('promoted');
    const firstPass = request.mock.calls.length;
    request.mockImplementation((url) => Promise.resolve(respond(url)));
    await vi.advanceTimersByTimeAsync(1);
    await done;
    expect(confirmAlias).toHaveBeenCalledTimes(3);
    expect(request.mock.calls.slice(firstPass).map(([url]) => url.pathname)).toEqual(
      allRequests(`/profile/${release.avatarSha256}.webp`),
    );
    expect(
      request.mock.calls
        .filter(([url]) => url.hostname === previousHost)
        .map(([url]) => url.href),
    ).toEqual([`https://${previousHost}${path}`]);
    for (const [url, init] of request.mock.calls) {
      expect(init.redirect).toBe('error');
      expect(new Headers(init.headers).get('x-vercel-protection-bypass')).toBe(
        url.hostname === previousHost ? 'fixture-secret' : null,
      );
    }
    expect(save.mock.lastCall?.[0]).toBe('production-verified');
    expect(save.mock.lastCall?.[1]).toMatchObject({
      attempts: 2,
      deadlineExceeded: false,
      failures: [
        {
          path,
          status: 200,
          vercelCache: 'HIT',
          mismatch: {
            actualBytes: oldSize,
            expectedBytes: newSize,
            actualSha256: sha256(oldPage),
            expectedSha256: sha256(
              new Uint8Array(await respond(new URL(path, productionUrl)).arrayBuffer()),
            ),
            previousPage: 'matched',
          },
        },
      ],
    });
    expect(JSON.stringify(save.mock.calls)).not.toMatch(/fixture-secret|<a href/);
  },
);

it('preserves both previous responses when one batch recovers', async () => {
  vi.useFakeTimers();
  const { run, request, respond, save, cached, confirmAlias } =
    propagationFixture('/lost/index.html');
  request.mockImplementation((url) =>
    Promise.resolve(
      confirmAlias.mock.calls.length === 1 &&
        ['/lost/index.html', '/missing/verification/'].includes(url.pathname)
        ? cached()
        : respond(url),
    ),
  );
  await Promise.all([run(), vi.advanceTimersByTimeAsync(2000)]);
  expect(save.mock.lastCall?.[1]).toMatchObject({
    attempts: 2,
    failures: [
      {
        path: '/lost/index.html',
        mismatch: { previousPage: 'matched' },
        concurrent: [
          { path: '/missing/verification/', mismatch: { previousPage: 'matched' } },
        ],
      },
    ],
  });
});

it('never accepts a persistent previous page, including on the last pass', async () => {
  vi.useFakeTimers({ now: 0 });
  const { run, save, lookup, confirmAlias } = propagationFixture();
  const failure = expect(run()).rejects.toThrow('Deployed bytes differ');
  await vi.advanceTimersByTimeAsync(17_000);
  await failure;
  expect(lookup).toHaveBeenCalledTimes(4);
  expect(confirmAlias).toHaveBeenCalledTimes(4);
  expect(save.mock.calls.map(([state]) => state)).toEqual([
    'promoted',
    'promoted',
    'promoted',
    'production-verification-failed',
  ]);
  expect(
    save.mock.lastCall?.[1].failures.map(({ timestamp }) => Date.parse(timestamp)),
  ).toEqual([0, 2_000, 7_000, 17_000]);
});

it('rejects a cache HIT with the previous length but an unknown digest immediately', async () => {
  const { run, oldPage, cached, request, save } = propagationFixture(
    '/engineering/',
    1150,
    1200,
  );
  const corrupt = Buffer.from(oldPage);
  corrupt[0] = 0;
  request.mockResolvedValueOnce(cached(corrupt));
  await expect(run()).rejects.toThrow('Deployed size differs');
  expect(request).toHaveBeenCalledTimes(2);
  expect(save.mock.lastCall?.[1]).toMatchObject({
    attempts: 1,
    failures: [
      { mismatch: { actualSha256: sha256(corrupt), previousPage: 'different' } },
    ],
  });
});

it.each([
  ['content-type', 'text/plain', 'must be HTML'],
  ['x-content-type-options', 'invalid', 'Unexpected X-Content-Type-Options'],
  ['cache-control', 'not-must-revalidate', 'must revalidate'],
  ['x-robots-tag', 'index', 'unexpected indexing policy'],
])('does not investigate a page with unexpected %s', async (key, value, message) => {
  const { run, cached, request, lookup } = propagationFixture();
  const response = cached();
  response.headers.set(key, value);
  request.mockResolvedValueOnce(response);
  await expect(run()).rejects.toThrow(message);
  expect(request).toHaveBeenCalledOnce();
  expect(lookup).not.toHaveBeenCalled();
});

it('never retries unknown equal-length HTML on a MISS', async () => {
  const { run, request, cached, oldPage, save } = propagationFixture();
  const corrupt = Buffer.from(oldPage);
  corrupt[corrupt.length - 1] = 0;
  const response = cached(corrupt);
  response.headers.set('x-vercel-cache', 'MISS');
  request.mockResolvedValueOnce(response);
  await expect(run()).rejects.toThrow('Deployed bytes differ');
  expect(save.mock.lastCall?.[1]).toMatchObject({
    attempts: 1,
    failures: [
      {
        mismatch: { previousPage: 'different' },
        retryInMs: null,
      },
    ],
  });
});

it('cancels a pending recheck without starting another pass', async () => {
  vi.useFakeTimers();
  const { release, request, previous, save, confirmAlias } =
    propagationFixture('/zh/lost/');
  const controller = new AbortController();
  const result = verifyDeployment({
    url: productionUrl,
    release,
    request,
    previous,
    confirmAlias,
    save,
    signal: controller.signal,
  });
  await vi.advanceTimersByTimeAsync(1_000);
  expect(save.mock.lastCall?.[0]).toBe('promoted');
  controller.abort();
  await expect(result).rejects.toThrow('Verification cancelled');
  await vi.advanceTimersByTimeAsync(45_000);
  expect(confirmAlias).toHaveBeenCalledOnce();
  expect(save.mock.lastCall?.[0]).toBe('production-verification-failed');
  expect(save.mock.lastCall?.[1]).toMatchObject({
    attempts: 1,
    deadlineExceeded: false,
    failures: [{ path: '/zh/lost/' }],
  });
});

it('keeps cached HTML mismatches terminal on staging', async () => {
  const { verification, respond } = verificationFixture('staging');
  const { previous, cached, lookup } = propagationFixture();
  await expect(
    verification(
      (url) => Promise.resolve(url.pathname === '/id/' ? cached() : respond(url)),
      previous,
    ),
  ).rejects.toThrow('Deployed size differs');
  expect(lookup).not.toHaveBeenCalled();
});

it('prioritizes a simultaneous corrupt file over a cached page and a 404', async () => {
  const { run, request, lookup, avatar, cached, respond, save } =
    propagationFixture('/');
  request.mockImplementation((url) => {
    if (url.pathname === '/') return Promise.resolve(cached());
    if (url.pathname === avatar)
      return Promise.resolve(new Response(null, { status: 404 }));
    if (url.pathname === '/id/engineering/')
      return Promise.resolve(
        new Response('corrupt', { headers: respond(url).headers }),
      );
    return Promise.resolve(respond(url));
  });
  await expect(run()).rejects.toThrow(
    'Deployed size differs for /id/engineering/index.html',
  );
  expect(lookup).not.toHaveBeenCalled();
  expect(save.mock.lastCall?.[1].attempts).toBe(1);
});

it('keeps evidence lookup errors private and the original mismatch terminal', async () => {
  const { run, lookup, save } = propagationFixture();
  lookup.mockRejectedValueOnce(new Error('provider-secret'));
  await expect(run()).rejects.toThrow('Deployed bytes differ');
  expect(save).toHaveBeenCalledOnce();
  expect(save.mock.lastCall?.[1].failures[0]?.mismatch?.previousPage).toBe(
    'unavailable',
  );
  expect(JSON.stringify(save.mock.calls)).not.toContain('provider-secret');
  expect(console.warn).toHaveBeenCalledOnce();
  expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(
    'provider-secret',
  );
});

it('cancels the protected response body when previous content cannot be verified', async () => {
  const { run, request, cached } = propagationFixture();
  const cancel = vi.fn();
  request
    .mockResolvedValueOnce(cached())
    .mockResolvedValueOnce(
      new Response(new ReadableStream({ cancel }), { status: 401 }),
    );
  await expect(run()).rejects.toThrow('Deployed bytes differ');
  expect(cancel).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledTimes(2);
});

it.each([
  { id: 'dpl_wrong' },
  { projectId: 'prj_other' },
  { target: 'preview' },
  { readyState: 'ERROR' },
  { url: 'evil.vercel.app.example' },
  { url: 'wrong@evil.vercel.app' },
  { meta: {} },
])(
  'stops before sending credentials for invalid previous identity %j',
  async (override) => {
    const { run, deployment, lookup, request, save } = propagationFixture();
    lookup.mockResolvedValue({ ...deployment, ...override });
    await expect(run()).rejects.toThrow('Deployed bytes differ');
    expect(request).toHaveBeenCalledOnce();
    expect(save.mock.lastCall?.[0]).toBe('production-verification-failed');
    expect(save.mock.lastCall?.[1].failures[0]?.mismatch?.previousPage).toBe(
      'invalid-identity',
    );
  },
);

it('requires the previous page to identify the recorded source revision', async () => {
  const { run, lookup, deployment, save } = propagationFixture();
  lookup.mockResolvedValue({
    ...deployment,
    meta: { ...deployment.meta, sourceRevision: revision },
  });
  await expect(run()).rejects.toThrow('Deployed bytes differ');
  expect(save.mock.lastCall?.[1].failures[0]?.mismatch?.previousPage).toBe(
    'invalid-identity',
  );
});

it('cannot attribute a mismatch to another deployment of the same manifest', async () => {
  const { run, lookup, deployment, release, request } = propagationFixture('/');
  lookup.mockResolvedValue({
    ...deployment,
    meta: { ...deployment.meta, releaseManifestSha256: release.manifestSha256 },
  });
  await expect(run()).rejects.toThrow('Deployed bytes differ');
  expect(request.mock.calls.every(([url]) => url.hostname !== previousHost)).toBe(true);
});

it('rejects alias drift before any recovery reads on the next pass', async () => {
  vi.useFakeTimers();
  const { run, confirmAlias, request, save } = propagationFixture();
  confirmAlias
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('Alias changed.'));
  const failure = expect(run()).rejects.toThrow('Alias changed');
  await vi.advanceTimersByTimeAsync(2_000);
  await failure;
  expect(request).toHaveBeenCalledTimes(2);
  expect(save.mock.lastCall?.[1].failures.at(-1)).toMatchObject({
    attempt: 2,
    phase: 'alias',
  });
});

it('bounds previous deployment evidence by the production deadline and ignores late results', async () => {
  vi.useFakeTimers();
  const { run, lookup, deployment, request, save } = propagationFixture();
  const pending = Promise.withResolvers<typeof deployment>();
  lookup.mockReturnValueOnce(pending.promise);
  const failure = expect(run()).rejects.toThrow('45 seconds');
  await vi.advanceTimersByTimeAsync(45_000);
  await failure;
  expect(lookup.mock.calls[0]?.[0].aborted).toBe(true);
  pending.resolve(deployment);
  await vi.advanceTimersByTimeAsync(0);
  expect(request).toHaveBeenCalledOnce();
  expect(save).toHaveBeenCalledOnce();
  expect(save.mock.lastCall?.[1]).toMatchObject({
    attempts: 1,
    deadlineExceeded: true,
  });
});

it('recovers from an asset 404 with a fresh, complete apex pass', async () => {
  const now = new Date('2026-12-11T03:16:11Z');
  vi.useFakeTimers({ now });
  const { avatar, confirmAlias, save, respond, verification } = verificationFixture();
  const request = vi.fn((url: URL) =>
    Promise.resolve(
      url.pathname === avatar && confirmAlias.mock.calls.length === 1
        ? new Response('sensitive response body', {
            status: 404,
            headers: {
              'x-vercel-id': 'sin1::edge-12345',
              'x-vercel-cache': 'MISS',
              'set-cookie': 'fixture-secret',
            },
          })
        : respond(url),
    ),
  );
  const done = verification(request);
  await vi.advanceTimersByTimeAsync(1_999);
  expect(confirmAlias).toHaveBeenCalledTimes(1);
  expect(save.mock.lastCall?.[0]).toBe('promoted');
  await vi.advanceTimersByTimeAsync(1);
  await done;

  expect(confirmAlias).toHaveBeenCalledTimes(3);
  expect(request.mock.calls.map(([url]) => url.pathname)).toEqual([
    ...firstBatch(avatar),
    ...allRequests(avatar),
  ]);
  expect(save.mock.lastCall).toEqual([
    'production-verified',
    {
      attempts: 2,
      deadlineExceeded: false,
      failures: [
        {
          attempt: 1,
          phase: 'assets',
          path: avatar,
          reason: `The deployment did not serve ${avatar}.`,
          elapsedMs: 0,
          retryInMs: 2000,
          status: 404,
          timestamp: now.toISOString(),
          vercelId: 'sin1::edge-12345',
          vercelCache: 'MISS',
        },
      ],
    },
  ]);
});

it('fails a persistent fingerprinted 404 after the 2, 5, and 10 second delays', async () => {
  vi.useFakeTimers({ now: 0 });
  const { avatar, save, respond, verification } = verificationFixture();
  const probeTimes: number[] = [];
  const request = (url: URL) => {
    if (url.pathname !== avatar) return Promise.resolve(respond(url));
    probeTimes.push(Date.now());
    return Promise.resolve(
      new Response(null, {
        status: 404,
        headers: {
          'x-vercel-id': 'sin1::edge-1234 bearer credential',
          'x-vercel-cache': 'MISS: credential',
        },
      }),
    );
  };
  const failure = expect(verification(request)).rejects.toThrow('did not serve');
  await vi.advanceTimersByTimeAsync(17_000);
  await failure;

  expect(probeTimes).toEqual([0, 2_000, 7_000, 17_000]);
  const [state, receipt] = save.mock.lastCall ?? [];
  expect(state).toBe('production-verification-failed');
  expect(receipt?.attempts).toBe(4);
  expect(receipt?.deadlineExceeded).toBe(false);
  expect(
    receipt?.failures.map(({ attempt, vercelId, vercelCache }) => [
      attempt,
      vercelId,
      vercelCache,
    ]),
  ).toEqual([
    [1, null, null],
    [2, null, null],
    [3, null, null],
    [4, null, null],
  ]);
  expect(JSON.stringify(save.mock.calls)).not.toContain('credential');
});

it('aborts an in-flight alias check at the overall deadline', async () => {
  vi.useFakeTimers();
  const { avatar, confirmAlias, save, respond, verification } = verificationFixture();
  confirmAlias.mockImplementationOnce(
    () => new Promise((resolve) => setTimeout(resolve, 19_000)),
  );
  confirmAlias.mockImplementationOnce(
    (signal) =>
      new Promise((_, reject) => {
        signal.addEventListener(
          'abort',
          () => {
            reject(new Error('sensitive abort detail'));
          },
          { once: true },
        );
      }),
  );
  const request = vi.fn((url: URL) =>
    Promise.resolve(
      url.pathname === avatar ? new Response(null, { status: 404 }) : respond(url),
    ),
  );
  const failure = expect(verification(request)).rejects.toThrow('45 seconds');
  await vi.advanceTimersByTimeAsync(44_999);
  expect(save.mock.lastCall?.[0]).toBe('promoted');
  await vi.advanceTimersByTimeAsync(1);
  await failure;

  expect(confirmAlias).toHaveBeenCalledTimes(2);
  expect(request.mock.calls.map(([url]) => url.pathname)).toEqual(firstBatch(avatar));
  expect(save.mock.lastCall?.[0]).toBe('production-verification-failed');
  expect(save.mock.lastCall?.[1]).toMatchObject({
    attempts: 2,
    deadlineExceeded: true,
    failures: [
      { attempt: 1, path: avatar },
      { attempt: 2, phase: 'alias' },
    ],
  });
  expect(JSON.stringify(save.mock.calls)).not.toContain('sensitive abort detail');
});

it('stops before repeating any asset requests after alias drift', async () => {
  vi.useFakeTimers();
  const { avatar, confirmAlias, save, respond, verification } = verificationFixture();
  confirmAlias
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('Alias changed.'));
  const request = vi.fn((url: URL) =>
    Promise.resolve(
      url.pathname === avatar ? new Response(null, { status: 404 }) : respond(url),
    ),
  );
  const failure = expect(verification(request)).rejects.toThrow('Alias changed.');
  await vi.advanceTimersByTimeAsync(2_000);
  await failure;
  expect(request.mock.calls.map(([url]) => url.pathname)).toEqual(firstBatch(avatar));
  expect(save.mock.lastCall?.[0]).toBe('production-verification-failed');
  expect(save.mock.lastCall?.[1].failures.at(-1)).toMatchObject({
    attempt: 2,
    phase: 'alias',
  });
});

it.each([
  ['digest mismatch', 'Deployed bytes differ'],
  ['indexing mismatch', 'unexpected indexing policy'],
  ['unversioned 404', 'did not serve /robots.txt'],
])('fails immediately on %s', async (failure, message) => {
  const { avatar, confirmAlias, save, respond, verification } = verificationFixture();
  await expect(
    verification((url) => {
      if (failure === 'digest mismatch' && url.pathname === avatar)
        return Promise.resolve(
          new Response('other!', { headers: { 'x-robots-tag': 'noindex' } }),
        );
      if (failure === 'indexing mismatch' && url.pathname === '/')
        return Promise.resolve(new Response());
      if (failure === 'unversioned 404' && url.pathname === '/robots.txt')
        return Promise.resolve(new Response(null, { status: 404 }));
      return Promise.resolve(respond(url));
    }),
  ).rejects.toThrow(message);
  expect(confirmAlias).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.lastCall?.[0]).toBe('production-verification-failed');
  expect(save.mock.lastCall?.[1].attempts).toBe(1);
});

it('recovers a staging stylesheet 404 on the same immutable URL and verifies every file', async () => {
  vi.useFakeTimers({ now: 0 });
  const { avatar, confirmAlias, confirmIdentity, save, respond, verification } =
    verificationFixture('staging');
  const request = vi.fn((url: URL, init: RequestInit) => {
    expect(url.origin).toBe(new URL(stagingUrl).origin);
    expect(init.redirect).toBe('error');
    expect(new Headers(init.headers).get('x-vercel-protection-bypass')).toBe(
      'fixture-bypass',
    );
    if (url.pathname === stylesheet && confirmIdentity.mock.calls.length === 1)
      return Promise.resolve(
        new Response('sensitive response body', {
          status: 404,
          headers: { 'x-vercel-id': 'iad1::edge-12345', 'x-vercel-cache': 'MISS' },
        }),
      );
    return Promise.resolve(respond(url));
  });
  const done = verification(request);
  await vi.advanceTimersByTimeAsync(1_999);
  expect(save.mock.lastCall?.[0]).toBe('staged');
  expect(confirmIdentity).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  await done;
  expect(confirmIdentity).toHaveBeenCalledTimes(2);
  expect(confirmAlias).toHaveBeenCalledTimes(3);
  expect(request.mock.calls.map(([url]) => url.pathname)).toEqual([
    stylesheet,
    stylesheet,
    ...allRequests(avatar),
  ]);
  expect(save.mock.lastCall).toEqual([
    'staging-verified',
    {
      attempts: 2,
      deadlineExceeded: false,
      failures: [
        {
          attempt: 1,
          phase: 'assets',
          path: stylesheet,
          reason: `The deployment did not serve ${stylesheet}.`,
          elapsedMs: 0,
          retryInMs: 2000,
          status: 404,
          timestamp: new Date(0).toISOString(),
          vercelId: 'iad1::edge-12345',
          vercelCache: 'MISS',
        },
      ],
    },
  ]);
  expect(JSON.stringify(save.mock.calls)).not.toContain('sensitive response body');
});

it('exhausts staging retries within the same phase and preserves the failure receipt', async () => {
  vi.useFakeTimers({ now: 0 });
  const { confirmAlias, confirmIdentity, save, verification } =
    verificationFixture('staging');
  const times: number[] = [];
  const request = vi.fn((url: URL) => {
    expect(url.pathname).toBe(stylesheet);
    times.push(Date.now());
    return Promise.resolve(new Response(null, { status: 404 }));
  });
  const failure = expect(verification(request)).rejects.toThrow('did not serve');
  await vi.advanceTimersByTimeAsync(17_000);
  await failure;
  expect(times).toEqual([0, 2_000, 7_000, 17_000]);
  expect(confirmIdentity).toHaveBeenCalledTimes(4);
  expect(confirmAlias).toHaveBeenCalledTimes(4);
  expect(save.mock.calls.map(([state]) => state)).toEqual([
    'staged',
    'staged',
    'staged',
    'staging-verification-failed',
  ]);
  expect(save.mock.lastCall?.[1]).toMatchObject({
    attempts: 4,
    deadlineExceeded: false,
    failures: Array.from({ length: 4 }, (_, index) => ({
      attempt: index + 1,
      phase: 'assets',
      path: stylesheet,
      status: 404,
    })),
  });
});

it('stops staging at its overall deadline even during an unresponsive request', async () => {
  vi.useFakeTimers();
  const { save, verification } = verificationFixture('staging');
  const request = vi
    .fn<NonNullable<VerificationOptions['request']>>()
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockImplementationOnce(() => new Promise(() => undefined));
  const failure = expect(verification(request)).rejects.toThrow(
    'Staging verification could not complete within 45 seconds',
  );
  await vi.advanceTimersByTimeAsync(45_000);
  await failure;
  expect(request.mock.calls[1]?.[1].signal?.aborted).toBe(true);
  expect(save.mock.lastCall?.[0]).toBe('staging-verification-failed');
  expect(save.mock.lastCall?.[1]).toMatchObject({
    attempts: 2,
    deadlineExceeded: true,
    failures: [
      { attempt: 1, status: 404 },
      { attempt: 2, phase: 'assets' },
    ],
  });
});

it.each(['alias', 'identity'] as const)(
  'rejects staging %s drift before re-probing',
  async (phase) => {
    vi.useFakeTimers();
    const { confirmAlias, confirmIdentity, save, verification } =
      verificationFixture('staging');
    const guard = phase === 'alias' ? confirmAlias : confirmIdentity;
    guard
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error(`${phase} changed`));
    const request = vi.fn(() => Promise.resolve(new Response(null, { status: 404 })));
    const failure = expect(verification(request)).rejects.toThrow(`${phase} changed`);
    await vi.advanceTimersByTimeAsync(2_000);
    await failure;
    expect(request).toHaveBeenCalledTimes(1);
    expect(save.mock.lastCall?.[0]).toBe('staging-verification-failed');
    expect(save.mock.lastCall?.[1].failures.at(-1)).toMatchObject({
      attempt: 2,
      phase,
    });
  },
);

it.each([
  [
    'digest mismatch',
    new Response('a{color:cyan}', { headers: { 'X-Robots-Tag': 'noindex' } }),
    'Deployed bytes differ',
  ],
  [
    'cache policy',
    new Response('a{color:navy}', { headers: { 'X-Robots-Tag': 'noindex' } }),
    'assets must be immutable',
  ],
  ['indexing policy', new Response('a{color:navy}'), 'unexpected indexing policy'],
  ['authorization', new Response(null, { status: 401 }), 'did not serve'],
  ['server error', new Response(null, { status: 503 }), 'did not serve'],
])('fails staging immediately on %s', async (_, response, message) => {
  const { confirmAlias, save, verification } = verificationFixture('staging');
  const request = vi.fn(() => Promise.resolve(response));
  await expect(verification(request)).rejects.toThrow(message);
  expect(request).toHaveBeenCalledTimes(1);
  expect(confirmAlias).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.lastCall?.[0]).toBe('staging-verification-failed');
  expect(save.mock.lastCall?.[1].attempts).toBe(1);
});

const viewCv = `<a href="/${cvPath}" target="_blank" rel="noopener noreferrer">View</a>`;
const downloadCv = `<a href="/${cvPath}" download="${cvFile}">Download</a>`;

function fixture(sizes: Record<string, number> = {}) {
  const workspace = mkdtempSync(join(tmpdir(), 'portfolio-vercel-'));
  workspaces.push(workspace);
  const dist = join(workspace, 'dist');
  mkdirSync(join(dist, 'profile'), { recursive: true });
  const repo = 'https://github.com/Yoruxyv/yoruxyv-portfolio-web';
  const pages = pageGroups.flatMap((group) => {
    const routes = localizedUrls(new URL(productionUrl), group);
    const alternates = [...routes, { locale: 'x-default', url: routes[0]?.url ?? '' }];
    return routes.map((route) => ({ ...route, alternates }));
  });
  const pdf = Buffer.from('%PDF-1.7\nFixture only');
  mkdirSync(join(dist, 'documents'));
  writeFileSync(join(dist, cvPath), pdf);
  const pageSha256 = Object.fromEntries(
    pages.map(({ file, locale, path, url, image, alternates: languages }) => {
      const alternates = languages
        .map(
          ({ locale, url }) =>
            `<link rel="alternate" hreflang="${locale}" href="${url}">`,
        )
        .join('');
      const cv = localizedPages.some((page) => page.file === file)
        ? viewCv + downloadCv
        : '';
      const source =
        `<html lang="${locale}"><link rel="canonical" href="${url}">${alternates}<meta property="og:image" content="${productionUrl}${image}?v=2">` +
        `<a href="${repo}/tree/${revision}">Source code</a><a href="${repo}/blob/${revision}/docs/licensing.md">License &amp; attribution</a>` +
        cv;
      const html = Buffer.from(source.padEnd(sizes['/' + path] ?? source.length));
      if (path) mkdirSync(join(dist, path), { recursive: true });
      writeFileSync(join(dist, file), html);
      writeFileSync(join(dist, image), image);
      return [file, sha256(html)];
    }),
  );
  const missingSha256 = Object.fromEntries(
    missingPages.map(({ file, path, locale }) => {
      const html = Buffer.from(
        `<html lang="${locale}"><meta name="robots" content="noindex"><a href="${repo}/tree/${revision}">Source</a><a href="${repo}/blob/${revision}/docs/licensing.md">License</a>`.padEnd(
          sizes['/' + path] ?? 0,
        ),
      );
      mkdirSync(join(dist, path), { recursive: true });
      writeFileSync(join(dist, file), html);
      return [file, sha256(html)];
    }),
  );
  const avatar = Buffer.from('avatar');
  const avatarSha256 = sha256(avatar);
  writeFileSync(join(dist, 'robots.txt'), 'robots.txt');
  writeFileSync(
    join(dist, 'sitemap.xml'),
    pages
      .map(
        ({ url, alternates }) =>
          `<url><loc>${url}</loc>${alternates.map(({ locale, url }) => `<xhtml:link rel="alternate" hreflang="${locale}" href="${url}"/>`).join('')}</url>`,
      )
      .join(''),
  );
  writeFileSync(join(dist, 'profile', avatarSha256 + '.webp'), avatar);
  const observedAt = new Date().toISOString();
  return {
    dist,
    directory: join(workspace, 'release'),
    second: join(workspace, 'repeat'),
    evidence: {
      contributionsObservedAt: observedAt,
      profileObservedAt: observedAt,
      activityObservedAt: observedAt,
      avatarSha256,
      cvSha256: sha256(pdf),
      pageSha256,
      missingSha256,
    },
  };
}

it('rejects a missing or changed 404 document even when normal pages are intact', () => {
  const { dist, directory, evidence } = fixture();
  writeFileSync(join(dist, 'zh/lost/index.html'), 'different');
  expect(() => packageRelease(dist, directory, revision, evidence)).toThrow(
    'Unverified 404 document',
  );
});

it.each(['soft 404', 'wrong language', 'cache', 'type', 'robots', 'missing cache'])(
  'fails a %s response on a nested miss before promotion',
  async (fault) => {
    const { release, respond } = verificationFixture('staging');
    const request = async (url: URL) => {
      const response = respond(url);
      if (url.pathname !== '/id/missing/verification/') return response;
      if (fault === 'wrong language') return respond(new URL('/zh/lost/', url));
      if (fault === 'cache') response.headers.set('cache-control', 'immutable');
      if (fault === 'type') response.headers.set('content-type', 'text/plain');
      if (fault === 'robots') response.headers.delete('x-robots-tag');
      if (fault === 'missing cache') response.headers.delete('cache-control');
      return new Response(await response.arrayBuffer(), {
        headers: response.headers,
        status: fault === 'soft 404' ? 200 : 404,
      });
    };
    await expect(
      smokeDeployment(stagingUrl, release, undefined, request),
    ).rejects.toThrow(
      {
        'soft 404': /Expected HTTP 404/,
        'wrong language': /differs|differ/,
        cache: /cached/,
        type: /must be HTML/,
        robots: /indexing policy/,
        'missing cache': /cached/,
      }[fault],
    );
  },
);

it('routes all localized HTML through revalidation and leaves fingerprints immutable', () => {
  const { dist, directory, evidence } = fixture();
  packageRelease(dist, directory, revision, evidence);
  const { routes } = z
    .object({
      routes: z.array(
        z.object({
          src: z.string().optional(),
          dest: z.string().optional(),
          handle: z.string().optional(),
          status: z.number().optional(),
          headers: z.record(z.string(), z.string()).optional(),
        }),
      ),
    })
    .parse(
      JSON.parse(readFileSync(join(directory, vercelOutput, 'config.json'), 'utf8')),
    );
  const boundary = routes.findIndex((rule) => rule.handle === 'filesystem');
  expect(boundary).toBeGreaterThan(0);
  const matching = (path: string) =>
    routes
      .slice(0, boundary)
      .filter((rule) => rule.src && new RegExp(rule.src).test('/' + path));
  const afterMiss = (path: string) =>
    routes
      .slice(boundary + 1)
      .find((rule) => rule.src && new RegExp(rule.src).test('/' + path));
  for (const { path, file, prefix } of missingPages) {
    const response = {
      dest: '/' + file,
      status: 404,
      headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
    };
    for (const alias of [path, path.slice(0, -1), file]) {
      expect(matching(alias).filter((rule) => rule.dest)).toEqual([
        expect.objectContaining(response),
      ]);
    }
    for (const miss of ['deep/missing', 'unavailable.jpg', 'not-a-route/']) {
      expect(matching(prefix + miss).some((rule) => rule.dest)).toBe(false);
      expect(afterMiss(prefix + miss)).toMatchObject(response);
    }
  }
  expect(afterMiss('identity/example')?.dest).toBe('/lost/index.html');
  for (const asset of [
    cvPath,
    stylesheet.slice(1),
    'favicon.svg',
    'media/starry-night-768.avif',
  ]) {
    expect(matching(asset).some((rule) => rule.dest || rule.status)).toBe(false);
  }
  const cache = (path: string) =>
    matching(path).flatMap(({ headers }) => headers?.['Cache-Control'] ?? []);
  for (const { file, path } of sitePages) {
    expect(matching(path).flatMap(({ dest }) => dest ?? [])).toEqual(['/' + file]);
    for (const key of [file, path])
      expect(cache(key)).toEqual(['public, max-age=0, must-revalidate']);
    expect(cache(file.replace('.html', 'Xhtml'))).toEqual([]);
  }
  for (const path of [
    '',
    'id/engineering/',
    cvPath,
    '_astro/test.js',
    'missing/path',
  ]) {
    expect(matching(path).map((rule) => rule.headers)).toContainEqual(securityHeaders);
  }
  expect(cache(cvPath)).toEqual(['public, max-age=0, must-revalidate']);
  expect(cache(stylesheet.slice(1))).toEqual(['public, max-age=31536000, immutable']);
});

it.each([
  [
    'hreflang="en" href="https://yoruxyv.dev/engineering/"',
    'hreflang="en" href="https://yoruxyv.dev/"',
    'reciprocal hreflang',
  ],
  [
    'rel="canonical" href="https://yoruxyv.dev/id/engineering/"',
    'rel="canonical" href="https://yoruxyv.dev/id/"',
    'production canonical',
  ],
  ['docs/licensing.md', 'docs/stale.md', 'source and licensing'],
  ['/tree/' + revision, '/tree/main', 'source and licensing'],
])(
  'rejects the wrong engineering metadata even when the digest matches %s',
  (before, after, message) => {
    const { dist, directory, evidence } = fixture();
    const file = 'id/engineering/index.html';
    const html = Buffer.from(
      readFileSync(join(dist, file), 'utf8').replace(before, after),
    );
    writeFileSync(join(dist, file), html);
    evidence.pageSha256[file] = sha256(html);
    expect(() => packageRelease(dist, directory, revision, evidence)).toThrow(message);
  },
);

it('rejects engineering alternates pointing to the homepage in the sitemap', () => {
  const { dist, directory, evidence } = fixture();
  const path = join(dist, 'sitemap.xml');
  writeFileSync(
    path,
    readFileSync(path, 'utf8').replace(
      'href="https://yoruxyv.dev/engineering/"',
      'href="https://yoruxyv.dev/"',
    ),
  );
  expect(() => packageRelease(dist, directory, revision, evidence)).toThrow(
    'language alternates',
  );
});

it('rejects missing build evidence even when the PDF is also absent', () => {
  const { dist, directory, second, evidence } = fixture();
  const missing = { ...evidence, cvSha256: undefined };
  expect(() => packageRelease(dist, directory, revision, missing)).toThrow(
    'CV verified by the live build',
  );
  rmSync(join(dist, cvPath));
  expect(() => packageRelease(dist, second, revision, missing)).toThrow(
    'CV verified by the live build',
  );
});

it('rejects substituted or missing CV bytes after live verification', () => {
  const { dist, directory, second, evidence } = fixture();
  writeFileSync(join(dist, cvPath), '%PDF-1.7\nChanged');
  expect(() => packageRelease(dist, directory, revision, evidence)).toThrow(
    'CV verified by the live build',
  );
  rmSync(join(dist, cvPath));
  expect(() => packageRelease(dist, second, revision, evidence)).toThrow(
    'CV verified by the live build',
  );
});

it('rejects an editable source in the release', () => {
  const { dist, directory, evidence } = fixture();
  writeFileSync(join(dist, 'draft.DOCX'), 'synthetic fixture');
  expect(() => packageRelease(dist, directory, revision, evidence)).toThrow(
    'CV verified by the live build',
  );
});

it('rejects extra PDF files and invalid headers even with matching evidence', () => {
  const { dist, directory, second, evidence } = fixture();
  writeFileSync(join(dist, 'unreviewed.PDF'), '%PDF-1.7\nDraft');
  expect(() => packageRelease(dist, directory, revision, evidence)).toThrow(
    'CV verified by the live build',
  );
  rmSync(join(dist, 'unreviewed.PDF'));
  const invalid = Buffer.from('Unexpected file');
  writeFileSync(join(dist, cvPath), invalid);
  expect(() =>
    packageRelease(dist, second, revision, { ...evidence, cvSha256: sha256(invalid) }),
  ).toThrow('Invalid CV PDF header');
});

it('rechecks the exact PDF in the packaged release before publishing', () => {
  const { dist, directory, evidence } = fixture();
  packageRelease(dist, directory, revision, evidence);
  writeFileSync(join(directory, vercelOutput, 'static', cvPath), '%PDF-1.7\nStale');
  expect(() => verifyRelease(directory, revision)).toThrow(
    'CV verified by the live build',
  );
});

it.each(localizedPages)(
  'requires safe native view and download links to the same PDF in $file',
  ({ file }) => {
    const { dist, directory, evidence } = fixture();
    const page = join(dist, file);
    const html = readFileSync(page, 'utf8');
    for (const [i, replacement] of [
      viewCv,
      downloadCv,
      viewCv + viewCv,
      viewCv + downloadCv + downloadCv,
      viewCv.replace('noopener', 'opener') + downloadCv,
      viewCv.replace('noreferrer', '') + downloadCv,
      viewCv.replace('_blank', '_self') + downloadCv,
      viewCv.replace(cvPath, 'other.pdf') + downloadCv,
      viewCv + downloadCv.replace(cvPath, 'other.pdf'),
      viewCv + downloadCv.replace('download=', 'data-download='),
      viewCv + downloadCv.replace(`download="${cvFile}"`, 'download="other.pdf"'),
    ].entries()) {
      const changed = Buffer.from(html.replace(viewCv + downloadCv, replacement));
      writeFileSync(page, changed);
      evidence.pageSha256[file] = sha256(changed);
      expect(() =>
        packageRelease(dist, `${directory}-${i}`, revision, evidence),
      ).toThrow('native CV view and download links');
    }
  },
);

it('rejects a CV inventory mismatch before accessing the deployment', async () => {
  const { release } = verificationFixture();
  const request = vi.fn<NonNullable<VerificationOptions['request']>>();
  await expect(
    smokeDeployment(
      productionUrl,
      { ...release, cvSha256: 'b'.repeat(64) },
      undefined,
      request,
    ),
  ).rejects.toThrow('CV verified by the live build');
  expect(request).not.toHaveBeenCalled();
});

it.each(['production', 'staging'] as const)(
  'verifies CV bytes, headers and revalidation on %s',
  async (phase) => {
    const { release, dist, respond } = verificationFixture(phase);
    expect(release.cvSha256).toBe(sha256(readFileSync(join(dist, cvPath))));
    const origin = phase === 'production' ? productionUrl : stagingUrl;
    const mock = (contentType: string, cache: string, disposition?: string) =>
      smokeDeployment(origin, release, undefined, (url) => {
        const response = respond(url);
        if (url.pathname === '/' + cvPath) {
          response.headers.set('content-type', contentType);
          response.headers.set('cache-control', cache);
          if (disposition) response.headers.set('content-disposition', disposition);
        }
        return Promise.resolve(response);
      });
    await mock('application/pdf', cvCache);
    await mock('application/pdf', cvCache, 'inline');
    await mock('application/pdf', 'MAX-AGE=0, must-revalidate, ext="x,immutable,y"');
    for (const invalid of [
      'must-revalidate',
      'max-age=31536000, must-revalidate',
      'must-revalidate, ext="x,max-age=0,y"',
      cvCache + ', immutable',
      cvCache + ', MAX-AGE=86400',
      cvCache + ', s-maxage=300',
    ]) {
      await expect(mock('application/pdf', invalid), invalid).rejects.toThrow(
        'must revalidate on every reuse',
      );
    }
    await expect(mock('application/pdf', cvCache, 'attachment')).rejects.toThrow(
      'inline viewing',
    );
    await expect(mock('text/plain', cvCache)).rejects.toThrow('application/pdf');
    await expect(mock('application/pdf', 'immutable')).rejects.toThrow(
      'must revalidate',
    );
    writeFileSync(join(dist, cvPath), '%PDF-1.7\nFixture copy');
    await expect(mock('application/pdf', cvCache)).rejects.toThrow(
      'Deployed bytes differ',
    );
    writeFileSync(join(dist, cvPath), 'changed');
    await expect(mock('application/pdf', cvCache)).rejects.toThrow(
      'Deployed size differs',
    );
  },
);

it('rejects unexpected source paths before creating the release directory', () => {
  const { dist, directory, evidence } = fixture();
  writeFileSync(join(dist, '.hidden'), 'unexpected');
  expect(() => packageRelease(dist, directory, revision, evidence)).toThrow(
    'Unexpected release path',
  );
  expect(existsSync(directory)).toBe(false);
});

it('rejects copied asset drift before committing the manifest', () => {
  const { dist, directory, evidence } = fixture();
  writeFileSync(join(dist, 'extra.css'), 'body{}');
  // Evidence is read after the copy. Change a same-size non-HTML asset at that boundary.
  const changed = {
    ...evidence,
    get avatarSha256() {
      writeFileSync(join(directory, vercelOutput, 'static/extra.css'), 'html{}');
      return evidence.avatarSha256;
    },
  };
  expect(() => packageRelease(dist, directory, revision, changed)).toThrow(
    'differs from the source',
  );
  expect(existsSync(join(directory, 'manifest.json'))).toBe(false);
});

it('packages the exact verified files with deterministic digests and detects drift', () => {
  const { dist, directory, second, evidence } = fixture();
  packageRelease(dist, directory, revision, evidence);
  packageRelease(dist, second, revision, evidence);
  expect(verifyRelease(directory, revision)).toEqual(verifyRelease(second, revision));
  expect(() => verifyRelease(directory, 'b'.repeat(40))).toThrow(
    'source and licensing at the verified revision',
  );
  writeFileSync(join(directory, vercelOutput, 'static/robots.txt'), 'unverified bytes');
  expect(() => verifyRelease(directory, revision)).toThrow(
    'manifest or payload changed',
  );
});

it('rejects stale data and a build replaced after verification', () => {
  const { dist, directory, second, evidence } = fixture();
  expect(() =>
    packageRelease(dist, directory, revision, {
      ...evidence,
      profileObservedAt: '2000-01-01T00:00:00Z',
    }),
  ).toThrow('stale');
  writeFileSync(join(dist, 'zh/index.html'), 'changed');
  expect(() => packageRelease(dist, second, revision, evidence)).toThrow(
    'verified build',
  );
});

it('requires an explicit, matching sitemap policy and keeps non-apex deployments non-indexable', () => {
  const { dist, directory, second, evidence } = fixture();
  expect(() => packageRelease(dist, directory, revision, evidence, true)).toThrow(
    'indexing policy',
  );
  writeFileSync(
    join(dist, 'robots.txt'),
    `User-agent: *\nDisallow:\nSitemap: ${productionUrl}sitemap.xml\n`,
  );
  packageRelease(dist, second, revision, evidence, true);
  expect(verifyRelease(second, revision).allowIndexing).toBe(true);
  expect(readFileSync(join(second, vercelOutput, 'config.json'), 'utf8')).toContain(
    '"missing":[{"type":"host"',
  );
});

it('confines the protection bypass to immutable deployment requests and detects failed staging', async () => {
  const { dist, directory, evidence } = fixture();
  packageRelease(dist, directory, revision, evidence);
  const release = verifyRelease(directory, revision);
  const request = vi.fn((url: URL, init: RequestInit) => {
    expect(init.redirect).toBe('error');
    expect(new Headers(init.headers).get('x-vercel-protection-bypass')).toBe(
      url.origin === new URL(productionUrl).origin ? null : 'fixture-bypass',
    );
    const missing = missingDocument(url);
    const path =
      missing?.file ??
      sitePages.find(({ path: route }) => '/' + route === url.pathname)?.file ??
      url.pathname.slice(1);
    return Promise.resolve(
      new Response(readFileSync(join(dist, path)), {
        status: missing ? 404 : 200,
        headers: {
          'Content-Type':
            path === cvPath
              ? 'application/pdf'
              : path.endsWith('.jpg')
                ? 'image/jpeg'
                : path.endsWith('.html')
                  ? 'text/html'
                  : 'text/plain',
          'Cache-Control': path.startsWith('profile/')
            ? 'immutable'
            : path === cvPath
              ? cvCache
              : 'must-revalidate',
          ...(missing && missingHeaders),
          'X-Robots-Tag': 'noindex',
          ...securityHeaders,
        },
      }),
    );
  });
  await smokeDeployment(
    'https://portfolio-immutable.vercel.app/',
    release,
    'fixture-bypass',
    request,
  );
  await smokeDeployment(productionUrl, release, 'fixture-bypass', request);
  await expect(
    smokeDeployment(
      productionUrl,
      { ...release, allowIndexing: true },
      undefined,
      request,
    ),
  ).rejects.toThrow('unexpected indexing policy');
  await expect(
    smokeDeployment('https://portfolio-immutable.vercel.app/', release, undefined, () =>
      Promise.resolve(new Response('', { status: 401 })),
    ),
  ).rejects.toThrow('did not serve');
  expect(() =>
    immutableDeploymentUrl('https://evil.vercel.app.example/?secret=1'),
  ).toThrow('Invalid immutable deployment URL');
});

it('keeps the main and PR entry points on one verification pipeline and gates promotion', () => {
  const workflow = z
    .object({
      on: z.object({
        push: z.object({ branches: z.array(z.string()) }),
        pull_request: z.object({}),
      }),
      jobs: z.object({
        vercel: z.object({
          needs: z.string(),
          environment: z.strictObject({ name: z.string(), deployment: z.boolean() }),
          permissions: z.strictObject({
            contents: z.literal('read'),
            actions: z.literal('read'),
          }),
          steps: z.array(
            z.object({
              run: z.string().optional(),
              with: z.record(z.string(), z.unknown()).optional(),
            }),
          ),
          if: z.string(),
        }),
      }),
    })
    .parse(parse(readFileSync('../.github/workflows/quality.yml', 'utf8')));
  expect(workflow.on.push.branches).toEqual(['main']);
  expect(workflow.jobs.vercel.needs).toBe('verification');
  expect(workflow.jobs.vercel.environment).toEqual({
    name: 'vercel-production',
    deployment: false,
  });
  const steps = workflow.jobs.vercel.steps;
  const index = steps.findIndex(
    (step) => step.run === 'node scripts/ci/deployment-receipt.ts',
  );
  expect(index).toBeGreaterThan(0);
  expect(steps[index + 1]?.with).toMatchObject({
    'artifact-ids': '${{ steps.input.outputs.archive }}',
    'digest-mismatch': 'error',
    path: 'portfolio/.quality/production-release/',
  });
  expect(workflow.jobs.vercel.if).toContain("vars.VERCEL_PUBLISH_ENABLED == 'true'");
  expect(workflow.jobs.vercel.if).toContain("needs.verification.result == 'success'");
});

it('hands off PR rendered coverage even when a subsequent quality result is red', () => {
  const workflow = z
    .object({
      jobs: z.object({
        site: z.object({
          steps: z.array(
            z.object({
              name: z.string().optional(),
              if: z.string().optional(),
            }),
          ),
        }),
      }),
    })
    .parse(parse(readFileSync('../.github/workflows/verify.yml', 'utf8')));
  const step = workflow.jobs.site.steps.find(
    ({ name }) => name === 'Preserve rendered URL inventory',
  );
  expect(step?.if).toBe("${{ !cancelled() && steps.external.outcome == 'success' }}");
});

it('records the deployment behind the serving alias for rollback', () => {
  const alias = { deploymentId: 'dpl_previous', projectId: 'prj_portfolio' };
  expect(servingDeployment(alias, 'prj_portfolio')).toBe(alias.deploymentId);
  expect(() => servingDeployment(alias, 'prj_other')).toThrow(
    'no verifiable deployment',
  );
  expect(() =>
    servingDeployment({ ...alias, redirect: 'www.yoruxyv.dev' }, 'prj_portfolio'),
  ).toThrow('no verifiable deployment');
});

it.each([
  [stylesheet, /text\/css/],
  ['/_astro/feature.js', /JavaScript MIME/],
] as const)(
  'checks nosniff compatibility of %s before promotion',
  async (asset, error) => {
    const { respond, release } = verificationFixture('staging', undefined, asset);
    await smokeDeployment(stagingUrl, release, undefined, (url) =>
      Promise.resolve(respond(url)),
    );
    await expect(
      smokeDeployment(stagingUrl, release, undefined, (url) => {
        const response = respond(url);
        if (url.pathname === asset) response.headers.set('content-type', 'text/plain');
        return Promise.resolve(response);
      }),
    ).rejects.toThrow(error);
  },
);

it.each(Object.keys(securityHeaders))(
  'rejects missing %s on matching content',
  async (header) => {
    const { respond, verification, save } = verificationFixture();
    await expect(
      verification((url) => {
        const response = respond(url);
        if (url.pathname === '/') response.headers.delete(header);
        return Promise.resolve(response);
      }),
    ).rejects.toThrow('Unexpected ' + header);
    expect(save.mock.lastCall?.[1].attempts).toBe(1);
  },
);
it.each(['app.js.map', 'cert.pem', 'local.env', 'credentials.json', 'debug.log'])(
  'keeps %s out of the release',
  (file) => {
    const { dist, directory, evidence } = fixture();
    writeFileSync(join(dist, file), 'fixture');
    expect(() => packageRelease(dist, directory, revision, evidence)).toThrow(
      'Private or development file',
    );
    expect(existsSync(directory)).toBe(false);
  },
);
