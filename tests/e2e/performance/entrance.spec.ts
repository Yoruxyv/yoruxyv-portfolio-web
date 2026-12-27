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
async function admission(page: Page, downlink = 10) {
  await page.setViewportSize({ width: 1036, height: 703 });
  // Playwright's virtual performance object has no navigation or resource
  // timing buffer. Forward these calls to the real browser timeline.
  await page.context().addInitScript(() => {
    Object.defineProperty(window, 'nativeTimeline', { value: performance });
  });
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(60000));
  await page.addInitScript((speed) => {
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
          downlink: speed,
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
  }, downlink);
}

test('a completed Train dwell paints and releases its own grain preview', async ({
  page,
  baseURL,
}) => {
  if (!baseURL) throw Error('Missing preview URL');
  const server = await startServer('dist', 0, new URL(baseURL).pathname, {
    immutableScripts: true,
  });
  try {
    await admission(page);
    await page.addInitScript(() => {
      sessionStorage.setItem('first-light.entered', '1');
    });
    await page.goto(server.url, { waitUntil: 'networkidle' });
    const preview = await page.evaluateHandle(() => {
      const proto = CanvasRenderingContext2D.prototype;
      const create = Reflect.get(proto, 'createPattern');
      let pad: HTMLCanvasElement | undefined;
      proto.createPattern = function (image, repeat) {
        if (
          this.canvas.width === 360 &&
          this.canvas.height === 208 &&
          repeat === 'repeat'
        ) {
          pad = this.canvas;
          proto.createPattern = create;
        }
        return create.call(this, image, repeat);
      };
      return () => pad?.width;
    });
    const pane = page.locator('[aria-controls="train-dialog"] .pane');
    const bounds = await pane.boundingBox();
    if (!bounds) throw Error('Missing pane');
    const program = await page.locator('#train-dialog').getAttribute('data-prepare');
    if (!program) throw Error('Missing Train program');
    const url = new URL(program, server.url).href;
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    // The page can report network idle before verification starts the script import.
    await Promise.all([
      page.waitForEvent(
        'requestfinished',
        (request) => request.resourceType() === 'script' && request.url() === url,
      ),
      page.clock.runFor(500),
    ]);
    await page.clock.runFor(3000);
    expect(await preview.evaluate((width) => width())).toBe(1);
    await expect(page.locator('[data-train],dialog[open]')).toHaveCount(0);
    await preview.dispose();
  } finally {
    await server.close();
  }
});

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
    const snapshots = await page.evaluateHandle(() => {
      const proto = CanvasRenderingContext2D.prototype;
      const create = Reflect.get(proto, 'createPattern');
      let count = 0;
      proto.createPattern = function (image, repeat) {
        if (image === this.canvas && repeat === 'no-repeat') count++;
        return create.call(this, image, repeat);
      };
      return () => count;
    });
    // Check both sides of the separate header cue while the sky still covers
    // the page. A slow real frame can cross the map and header cues together.
    const header = page.locator('#site-header');
    await page.clock.runFor(590);
    await expect(page.locator('.painting-map')).toHaveCSS('visibility', 'visible');
    await expect(header).toHaveCSS('visibility', 'hidden');
    await page.clock.runFor(170);
    await expect(header).toHaveCSS('visibility', 'visible');
    await expect(page.locator('.site')).toHaveJSProperty('inert', true);
    await page.clock.runFor(340);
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
    expect(await snapshots.evaluate((read) => read())).toBe(0);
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
    const handoffs = await page.evaluate(() =>
      performance.getEntriesByName('first-light-handoff').map((entry) => {
        const turns: unknown = entry instanceof PerformanceMark ? entry.detail : null;
        if (!Array.isArray(turns)) throw Error('Missing Train turns');
        const coast: unknown = turns[0];
        return coast;
      }),
    );
    expect(handoffs).toHaveLength(1);
    expect(handoffs[0]).toBeGreaterThan(0);
    expect(attempts).toEqual(['fetch', 'script']);
    events.push({ kind: 'close', generation });
    events.push({ kind: 'select', owner: 'train', generation: ++generation });
    await page.clock.resume();
    await trigger.press('Enter');
    await expect(page.locator('.train-field')).toBeVisible();
    await expect(page.locator('#train-progress')).toBeEmpty();
    expect(await snapshots.evaluate((read) => read())).toBeGreaterThan(0);
    await snapshots.dispose();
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

