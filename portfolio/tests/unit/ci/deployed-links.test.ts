// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { execFileSync } from 'node:child_process';
import { expect, it, vi } from 'vitest';
import {
  artifact,
  deploymentEvidence,
  publicationInput,
  readEvidence,
} from '../../../scripts/ci/deployment-receipt';
import { deployedInventory } from '../../../scripts/links/production';
import { productionUrl, sha256 } from '../../../scripts/release/vercel-release';
import {
  scheduledTargets,
  servingHome,
  scanIdentity,
  reconcilePromotion,
  classifyLink,
} from '../../../scripts/links/external-links';
import { cvPath, engineeringPages } from '@/seo/site';

const revision = 'a'.repeat(40);
const html =
  '<a href="https://github.com/Yoruxyv/yoruxyv-portfolio-web/tree/' +
  revision +
  '">Source</a>';
const home = { revision, digest: sha256(Buffer.from(html)) };
const now = Date.parse('2026-12-29T12:58:00Z');
const observations = Array.from({ length: 3 }, () =>
  new Date(now - 3600000).toISOString(),
);
const localFiles = ['index.html', 'social-card.jpg'];
const manifest = JSON.stringify({
  revision,
  observations,
  pageSha256: { 'index.html': home.digest },
  files: [...localFiles, cvPath].map((file) => ({
    path: 'static/' + file,
    sha256: home.digest,
  })),
});
const third = 'https://example.org/external';
const card = productionUrl + 'social-card.jpg?v=2';
const inventory = {
  revision,
  observations,
  production: true,
  manifest,
  localFiles,
  urls: [productionUrl, card, third],
};
const receipt = {
  revision,
  observations,
  state: 'production-verified',
  manifestSha256: sha256(Buffer.from(manifest)),
};

it('pins the inventory and deployment proof to their IDs and verifies the compressed bytes', async () => {
  const files = [
    {
      name: 'external-links-rendered',
      id: 78,
      member: 'rendered-links.json',
      data: inventory,
    },
    {
      name: 'vercel-deployment',
      id: 79,
      member: 'vercel-deployment.json',
      data: receipt,
    },
  ];
  const archives = new Map<string, Buffer<ArrayBuffer>>();
  const artifacts = files.map(({ name, id, member, data }) => {
    const bytes = execFileSync(
      process.platform === 'win32' ? 'python' : 'python3',
      [
        '-I',
        '-B',
        '-c',
        `import io, sys, zipfile
buf = io.BytesIO()
with zipfile.ZipFile(buf, "w") as z:
    z.writestr(sys.argv[1], sys.stdin.buffer.read())
sys.stdout.buffer.write(buf.getvalue())`,
        member,
      ],
      { input: JSON.stringify(data) },
    );
    archives.set(`repos/owner/repo/actions/artifacts/${id}/zip`, bytes);
    return {
      name,
      id,
      expired: false,
      size_in_bytes: bytes.length,
      digest: 'sha256:' + sha256(bytes),
    };
  });
  const download = (path: string) => {
    const bytes = archives.get(path);
    if (!bytes) throw Error('Unexpected artifact');
    return bytes;
  };
  const run = { id: 1, head_sha: revision, run_attempt: 1 };
  const selected = await deploymentEvidence(run, () => ({ artifacts, total_count: 2 }));
  const links = artifact(selected.files, 'external-links-rendered');
  const read = (file: typeof links) => readEvidence(file, 'owner/repo', download);
  expect(deployedInventory(home, read(links), read(selected.receipt), now).digest).toBe(
    home.digest,
  );
  expect(() => read({ ...links, digest: selected.receipt.digest })).toThrow(
    'digest mismatch',
  );
  expect(() => read({ ...links, name: 'vercel-deployment' })).toThrow();
  await expect(
    deploymentEvidence(run, () => ({ artifacts, total_count: 3 })),
  ).rejects.toThrow();
});

it('pins one build and refuses to replay uncertain or completed promotions on partial reruns', () => {
  const run = { id: 15, head_sha: revision, run_attempt: 2 };
  const build = {
    name: 'portfolio-production-release',
    id: 47,
    size_in_bytes: 500,
    expired: false,
    digest: 'sha256:' + 'a'.repeat(64),
  };
  const proof = {
    ...build,
    id: 48,
    name: 'vercel-deployment',
    created_at: '2026-12-30T05:59:01Z',
  };
  const job = {
    name: 'Stage and publish verified Vercel release',
    head_sha: revision,
    run_id: 15,
    run_attempt: 1,
    conclusion: 'failure',
    started_at: '2026-12-30T05:58:31Z',
    completed_at: '2026-12-30T05:59:02Z',
    steps: [
      { name: 'Stage, smoke-test, and promote if enabled', conclusion: 'failure' },
    ],
  };
  const select = (
    artifacts: unknown[],
    state: unknown = 'staging-verification-failed',
    previous = job,
  ) =>
    publicationInput(
      run,
      (path) => {
        if (path === 'actions/runs/15/artifacts?per_page=100')
          return { artifacts, total_count: artifacts.length };
        expect(path).toBe('actions/runs/15/jobs?filter=all&per_page=100');
        return { jobs: [previous], total_count: 1 };
      },
      (file) => {
        expect(file.id).toBe(proof.id);
        return { revision, state };
      },
    );
  expect(select([build, proof])).toBe(build.id);
  expect(select([build], undefined, { ...job, conclusion: 'skipped' })).toBe(build.id);
  for (const state of [
    'promotion-requested',
    'promoted',
    'production-verification-failed',
    'production-verified',
    'unknown',
    ['staged'],
  ])
    expect(() => select([build, proof], state)).toThrow('Reconcile');
  for (const items of [
    [build],
    [proof],
    [build, build, proof],
    [build, proof, proof],
    [{ ...build, expired: true }, proof],
    [{ ...build, digest: null }, proof],
    [build, { ...proof, created_at: '2026-12-29T05:59:00Z' }],
  ])
    expect(() => select(items)).toThrow();
  expect(() =>
    select([build, proof], undefined, { ...job, head_sha: 'b'.repeat(40) }),
  ).toThrow();
  for (const previous of [
    { ...job, conclusion: 'cancelled' },
    { ...job, steps: [] },
    { ...job, steps: [...job.steps, ...job.steps] },
    { ...job, run_attempt: 2 },
  ])
    expect(() => select([build], undefined, previous)).toThrow();
  expect(() =>
    deployedInventory(home, inventory, { ...receipt, state: 'superseded' }, now),
  ).toThrow();
});

