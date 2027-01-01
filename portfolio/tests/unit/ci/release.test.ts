// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { readFile } from 'node:fs/promises';
import { expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { z } from 'zod';
import manifest from '../../../package.json';
import {
  browserArgs,
  dependencyArgs,
  provisioningArgs,
} from '../../../scripts/ci/browser-runtime';

const step = z.object({
  name: z.string().optional(),
  id: z.string().optional(),
  run: z.string().optional(),
  'working-directory': z.string().optional(),
  if: z.string().optional(),
  env: z.record(z.string(), z.string()).optional(),
  with: z
    .object({
      name: z.string().optional(),
      path: z.string().optional(),
      pattern: z.string().optional(),
      'if-no-files-found': z.string().optional(),
    })
    .optional(),
});
const workflow = async (name: string): Promise<unknown> =>
  parse(
    await readFile(
      new URL('../../../../.github/workflows/' + name + '.yml', import.meta.url),
      'utf8',
    ),
  );

it('installs from the root lock and runs portfolio commands inside the application', async () => {
  const app = z.object({
    defaults: z.object({
      run: z.object({ 'working-directory': z.literal('portfolio') }),
    }),
    steps: z.array(step),
  });
  const quality = z
    .object({
      jobs: z.object({ focused: app, 'live-sync': app, visual: app, vercel: app }),
    })
    .parse(await workflow('quality')).jobs;
  const verify = z
    .object({ jobs: z.object({ site: app, browser: app }) })
    .parse(await workflow('verify')).jobs;
  for (const job of [...Object.values(quality), ...Object.values(verify)]) {
    const overrides = job.steps.filter((s) => s['working-directory'] !== undefined);
    const installs = job.steps.filter((s) => s.run === 'npm ci');
    expect(overrides).toEqual(installs);
    expect(installs.map((s) => s['working-directory'])).toEqual(
      job === quality.vercel ? [] : ['.'],
    );
  }
  const site = verify.site.steps;
  for (const id of ['content-scan', 'external'])
    expect(site.find((s) => s.id === id)?.if).toContain(
      "hashFiles('portfolio/dist/index.html')",
    );
  expect(site.find((s) => s.id === 'bundle')?.run).toContain(
    'tar -cf "$RUNNER_TEMP/site.tar" dist .quality/client-*.json',
  );
  expect(
    site.find((s) => s.with?.name === 'portfolio-validation')?.with?.path?.trim(),
  ).toBe(
    'portfolio/.quality/\n!portfolio/.quality/production-release/**\nportfolio/coverage/coverage-summary.json',
  );
  expect(site.find((s) => s.name === 'Prepare GitHub Pages artifact')?.with?.path).toBe(
    'portfolio/dist',
  );
  for (const [job, name] of [
    [verify.site, 'portfolio-production-release'],
    [quality['live-sync'], 'portfolio-pr-release'],
  ] as const) {
    expect(job.steps.find((s) => s.with?.name === name)?.with?.path).toBe(
      'portfolio/.quality/production-release/',
    );
  }
  const receipt = quality.vercel.steps.find(
    (s) => s.with?.name === 'vercel-deployment',
  );
  expect(receipt?.if).toContain(
    "hashFiles('portfolio/.quality/vercel-deployment.json')",
  );
  expect(receipt?.with?.path).toBe('portfolio/.quality/vercel-deployment.json');
});

it('requires authenticated Lighthouse and treats an eligible skipped verification as failure', async () => {
  const jobs = z.object({
    'live-sync': z.object({ if: z.string(), steps: z.array(step) }),
    'quality-gate': z.object({
      env: z.object({ REQUIRE_LIVE: z.string() }),
      steps: z.array(step),
    }),
  });
  const quality = z.object({ jobs }).parse(await workflow('quality')).jobs;
  const liveBuild = quality['live-sync'].steps.find(({ run }) =>
    run?.includes('scripts/build/check-live-build.ts'),
  );
  expect(liveBuild?.env?.['PORTFOLIO_PR_BASE']).toBe(
    '${{ github.event.pull_request.base.sha }}',
  );
  expect(liveBuild?.run).toMatch(/^npm run quality:build\nnpx --no-install tsx /);
  expect(quality['quality-gate'].env.REQUIRE_LIVE.replace(/\s+/g, ' ')).toBe(
    '${{ ' + quality['live-sync'].if.replace(/\s+/g, ' ') + ' }}',
  );
  expect(
    quality['live-sync'].steps.some(({ run }) => run === 'npm run lighthouse:check'),
  ).toBe(true);
  const gate = quality['quality-gate'].steps.map(({ run }) => run).join('\n');
  expect(gate).toContain(
    'case "$REQUIRE_LIVE:$LIVE_SYNC" in\n  true:success|false:skipped) ;;',
  );
  expect(gate).toContain('    exit 1');
});

it('requires verified production and a positive current Pages status before publishing', async () => {
  const deploy = z.object({
    jobs: z.object({
      deploy: z.object({ if: z.string(), needs: z.array(z.string()) }),
    }),
  });
  const pages = deploy.parse(await workflow('pages')).jobs.deploy;
  expect(pages.needs).toEqual(['verify']);
  expect(pages.if).toBe(
    "needs.verify.result == 'success' && needs.verify.outputs.verified == 'success' && needs.verify.outputs.pages_enabled == 'true'",
  );

  const verification = z
    .object({
      jobs: z.object({
        site: z.object({
          outputs: z.object({ pages_enabled: z.string() }),
          steps: z.array(step),
        }),
      }),
    })
    .parse(await workflow('verify'));
  expect(verification.jobs.site.outputs.pages_enabled).toBe(
    '${{ steps.pages.outputs.enabled }}',
  );
  expect(verification.jobs.site.steps.map(({ run }) => run).join('\n')).toContain(
    'tsx scripts/build/check-live-build.ts',
  );
});

it('provisions all three headless browser engines and runs full static quality', async () => {
  const { site, browser, required } = z
    .object({
      jobs: z.object({
        site: z.object({ 'runs-on': z.string(), steps: z.array(step) }),
        browser: z.object({
          'runs-on': z.string(),
          needs: z.string(),
          strategy: z.object({
            'fail-fast': z.boolean(),
            matrix: z.strictObject({
              task: z.array(z.string()),
              part: z.array(z.number()),
              include: z.array(z.strictObject({ task: z.string() })),
            }),
          }),
          steps: z.array(step),
        }),
        required: z.object({
          if: z.string(),
          needs: z.array(z.string()),
          permissions: z.strictObject({
            actions: z.literal('read'),
            contents: z.literal('read'),
          }),
          steps: z.array(step),
        }),
      }),
    })
    .parse(await workflow('verify')).jobs;
  const siteCommands = site.steps.flatMap(({ run }) => run ?? []);
  expect(siteCommands).toContain('npm run quality:build');
  expect(site.steps.find((step) => step.run === 'npm run quality:source')?.if).toBe(
    'inputs.production',
  );
  expect(browser.steps.find((step) => step.run === 'npm run quality:source')?.if).toBe(
    "matrix.task == 'lighthouse' && !inputs.production",
  );
  expect(manifest.scripts['quality:checks']).toBe(
    'npm run quality:source && npm run quality:build && npm run test:e2e && npm run lighthouse:check',
  );
  expect(manifest.scripts['quality:source']).toContain('npm run typecheck && npm test');
  expect(manifest.scripts['quality:build']).toBe(
    'npm run build:release && npm run links:check && npm run assets:check',
  );
  expect(browser.needs).toBe('site');
  expect(browser['runs-on']).toBe('ubuntu-24.04');
  expect(browser.strategy).toEqual({
    'fail-fast': false,
    matrix: {
      task: ['chromium', 'compatibility'],
      part: [1, 2, 3, 4],
      include: [{ task: 'lighthouse' }],
    },
  });
  expect(provisioningArgs('chromium')).toEqual({
    dependencies: ['install-deps', 'chromium'],
    browsers: ['install', '--only-shell', 'chromium'],
  });
  expect(provisioningArgs('compatibility')).toEqual({
    dependencies: ['install-deps', 'firefox', 'webkit'],
    browsers: ['install', '--only-shell', 'firefox', 'webkit'],
  });
  expect(() => provisioningArgs('unknown')).toThrow();
  expect(provisioningArgs()).toEqual({
    dependencies: dependencyArgs,
    browsers: browserArgs,
  });
  const commands = browser.steps.flatMap(({ run }) => run ?? []);
  const install = commands.indexOf('npm ci');
  const provision = commands.indexOf('exec node scripts/ci/browser-runtime.ts');

  expect(site['runs-on']).toBe('ubuntu-24.04');
  expect(dependencyArgs).toEqual(['install-deps', 'chromium', 'firefox', 'webkit']);
  expect(browserArgs).toEqual([
    'install',
    '--only-shell',
    'chromium',
    'firefox',
    'webkit',
  ]);
  expect(install).toBeGreaterThanOrEqual(0);
  expect(provision).toBeGreaterThan(install);
  expect(
    browser.steps
      .filter(({ env }) => env?.['PORTFOLIO_ISOLATE_MICROSOFT_APT'] === '1')
      .map(({ run }) => run),
  ).toEqual(['exec node scripts/ci/browser-runtime.ts']);
  const audio = commands.findIndex((run) => run.includes('--load=module-null-sink'));
  expect(audio).toBeGreaterThan(provision);
  const run = commands.findIndex((command) =>
    command.includes(
      'npm run test:e2e -- --workers=2 --forbid-only --project "${projects[@]}"',
    ),
  );
  expect(run).toBeGreaterThan(audio);
  expect(commands[run]).toContain('chromium) projects=(chromium)');
  expect(commands[run]).toContain('compatibility) projects=(firefox webkit)');
  expect(commands[run]).toContain('filter=--test-list\n');
  expect(commands[run]).toContain(
    '1|2|3) list="scripts/ci/playwright/$PORTFOLIO_BROWSER_PART.txt" ;;',
  );
  expect(commands[run]).toMatch(/4\)\s+filter=--test-list-invert/);
  expect(commands[run]).toContain(
    `awk '1' scripts/ci/playwright/{1,2,3}.txt > "$list"`,
  );
  expect(commands[run]).toContain('test -s "$list"');
  expect(commands[run]).toContain(
    '"$filter" "$list" --reporter=line,./scripts/ci/playwright-report.ts',
  );
  expect(browser.steps.find((s) => s.run === commands[run])?.env).toEqual({
    PORTFOLIO_BROWSER_GROUP: '${{ matrix.task }}',
    PORTFOLIO_BROWSER_PART: '${{ matrix.part }}',
    BUILD_SHA: '${{ needs.site.outputs.build_sha }}',
  });
  const suffix = '${{ matrix.task }}-${{ matrix.part }}';
  expect(
    browser.steps.find((s) => s.with?.name?.startsWith('playwright-shard-'))?.name,
  ).toBe('Preserve shard results (attempt ${{ github.run_attempt }})');
  expect(browser.steps.find((s) => s.id === 'playwright')?.run).toBe(commands[run]);
  expect(
    browser.steps.find((s) => s.with?.name?.startsWith('playwright-shard-'))?.if,
  ).toBe(
    "!cancelled() && matrix.task != 'lighthouse' && steps.playwright.outcome != 'skipped'",
  );
  const summary = browser.steps.find(
    (s) => s.env?.['RESULT'] === '${{ steps.playwright.outcome }}',
  );
  expect(summary?.if).toBe("failure() && matrix.task != 'lighthouse'");
  expect(summary?.run).toContain('before Playwright started');
  expect(summary?.run).toContain('Playwright ran and failed');
  const uploads = browser.steps.map((s) => s.with);
  expect(uploads).toContainEqual({
    name: 'playwright-shard-' + suffix + '-attempt-${{ github.run_attempt }}',
    path: 'portfolio/playwright-' + suffix + '.json',
    'if-no-files-found': 'error',
  });
  expect(uploads).toContainEqual({
    name: 'playwright-diagnostics-' + suffix + '-attempt-${{ github.run_attempt }}',
    path: 'portfolio/test-results/',
    'if-no-files-found': 'warn',
  });
  expect(commands).toContain('npm run lighthouse:check');
  expect(commands.join('\n')).toMatch(/sha256sum --check\s+tar -xf/);
  expect(required.if).toBe('${{ always() }}');
  expect(required.needs).toEqual(['site', 'security', 'browser', 'external-links']);
  const gate = required.steps.map((step) => step.run).join('\n');
  const producer = required.steps.find((s) => s.run?.includes('gh api'));
  expect(producer?.if).toBe("github.run_attempt != '1'");
  expect(producer?.run).toContain(
    'runs/$GITHUB_RUN_ID/attempts/$GITHUB_RUN_ATTEMPT/jobs?per_page=100',
  );
  expect(producer?.run).toContain('> "$RUNNER_TEMP/playwright-jobs.json"');
  expect(producer?.env).toEqual({ GH_TOKEN: '${{ github.token }}' });
  expect(required.steps[1]).toEqual(producer);
  expect(gate).toContain('length == 3 and all(.[]; .result == "success")');
  expect(gate).toContain('test "$SCANS" = success');
  expect(gate).toContain('[[ "$LIGHTHOUSE" =~ ^[1-9][0-9]*$ ]]');
  expect(gate).toContain('test "$LINKS" = success');
  expect(gate).toContain('test "$LINKS" = skipped');
  expect(required.steps.some((s) => s.with?.pattern === 'playwright-shard-*')).toBe(
    true,
  );
  expect(gate).toContain('playwright test --forbid-only --list');
  expect(gate).not.toMatch(/--(?:project|test-list|shard|grep)/);
  expect(gate).toContain('node scripts/ci/merge-playwright.ts');
  expect(required.steps.find((s) => s.id === 'reconcile')?.['working-directory']).toBe(
    'portfolio',
  );
  expect(required.steps.find((s) => s.id === 'results')?.with?.path).toBe(
    'portfolio/playwright-results.json',
  );
});