// A native scroll event runs on the browser clock. Advancing virtual time
// directly after scrollTo can run idle callbacks before Chrome delivers it.
async function scrollToPosition(page: Page, top: number) {
  const position = await page.evaluate(async (y) => {
    const scrolled = new Promise<Event>((resolve) => {
      document.addEventListener('scroll', resolve, { once: true });
    });
    window.scrollTo({ top: y, behavior: 'instant' });
    const event = await scrolled;
    return { trusted: event.isTrusted, y: window.scrollY };
  }, top);
  expect(position).toEqual({ trusted: true, y: top });
}

test('Escape releases the cover before the same idle pass can resume', async ({
  page,
}) => {
  const attempts: string[] = [];
  page.on('request', (request) => {
    if (/\/(train|visitor|experience|sound)\./.test(request.url()))
      attempts.push(request.url());
  });
  // Permit the existing room pass, but give the film no network permission.
  await admission(page, 0);
  await page.goto('./', { waitUntil: 'networkidle' });
  const probe = await page.evaluateHandle(() => {
    let rooms = 0,
      stamps = 0,
      changes = 0,
      masked = false;
    const watch = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === 'attributes') changes++;
        for (const node of r.addedNodes) {
          if (!(node instanceof HTMLElement) || !node.matches('.vsample')) continue;
          if (!node.hasAttribute('data-light-sample')) {
            rooms++;
            continue;
          }
          stamps++;
          masked =
            node.inert &&
            node.ariaHidden === 'true' &&
            getComputedStyle(node).maskImage !== 'none' &&
            getComputedStyle(node).pointerEvents === 'none';
          document
            .querySelector<HTMLElement>('.skip-link')
            ?.focus({ preventScroll: true });
        }
      }
    });
    watch.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-v'],
      childList: true,
    });
    return () => ({ rooms, stamps, changes, masked });
  });
  await page.clock.runFor(80);
  await page.waitForLoadState('networkidle');
  await page.clock.runFor(540);
  const first = await probe.evaluate((read) => read());
  expect(first.rooms).toBe(1);
  expect(first.changes).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect(
    page.locator('#first-light, html.first-light-lock, .site[inert]'),
  ).toHaveCount(0);
  await expect(page.locator('.vsample')).toHaveCount(1);
  const saved = await page.evaluate(() => localStorage.getItem('first-light.played'));
  // admission() pauses at 60 seconds after the Unix epoch.
  expect(Number(saved)).toBeGreaterThanOrEqual(60000);
  expect(Number(saved)).toBeLessThanOrEqual(60620);
  expect(String(Number(saved))).toBe(saved);
  await page.clock.runFor(270);
  expect(await probe.evaluate((read) => read())).toEqual(first);
  await scrollToPosition(page, 140);
  expect(await probe.evaluate((read) => read())).toEqual(first);
  await page.clock.runFor(270);
  expect(await probe.evaluate((read) => read())).toEqual(first);
  await page.clock.runFor(2900);
  const resumed = await probe.evaluate((read) => read());
  expect(resumed).toMatchObject({ rooms: 1, stamps: 1, masked: true });
  expect(resumed.changes).toBeGreaterThan(first.changes);
  await expect(page.locator('.skip-link')).toBeFocused();
  await expect(page.locator('.vsample, [data-light-sample], dialog[open]')).toHaveCount(
    0,
  );
  await page.clock.runFor(500);
  expect(await probe.evaluate((read) => read())).toEqual(resumed);
  expect(await page.evaluate(() => localStorage.getItem('first-light.played'))).toBe(
    saved,
  );
  expect(
    await page.evaluate(() => performance.getEntriesByName('first-light-held').length),
  ).toBe(0);
  expect(attempts).toEqual([]);
});

