// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { returningTab, settledPage } from '../entrance';
import { expect, test, type Page } from '@playwright/test';
import { cp, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { startServer } from '../../../scripts/build/static-server';
import {
  checkPerformance,
  inspectPerformance,
} from '../../../scripts/performance/performance-contract';
import {
  requestIssues,
  serves,
  type Ownership,
  type SessionEvent,
} from '../../../scripts/performance/performance-accounting';

const windowButton = '[aria-controls="nursery-dialog"]';
const scene = '.nursery-field';

// Observe successful context acquisition before startup. Probing a canvas ourselves
// could select its rendering mode and change the fallback under test.
async function watchGraphics(page: Page) {
  await page.addInitScript(() => {
    const contexts = new Set<HTMLCanvasElement>();
    const get: unknown = Object.getOwnPropertyDescriptor(
      HTMLCanvasElement.prototype,
      'getContext',
    )?.value;
    if (typeof get !== 'function') throw new Error('Missing canvas API');
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value(this: HTMLCanvasElement, kind: string, options: unknown): unknown {
        const result: unknown = Reflect.apply(get, this, [kind, options]);
        if (result && /^webgl2?$/.test(kind)) {
          contexts.add(this);
          document.documentElement.dataset.contexts = String(contexts.size);
        }
        return result;
      },
    });
  });
}

async function allocation(page: Page) {
  return page
    .locator('canvas')
    .evaluateAll((nodes) =>
      nodes.reduce(
        (n, node) =>
          node instanceof HTMLCanvasElement ? n + node.width * node.height : n,
        0,
      ),
    );
}