it('uses the fixed apex and exact served bytes, rejecting error pages and missing source identity', async () => {
  const request = vi.fn(() => Promise.resolve(new Response(html)));
  expect(await servingHome(request)).toEqual(home);
  expect(request).toHaveBeenCalledWith(
    productionUrl,
    expect.objectContaining({ redirect: 'error' }),
  );
  await expect(
    servingHome(() => Promise.resolve(new Response(html, { status: 404 }))),
  ).rejects.toThrow();
  await expect(
    servingHome(() => Promise.resolve(new Response('loading'))),
  ).rejects.toThrow();
});

it('only forwards verified release metadata and never exports a fallback response', async () => {
  const read = vi.fn(() => Promise.resolve(home));
  const env = { LINK_PRODUCTION: 'true', GITHUB_SHA: revision };
  const live = deployedInventory(home, inventory, receipt, now);
  expect(await scanIdentity('pr', env, read)).toBeUndefined();
  expect(await scanIdentity('daily', {}, read)).toBeUndefined();
  expect(
    await scanIdentity(
      'full',
      {
        ...env,
        LINK_REUSED_PRODUCTION: 'true',
        LINK_SERVING_REVISION: live.revision,
        LINK_SERVING_DIGEST: live.digest,
      },
      read,
    ),
  ).toEqual(home);
  expect(read).not.toHaveBeenCalled();
  expect(await scanIdentity('daily', env, read)).toEqual(home);
  expect(
    await scanIdentity('full', { ...env, GITHUB_SHA: 'b'.repeat(40) }, read),
  ).toEqual({ revision: 'different from checkout', digest: home.digest });
  expect(
    await scanIdentity('daily', env, () => Promise.reject(new Error('offline'))),
  ).toBeUndefined();
});

it('keeps the previous deployment and third-party links covered while all new Engineering routes await publication', () => {
  const live = deployedInventory(home, inventory, receipt, now);
  const engineering = engineeringPages.map((p) => productionUrl + p.path);
  const unknown = productionUrl + 'typo/';
  const authored = ['https://example.org/new', unknown, ...engineering];
  const before = scheduledTargets(authored, live.urls, live.urls, false);
  expect(before.urls).toEqual(
    expect.arrayContaining([
      third,
      authored[0],
      unknown,
      productionUrl,
      card,
      productionUrl + 'social-card.jpg',
      productionUrl + cvPath,
    ]),
  );
  for (const url of engineering) {
    expect(before.pending).toContain(url);
    expect(before.urls).not.toContain(url);
  }
  const after = scheduledTargets(authored, live.urls, live.urls, true);
  expect(after.pending).toEqual([]);
  expect(after.urls).toEqual(expect.arrayContaining(engineering));
  expect(scheduledTargets([], [], [...live.urls, ...engineering], false).urls).toEqual(
    expect.arrayContaining(engineering),
  );
  expect(scheduledTargets(authored, engineering, undefined, false).urls).toEqual([
    authored[0],
    productionUrl,
    unknown,
  ]);
});

it('rejects staging, failed or stale deployments, tampering, same-commit rebuilds and incomplete release evidence', () => {
  for (const state of [
    'staging-verified',
    'production-verification-failed',
    'promoted',
  ])
    expect(() =>
      deployedInventory(home, inventory, { ...receipt, state }, now),
    ).toThrow();
  for (const change of [
    { revision: 'b'.repeat(40) },
    { manifest: manifest + ' ' },
    { localFiles: [] },
    { urls: [third] },
    { production: false },
    { observations: [...observations].reverse().slice(1) },
  ])
    expect(() =>
      deployedInventory(home, { ...inventory, ...change }, receipt, now),
    ).toThrow();
  expect(() =>
    deployedInventory({ ...home, digest: '0'.repeat(64) }, inventory, receipt, now),
  ).toThrow();
  expect(() => deployedInventory(home, inventory, receipt, now + 26 * 3600000)).toThrow(
    'stale',
  );
});

it('preserves genuine failures and flags unstable coverage across promotion or rollback', async () => {
  const status = { code: 404, text: 'Not Found' };
  const failures = [third, productionUrl].map((url) => ({
    url,
    status,
    kind: classifyLink(status),
    timedOut: false,
  }));
  const previous = process.exitCode;
  try {
    expect(
      await reconcilePromotion('daily', failures, home.digest, () =>
        Promise.resolve(home),
      ),
    ).toEqual(failures);
    expect(
      await reconcilePromotion('full', failures, 'different', () =>
        Promise.resolve(home),
      ),
    ).toEqual([failures[0]]);
    expect(process.exitCode).toBe(1);
  } finally {
    process.exitCode = previous;
  }
});