test('a persisted page transition releases First Light and its unfinished room pass', async ({
  page,
}) => {
  await admission(page, 0);
  await page.goto('./', { waitUntil: 'networkidle' });
  await expect
    .poll(
      async () => {
        await page.clock.runFor(80);
        return page.locator('.vsample [data-v]').count();
      },
      { intervals: [25] },
    )
    .toBeGreaterThan(0);
  await expect(page.locator('#first-light')).toBeFocused();
  const saved = await page.evaluate(() => {
    const stamp = localStorage.getItem('first-light.played');
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
    return stamp;
  });
  expect(saved).toMatch(/^\d+$/);
  const held = page.locator(
    '#first-light, html.first-light-lock, .site[inert], .vsample',
  );
  await expect(held).toHaveCount(0);
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
  );
  await page.clock.runFor(600);
  await expect(held).toHaveCount(0);
  await expect(page.locator('.painting-map')).toHaveCSS('visibility', 'visible');
  await page.clock.fastForward(5000);
  const restored = await page.evaluate(() => ({
    stamp: localStorage.getItem('first-light.played'),
    starts: performance.getEntriesByName('first-light-start').length,
    ends: performance
      .getEntriesByName('first-light-end')
      .map((entry) =>
        entry instanceof PerformanceMark && typeof entry.detail === 'string'
          ? entry.detail
          : 'missing',
      ),
    holds: performance.getEntriesByName('first-light-held').length,
  }));
  expect(restored).toEqual({ stamp: saved, starts: 1, ends: ['pagehide'], holds: 0 });
  await page.locator('.skip-link').focus();
  await expect(page.locator('.skip-link')).toBeFocused();
});

test('continued shallow scrolling never renews the preparation deadline', async ({
  page,
}) => {
  await admission(page);
  await page.addInitScript(() => {
    sessionStorage.setItem('first-light.entered', '1');
  });
  await page.goto('./', { waitUntil: 'networkidle' });
  // Poster decoding and the real shader request run outside the virtual clock.
  // Interleave clock ticks with browser tasks until the first accepted draw.
  await expect
    .poll(
      async () => {
        await page.clock.runFor(80);
        return page.locator('.vsample').count();
      },
      { intervals: [25] },
    )
    .toBe(1);
  await expect(page.locator('.vsample')).toHaveCount(1);
  for (let i = 0; i < 18; i++) {
    await scrollToPosition(page, i % 2 ? 100 : 140);
    await page.clock.runFor(230);
  }
  await expect(page.locator('.vsample')).toHaveCount(0);
  await page.clock.runFor(1300);
  await expect(page.locator('.vsample, [data-light-sample]')).toHaveCount(0);
});

test('Train interrupts an untouched or active pass without promoting the ticket', async ({
  page,
}) => {
  await admission(page);
  await page.addInitScript(() => {
    sessionStorage.setItem('first-light.entered', '1');
  });
  await page.goto('./', { waitUntil: 'networkidle' });
  const trigger = page.locator('[aria-controls="train-dialog"] .pane');
  const open = async () => {
    const box = await trigger.boundingBox();
    if (!box) throw Error('Missing pane');
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  };
  const dialog = page.locator('#train-dialog');
  await open();
  await expect(dialog).toHaveClass(/boarding/);
  await expect(dialog.locator('.train-ticket svg')).toHaveCSS('will-change', 'auto');
  await expect(page.locator('.vsample')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).not.toHaveClass(/boarding/);
  await expect(dialog).not.toHaveAttribute('open');
  await page.reload({ waitUntil: 'networkidle' });
  await expect
    .poll(
      async () => {
        await page.clock.runFor(80);
        return page.locator('.vsample').count();
      },
      { intervals: [25] },
    )
    .toBe(1);
  await open();
  await expect(dialog).toHaveClass(/boarding/);
  await expect(page.locator('.vsample')).toHaveCount(0);
  await expect(dialog.locator('.train-ticket svg')).toHaveCSS('will-change', 'auto');
  await page.clock.resume();
  await expect(dialog).not.toHaveClass(/boarding/);
  await page.keyboard.press('Escape');
  await expect(dialog).not.toHaveAttribute('open');
});