test.describe('Wind on high-density displays', () => {
  test.use({ deviceScaleFactor: 3 });
  test('responds to changed backing stores without a field resize', async ({
    page,
  }) => {
    // Software WebGL uses a smaller hero. Supply the measured high-density stores
    // independently of the test machine's graphics adapter.
    await page.setViewportSize({ width: 800, height: 2400 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./');
    await settledPage(page);
    await page.locator('[aria-controls="wind-dialog"]').press('Enter');
    const stage = page.locator('[data-wind] > canvas');
    await expect(stage).toBeVisible();
    const dimensions = () =>
      stage.evaluate((node: HTMLCanvasElement) => [
        node.width,
        node.height,
        node.clientWidth,
        node.clientHeight,
      ]);
    const hero = page.locator('#living-painting');
    await page
      .locator('#portfolio-night-canvas')
      .evaluate((canvas: HTMLCanvasElement) => {
        canvas.width = 894;
        canvas.height = 2683;
      });
    await hero.evaluate((canvas: HTMLCanvasElement) => {
      canvas.width = 640;
      canvas.height = 511;
    });
    const original = [1010, 1039, 758, 780];
    await expect.poll(dimensions).toEqual(original);
    await hero.evaluate((canvas: HTMLCanvasElement) => {
      canvas.width = 1035;
      canvas.height = 826;
    });
    await expect.poll(() => allocation(page)).toBeLessThanOrEqual(4_000_000);
    const reduced = await dimensions();
    expect(reduced.slice(2)).toEqual(original.slice(2));
    expect(reduced[0]).toBeGreaterThanOrEqual(758);
    expect(reduced[1]).toBeGreaterThanOrEqual(780);
    await hero.evaluate((canvas) => {
      const next = document.createElement('canvas');
      next.id = canvas.id;
      canvas.replaceWith(next);
    });
    await expect.poll(dimensions).toEqual(original);
    await page.keyboard.press('Escape');
    await expect(stage).toHaveCount(0);
  });
});

// The release is immutable for this worker. Only the read-only asset inventory
// is reused. Each permutation still observes a fresh page and request history.
let inventory: Ownership | undefined;
function reviewed(base: URL) {
  return (inventory ??= inspectPerformance('dist', base.pathname).review);
}

// Keep the release gate independent so a byte violation cannot hide a
// cross-owner request, a stale visit, or a failure to reuse a resource.
test('enforces every release delivery budget', ({ baseURL }) => {
  if (!baseURL) throw new Error('Missing preview URL');
  checkPerformance('dist', new URL(baseURL).pathname);
});

async function approachTrain(page: Page, memory: number | undefined, url = './') {
  await page.setViewportSize({ width: 1036, height: 703 });
  await page.addInitScript((memory) => {
    Object.defineProperties(navigator, {
      deviceMemory: { value: memory },
      hardwareConcurrency: { value: 8 },
      connection: { value: { saveData: false, effectiveType: '4g' } },
    });
  }, memory);
  await returningTab(page);
  await page.goto(url, { waitUntil: 'networkidle' });
  const pane = page.locator('[aria-controls="train-dialog"] .pane');
  const box = await pane.boundingBox();
  if (!box) throw new Error('Missing Train pane');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  expect(await pane.evaluate((node) => node.matches(':hover'))).toBe(true);
}

for (const memory of [undefined, 4]) {
  test(
    'no Train preparation with reported memory ' + String(memory),
    async ({ page }) => {
      const requests: string[] = [];
      page.on('request', (request) => {
        if (request.url().includes('/train.')) requests.push(request.url());
      });
      await approachTrain(page, memory);
      await page.waitForTimeout(850);
      expect(requests).toEqual([]);
      await page.locator('[aria-controls="train-dialog"]').press('Enter');
      await expect(page.locator('.train-field')).toBeVisible();
      expect(requests).toHaveLength(3);
    },
  );
}

function rejectedPreflight(page: Page) {
  return page.waitForEvent(
    'console',
    (message) =>
      message.type() === 'error' &&
      message.text().includes('/_astro/train.') &&
      /integrity|digest/i.test(message.text()),
  );
}

test('a rejected Train integrity preflight cannot poison a real selection', async ({
  page,
}) => {
  const path = /\/_astro\/train\.[\w-]{8}\.js$/;
  const requests: string[] = [];
  page.on('request', (request) => {
    if (path.test(request.url())) requests.push(request.resourceType());
  });
  await page.route(
    path,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        headers: { 'cache-control': 'public, max-age=31536000, immutable' },
        body: 'document.documentElement.dataset.unverified="executed";',
      }),
    { times: 1 },
  );
  // A successful transport can still fail the browser's integrity check.
  const failed = rejectedPreflight(page);
  await approachTrain(page, 8);
  await failed;
  expect(requests).toEqual(['fetch']);
  await page.locator('[aria-controls="train-dialog"]').press('Enter');
  await expect(page.locator('.train-field')).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-unverified', 'executed');
  // The rejected response can survive outside a routed test. Require a
  // separate verified GET on selection before the literal module import.
  expect(requests).toEqual(['fetch', 'fetch', 'script']);
});

test('selection replaces a rejected immutable Train script in the HTTP cache', async ({
  page,
  baseURL,
}, testInfo) => {
  if (!baseURL) throw Error('Missing preview URL');
  const base = new URL(baseURL);
  const program = reviewed(base).trainScript;
  if (!program) throw Error('Missing Train program');
  // Routing disables the browser cache. Serve one broken response from a
  // private release copy, then repair the origin without clearing the cache.
  const folder = testInfo.outputPath('cache-site');
  await cp('dist', folder, { recursive: true });
  const file = join(folder, program);
  const valid = await readFile(file);
  const stale = '/* invalid Train preflight */';
  await writeFile(file, stale);
  const server = await startServer(folder, 0, base.pathname, {
    immutableScripts: true,
  });
  try {
    const url = new URL(program, server.url).href;
    const rejection = rejectedPreflight(page);
    await approachTrain(page, 8, server.url);
    await rejection;
    await writeFile(file, valid);
    const cached = () =>
      page.evaluate(async (url) => {
        const response = await fetch(url, {
          mode: 'same-origin',
          cache: 'only-if-cached',
        });
        return response.text();
      }, url);
    expect(await cached()).toBe(stale);
    const requests: string[] = [];
    page.on('request', (request) => {
      if (request.url() === url) requests.push(request.resourceType());
    });
    await page.locator('[aria-controls="train-dialog"]').press('Enter');
    await expect(page.locator('.train-field')).toBeVisible();
    await expect(page.locator('#train-progress')).toBeEmpty();
    expect(requests).toEqual(['fetch', 'script']);
    expect(await cached()).toBe(valid.toString());
  } finally {
    await server.close();
  }
});