it('limits concurrency per engine only in the compatibility job', async () => {
  async function limits(group: string | undefined) {
    vi.stubEnv('PORTFOLIO_BROWSER_GROUP', group);
    vi.resetModules();
    const { default: config } = await import('../../../playwright.config');
    return config.projects?.map(({ name, workers }) => [name, workers]);
  }
  try {
    expect(await limits('compatibility')).toEqual([
      ['chromium', undefined],
      ['firefox', 1],
      ['webkit', 1],
    ]);
    const unrestricted = [
      ['chromium', undefined],
      ['firefox', undefined],
      ['webkit', undefined],
    ];
    expect(await limits('chromium')).toEqual(unrestricted);
    expect(await limits(undefined)).toEqual(unrestricted);
  } finally {
    vi.unstubAllEnvs();
    vi.resetModules();
  }
});

it('audits the complete lockfile and still runs the pinned security scanners', async () => {
  const { scans } = z
    .object({ jobs: z.object({ scans: z.object({ steps: z.array(step) }) }) })
    .parse(await workflow('security')).jobs;
  const commands = scans.steps.flatMap(({ run }) => run ?? []);

  expect(commands).toContain('npm audit --package-lock-only --audit-level=moderate');
  expect(commands).not.toContain('npm ci');
  expect(commands.join('\n')).toContain('sha256sum --check');
  expect(commands.join('\n')).toContain('gitleaks" git --redact');
  expect(commands.join('\n')).toContain('bash portfolio/scripts/ci/gitleaks.sh');
  const scanner = await readFile(
    new URL('../../../scripts/ci/gitleaks.sh', import.meta.url),
    'utf8',
  );
  expect(scanner).toMatch(/sha256sum --check[\s\S]+tar -xzf/);
  expect(scanner).toContain('dir --redact --no-banner --ignore-gitleaks-allow');
});

