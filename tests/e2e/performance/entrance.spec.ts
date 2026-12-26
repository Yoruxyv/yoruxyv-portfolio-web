// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, test, type Page } from '@playwright/test';
import { startServer } from '../../../scripts/build/static-server';
import { inspectPerformance } from '../../../scripts/performance/performance-contract';
import {
  requestIssues,
  type SessionEvent,
} from '../../../scripts/performance/performance-accounting';

// This is an ownership test. The controlled device and idle grant exercise the
// otherwise optional path on software CI. Keep the HTTP cache and SRI real.
async function admission(page: Page) {
  await page.setViewportSize({ width: 1036, height: 703 });
  // Playwright's virtual performance object has no navigation or resource
  // timing buffer. Forward these calls to the real browser timeline.
  await page.context().addInitScript(() => {
    Object.defineProperty(window, 'nativeTimeline', { value: performance });
  });
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(60000));
  await page.addInitScript(() => {
    const native: unknown = Reflect.get(window, 'nativeTimeline');
    if (!(native instanceof Performance)) throw Error('No browser timeline');
    Object.defineProperties(performance, {
      getEntriesByType: { value: native.getEntriesByType.bind(native) },
      getEntriesByName: { value: native.getEntriesByName.bind(native) },
      mark: { value: native.mark.bind(native) },
    });
    Object.defineProperties(navigator, {
      deviceMemory: { value: 8 },
      hardwareConcurrency: { value: 8 },
      connection: {
        value: Object.assign(new EventTarget(), {
          saveData: false,
          effectiveType: '4g',
          downlink: 10,
        }),
      },
    });
    window.requestIdleCallback = (callback) =>
      window.setTimeout(() => {
        callback({ didTimeout: false, timeRemaining: () => 6 });
      }, 1);
    window.cancelIdleCallback = (id) => {
      clearTimeout(id);
    };
  });
}

test('a first visit warms only Train and reuses the verified body on dwell and selection', async ({
  page,
  baseURL,
}) => {
  if (!baseURL) throw Error('Missing preview URL');
  const { pathname } = new URL(baseURL);
  const { review } = inspectPerformance('dist', pathname);
  const program = review.trainScript;
  if (!program) throw Error('Missing Train program');
  const server = await startServer('dist', 0, pathname, { immutableScripts: true });
  try {
    const events: SessionEvent[] = [{ kind: 'prepare', generation: 1 }];
    const attempts: string[] = [];
    let generation = 1;
    page.on('request', (request) => {
      const url = request.url();
      if (url.startsWith('data:')) return;
      const path = url.startsWith(server.url)
        ? url.slice(server.url.length) || 'index.html'
        : url;
      if (path === program) attempts.push(request.resourceType());
      events.push({ kind: 'request', path, generation });
    });
    await admission(page);
    await page.goto(server.url, { waitUntil: 'networkidle' });
    await page.clock.runFor(1100);
    await page.waitForLoadState('networkidle');
    await page.clock.runFor(2860);
    expect(attempts).toEqual(['fetch', 'script']);
    const visits = await page.evaluate((name) => {
      const resources = performance.getEntriesByName(new URL(name, location.href).href);
      return {
        held: performance.getEntriesByName('first-light-held').length,
        transferred: resources.map(
          (r) => r instanceof PerformanceResourceTiming && r.transferSize > 0,
        ),
      };
    }, program);
    expect(visits).toEqual({ held: 1, transferred: [true, false] });
    expect(requestIssues(review, 'index.html', events)).toEqual([]);
    await expect(
      page.locator('#first-light,.vsample,[data-train],dialog[open]'),
    ).toHaveCount(0);
    const trigger = page.locator('[aria-controls="train-dialog"]');
    const bounds = await trigger.locator('.pane').boundingBox();
    if (!bounds) throw Error('Missing pane');
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.clock.runFor(500);
    expect(
      await page.evaluate(
        () => performance.getEntriesByName('first-light-handoff').length,
      ),
    ).toBe(1);
    expect(attempts).toEqual(['fetch', 'script']);
    events.push({ kind: 'close', generation });
    events.push({ kind: 'select', owner: 'train', generation: ++generation });
    await page.clock.resume();
    await trigger.press('Enter');
    await expect(page.locator('.train-field')).toBeVisible();
    await expect(page.locator('#train-progress')).toBeEmpty();
    expect(attempts).toEqual(['fetch', 'script']);
    expect(requestIssues(review, 'index.html', events)).toEqual([]);
  } finally {
    await server.close();
  }
});

test('Escape frees unclaimed Train sheets without creating a timed hold', async ({
  page,
  baseURL,
}) => {
  if (!baseURL) throw Error('Missing preview URL');
  const server = await startServer('dist', 0, new URL(baseURL).pathname, {
    immutableScripts: true,
  });
  try {
    await admission(page);
    await page.goto(server.url, { waitUntil: 'networkidle' });
    // The stage creates its own canvases before the first tick. Retain the later
    // detached artwork for inspection, even when the application drops it.
    const probe = await page.evaluateHandle(() => {
      const sheets = new Set<HTMLCanvasElement>();
      const original: unknown = Object.getOwnPropertyDescriptor(
        HTMLCanvasElement.prototype,
        'getContext',
      )?.value;
      if (typeof original !== 'function') throw Error('Missing canvas API');
      Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
        configurable: true,
        value(this: HTMLCanvasElement, ...args: unknown[]): unknown {
          const result: unknown = Reflect.apply(original, this, args);
          if (
            result &&
            args[0] === '2d' &&
            !this.isConnected &&
            this.width * this.height > 100000 &&
            performance.getEntriesByName('first-light-start').length === 1
          )
            sheets.add(this);
          return result;
        },
      });
      return () => Array.from(sheets, (s) => s.width * s.height);
    });
    await page.clock.runFor(1100);
    await page.waitForLoadState('networkidle');
    await page.clock.runFor(1600);
    const sizes = await probe.evaluate((read) => read());
    expect(sizes.length).toBeGreaterThan(0);
    expect(sizes.every((n) => n > 100000)).toBe(true);
    await page.keyboard.press('Escape');
    expect(await probe.evaluate((read) => read())).toEqual(sizes.map(() => 1));
    await page.clock.runFor(1600);
    expect(await probe.evaluate((read) => read())).toEqual(sizes.map(() => 1));
    await expect(
      page.locator('#first-light,.vsample,[data-train],dialog[open]'),
    ).toHaveCount(0);
    const end = await page.evaluate(() => ({
      holds: performance.getEntriesByName('first-light-held').length,
      reasons: performance
        .getEntriesByName('first-light-end')
        .map((e) =>
          e instanceof PerformanceMark && typeof e.detail === 'string'
            ? e.detail
            : 'missing',
        ),
    }));
    expect(end).toEqual({ holds: 0, reasons: ['escape'] });
  } finally {
    await server.close();
  }
});