test('selection can finish before a pending Train preflight settles', async ({
  page,
}) => {
  const path = /\/_astro\/train\.[\w-]{8}\.js$/;
  const requests: string[] = [];
  page.on('request', (request) => {
    if (path.test(request.url())) requests.push(request.resourceType());
  });
  const held = Promise.withResolvers<undefined>();
  let pending = false;
  await page.route(
    path,
    async (route) => {
      pending = true;
      await held.promise;
      await route.abort('connectionreset');
    },
    { times: 1 },
  );
  try {
    await approachTrain(page, 8);
    await expect.poll(() => pending).toBe(true);
    await page.locator('[aria-controls="train-dialog"]').press('Enter');
    await expect(page.locator('.train-field')).toBeVisible();
    expect(requests).toEqual(['fetch', 'fetch', 'script']);
  } finally {
    held.resolve(undefined);
  }
  await expect(page.locator('#train-progress')).toBeEmpty();
  await expect(page.locator('#train-dialog [data-retry]')).toBeHidden();
  await expect(page.locator('[data-train]')).toHaveCount(1);
});

test('a second rejected preflight blocks import and leaves a fresh manual attempt', async ({
  page,
}) => {
  const path = /\/_astro\/train\.[\w-]{8}\.js$/;
  const requests: string[] = [];
  page.on('request', (request) => {
    if (path.test(request.url())) requests.push(request.resourceType());
  });
  await page.addInitScript(() => {
    const request = window.fetch.bind(window);
    const checks: boolean[] = [];
    window.fetch = (input, options) => {
      const train = document.getElementById('train-dialog');
      if (train && input === train.dataset.prepare) {
        checks.push(
          options?.integrity === train.dataset.prepareIntegrity &&
            options?.mode === 'same-origin' &&
            options.redirect === 'error' &&
            options.cache === (checks.length ? 'reload' : undefined),
        );
        train.dataset.checks = JSON.stringify(checks);
      }
      return request(input, options);
    };
  });
  await page.route(
    path,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: '/* stale */',
        headers: { 'cache-control': 'public, max-age=31536000, immutable' },
      }),
    { times: 2 },
  );
  await approachTrain(page, 8);
  await expect.poll(() => requests.length).toBe(1);
  await page.locator('[aria-controls="train-dialog"]').press('Enter');
  const retry = page.locator('#train-dialog [data-retry]');
  await expect(retry).toBeFocused();
  await expect(page.locator('[data-train]')).toHaveCount(0);
  expect(requests).toEqual(['fetch', 'fetch']);
  await retry.press('Enter');
  await expect(page.locator('.train-field')).toBeVisible();
  await expect(page.locator('#train-dialog')).toHaveAttribute(
    'data-checks',
    '[true,true,true]',
  );
  expect(requests).toEqual(['fetch', 'fetch', 'fetch', 'script']);
});

test('only Train code may arrive during a qualified pane dwell', async ({
  page,
  baseURL,
}) => {
  if (!baseURL) throw new Error('Missing preview URL');
  const base = new URL(baseURL);
  const review = reviewed(base);
  const events: SessionEvent[] = [];
  let generation = 0;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol === 'data:') return;
    const path =
      url.origin === base.origin && url.pathname.startsWith(base.pathname)
        ? url.pathname.slice(base.pathname.length) + url.search
        : url.href;
    events.push({ kind: 'request', path: path || 'index.html', generation });
  });
  // The 450 ms dwell starts at pointerenter, before the hover check returns.
  // Keep browser time independent of Playwright round trips on busy runners.
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(60_000));
  await approachTrain(page, 8);
  const program = review.trainScript;
  if (!program) throw new Error('Missing Train program');
  const attempts = () =>
    events.filter((e) => e.kind === 'request' && e.path === program);
  await page.clock.fastForward(449);
  expect(attempts()).toHaveLength(0);
  events.push({ kind: 'prepare', generation: ++generation });
  await page.clock.fastForward(1);
  await expect.poll(() => attempts().length).toBeGreaterThan(0);
  await page.clock.resume();
  await page.waitForLoadState('networkidle');
  await page.mouse.move(1, 1);
  events.push({ kind: 'close', generation });
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('[data-train]')).toHaveCount(0);
  events.push({ kind: 'select', owner: 'train', generation: ++generation });
  await page.locator('[aria-controls="train-dialog"]').press('Enter');
  await expect(page.locator('.train-field')).toBeVisible();
  await expect(page.locator('#train-progress')).toBeEmpty();
  expect(requestIssues(review, 'index.html', events)).toEqual([]);
});