it('scans both rendered builds before uploading or packaging them', async () => {
  const jobs = z.object({
    jobs: z.record(z.string(), z.object({ steps: z.array(step).optional() })),
  });
  for (const [name, job] of [
    ['verify', 'site'],
    ['quality', 'live-sync'],
  ] as const) {
    const steps = jobs.parse(await workflow(name)).jobs[job]?.steps ?? [];
    if (name === 'verify')
      expect(steps.find((s) => s.run?.includes('rendered-links.ts'))?.if).toContain(
        "steps.content-scan.outcome == 'success'",
      );
    const runs = steps.map((s) => s.run).join('\n');
    expect(runs).toMatch(
      /npm run quality:build[\s\S]+bash scripts\/ci\/gitleaks.sh dist[\s\S]+(?:site.tar|vercel-release.ts package)/,
    );
  }
});

it('requires successful nested checks and a Lighthouse artifact before publication', async () => {
  const outputs = z.object({ outputs: z.record(z.string(), z.string()) });
  const reusable = z.object({
    on: z.object({
      workflow_call: z.object({
        outputs: z.object({ verified: z.object({ value: z.string() }) }),
      }),
    }),
    jobs: z.record(z.string(), outputs.partial()),
  });
  const security = reusable.parse(await workflow('security'));
  const proof = security.on.workflow_call.outputs.verified.value;
  for (const name of ['scans', 'codeql'])
    expect(proof).toContain(`jobs.${name}.outputs.checked == 'success'`);
  for (const id of ['audit', 'validate', 'secrets'])
    expect(security.jobs['scans']?.outputs?.['checked']).toContain(
      `steps.${id}.outcome`,
    );
  expect(security.jobs['codeql']?.outputs?.['checked']).toBe(
    '${{ steps.analyze.outcome }}',
  );

  const verify = reusable.parse(await workflow('verify'));
  const lighthouse = verify.jobs['browser']?.outputs?.['lighthouse'];
  expect(lighthouse).toContain(
    "matrix.task == 'lighthouse' && steps.audit.outcome == 'success'",
  );
  expect(lighthouse).toContain("steps.reports.outputs.artifact-id || ''");
  expect(verify.on.workflow_call.outputs.verified.value).toBe(
    '${{ jobs.required.outputs.verified }}',
  );
  for (const id of ['gate', 'reconcile', 'results'])
    expect(verify.jobs['required']?.outputs?.['verified']).toContain(
      `steps.${id}.outcome`,
    );
  const { jobs } = z
    .object({
      jobs: z.object({
        vercel: z.object({ if: z.string() }),
        visual: z.object({ env: z.record(z.string(), z.string()) }),
      }),
    })
    .parse(await workflow('quality'));
  expect(jobs.vercel.if).toContain("needs.verification.outputs.verified == 'success'");
  expect(jobs.visual.env['NPM_CONFIG_CACHE']).toBe('/home/runner/.npm');
});