const orders = [
  ['wind', 'train', 'visitor', 'moonkeeper', 'nursery'],
  ['nursery', 'visitor', 'moonkeeper', 'wind', 'train'],
  ['train', 'moonkeeper', 'wind', 'nursery', 'visitor'],
  ['visitor', 'nursery', 'moonkeeper'],
  ['visitor', 'moonkeeper', 'nursery'],
  ['moonkeeper', 'visitor', 'nursery'],
  ['moonkeeper', 'nursery', 'visitor'],
  ['nursery', 'visitor', 'moonkeeper'],
  ['nursery', 'moonkeeper', 'visitor'],
];
for (const order of orders)
  test(
    'automatic traffic, selected resources and same-document reuse for ' +
      order.join(' → '),
    async ({ page, baseURL }) => {
      if (!baseURL) throw new Error('Missing preview URL');
      const base = new URL(baseURL);
      const review = reviewed(base);
      const events: SessionEvent[] = [];
      let generation = 0;
      const screenshots: string[] = [];
      page.on('request', (request) => {
        const url = new URL(request.url());
        if (url.protocol === 'data:') return;
        const path =
          url.origin === base.origin && url.pathname.startsWith(base.pathname)
            ? url.pathname.slice(base.pathname.length) + url.search
            : url.href;
        if (/\/(?:folio-parade|semantix|tachyron|repoditor|pangankita)\./.test(path))
          screenshots.push(path);
        events.push({ kind: 'request', path: path || 'index.html', generation });
      });
      await page.setViewportSize({ width: 412, height: 823 });
      await page.goto('./');
      await settledPage(page);
      // Observe delayed startup work once, then check all cold permutations.
      if (order === orders[0])
        await page.waitForFunction(() => performance.now() >= 10000);
      expect(screenshots).toEqual([]);
      // The lower sky is its own selection, independent of a village visit.
      generation++;
      events.push({ kind: 'select', owner: 'encounters', generation });
      await page.locator('[data-inspect]').first().scrollIntoViewIfNeeded();
      await expect.poll(() => screenshots.length).toBeGreaterThan(0);
      await page.evaluate(() => {
        scrollTo({ top: 0, behavior: 'instant' });
      });
      await page.waitForLoadState('networkidle');
      events.push({ kind: 'close', generation });
      const cached = new Set<string>();
      for (const owner of [...order, ...order]) {
        const opener = page.locator(`[aria-controls="${owner}-dialog"]`);
        const control = page.locator(`.${owner}-field`);
        await opener.hover();
        await opener.focus();
        await page.waitForLoadState('networkidle');
        generation++;
        events.push({ kind: 'select', owner, generation });
        const offset = events.length;
        await opener.press('Enter');
        await expect(control).toBeEnabled();
        // An inert canvas is already enabled during Train's paint batches.
        // Complete the visit before checking reuse on the next selection.
        if (owner === 'train')
          await expect(page.locator('#train-progress')).toBeEmpty();
        await expect(page.locator('dialog[open]')).toHaveCount(1);
        await expect(control).toHaveCSS('touch-action', 'none');
        await page.keyboard.press('Escape');
        events.push({ kind: 'close', generation });
        await expect(control).toHaveCount(0);
        await expect(opener).toBeFocused();
        const requests = events
          .slice(offset)
          .flatMap((event) => (event.kind === 'request' ? [event.path] : []));
        const selected = [...review.files]
          .filter(
            ([, file]) =>
              serves(file, owner) && (!file.route || file.route === 'index.html'),
          )
          .map(([path]) => path);
        expect(requests.sort()).toEqual(
          selected.filter((path) => !cached.has(path)).sort(),
        );
        for (const path of selected) cached.add(path);
      }
      expect(requestIssues(review, 'index.html', events)).toEqual([]);
    },
  );

for (const reduced of [true, false]) {
  test(
    'no WebGL initialization until ' +
      (reduced ? 'motion resumes' : 'the painting is visible'),
    async ({ page }) => {
      await watchGraphics(page);
      await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
      await page.goto(reduced ? './' : './#about', { waitUntil: 'networkidle' });
      await expect(page.locator('#living-painting')).toHaveAttribute(
        'data-motion',
        'paused',
      );
      await expect(page.locator('html')).not.toHaveAttribute('data-contexts', /\d/);
      if (reduced) await page.emulateMedia({ reducedMotion: 'no-preference' });
      else
        await page.evaluate(() => {
          scrollTo({ top: 0, behavior: 'instant' });
        });
      await expect(page.locator('#living-painting')).toHaveAttribute(
        'data-motion',
        'running',
      );
      await expect(page.locator('html')).toHaveAttribute('data-contexts', '1');
    },
  );
}

for (const [name, width, height, maximum] of [
  ['mobile', 800, 2400, 4000000],
  ['desktop', 3840, 2160, 6000000],
] as const) {
  test.describe(name + ' backing stores', () => {
    test.use({ deviceScaleFactor: 3 });
    test('bound combined allocation across resize and disposal', async ({ page }) => {
      await page.setViewportSize({ width: 412, height: 823 });
      await page.goto('./');
      await settledPage(page);
      await expect(page.locator('#living-painting')).toHaveAttribute(
        'data-motion',
        'running',
      );
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.locator(windowButton).press('Enter');
      await expect(page.locator(scene)).toBeEnabled();
      await page.setViewportSize({ width, height });
      await page.evaluate(
        () =>
          new Promise<void>((done) =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                done();
              }),
            ),
          ),
      );
      expect(await allocation(page)).toBeLessThanOrEqual(maximum);
      await page.keyboard.press('Escape');
      await expect(page.locator(scene)).toHaveCount(0);
      await expect(page.locator('canvas')).toHaveCount(2);
      await page.locator('[aria-controls="moonkeeper-dialog"]').press('Enter');
      const lake = page.locator('.moonkeeper-field');
      await expect(lake).toBeVisible();
      expect(await allocation(page)).toBeLessThanOrEqual(maximum);
      await page.keyboard.press('Escape');
      await expect(lake).toHaveCount(0);
      await page.locator('[aria-controls="wind-dialog"]').press('Enter');
      await expect(page.locator('.wind-field')).toBeVisible();
      expect(await allocation(page)).toBeLessThanOrEqual(maximum);
      await page.keyboard.press('Escape');
      await expect(page.locator('.wind-field')).toHaveCount(0);
      await page.locator('[aria-controls="train-dialog"]').press('Enter');
      const glass = page.locator('.train-field');
      await expect(glass).toBeVisible();
      expect(await allocation(page)).toBeLessThanOrEqual(maximum);
      await page.setViewportSize({ width: 390, height: 844 });
      await expect
        .poll(() =>
          glass.evaluate(
            (node) => node instanceof HTMLCanvasElement && node.width <= 780,
          ),
        )
        .toBe(true);
      expect(await allocation(page)).toBeLessThanOrEqual(4000000);
      await page.setViewportSize({ width, height });
      await expect
        .poll(() =>
          glass.evaluate(
            (node) => node instanceof HTMLCanvasElement && node.width > 780,
          ),
        )
        .toBe(true);
      expect(await allocation(page)).toBeLessThanOrEqual(maximum);
      await page.keyboard.press('Escape');
      await expect(page.locator('.train-field')).toHaveCount(0);
      await expect(page.locator('canvas')).toHaveCount(2);
    });
  });
}
