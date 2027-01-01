// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, test, type Page } from '@playwright/test';

const stage = /\/_astro\/stage\.[\w-]+\.js$/;

async function start(page: Page) {
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () => performance.getEntriesByName('first-light-start').length === 1,
  );
  return page.getByRole('dialog', { name: /First Light.*Escape/ });
}

async function unlocked(page: Page) {
  await expect(
    page.locator('#first-light,html.first-light-lock,html.first-light-gutter'),
  ).toHaveCount(0, { timeout: 6500 });
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.locator('.site')).toHaveJSProperty('inert', false);
  await expect(page.locator('.site')).toHaveCSS('visibility', 'visible');
  await expect(page.locator('#site-header')).toHaveCSS('visibility', 'visible');
  await expect(page.locator('.painting-map')).toHaveCSS('visibility', 'visible');
}

async function released(page: Page, reason: RegExp) {
  await unlocked(page);
  const ends = await page.evaluate(() =>
    performance
      .getEntriesByName('first-light-end')
      .map((entry) =>
        entry instanceof PerformanceMark && typeof entry.detail === 'string'
          ? entry.detail
          : '',
      ),
  );
  expect(ends).toHaveLength(1);
  expect(ends[0]).toMatch(reason);
}

async function neverStarted(page: Page) {
  expect(
    await page.evaluate(() => performance.getEntriesByName('first-light-start').length),
  ).toBe(0);
}

test('the page keeps its layout and resumes painting behind the opaque sky', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const watch = new MutationObserver(() => {
      const portal = document.getElementById('first-light');
      const site = document.querySelector('.site');
      const surface = document.querySelector('.painting-surface');
      if (!portal || !site || !surface) return;
      watch.disconnect();
      const sample = () => {
        const { width, height } = surface.getBoundingClientRect();
        return { width, height, visible: getComputedStyle(site).visibility };
      };
      const before = sample();
      const map = document.querySelector('.painting-map');
      const header = document.querySelector('#site-header');
      if (!map || !header) throw Error('Missing map or header');
      const bounds = map.getBoundingClientRect();
      const showHeader = new MutationObserver(() => {
        showHeader.disconnect();
        const sky = portal.shadowRoot?.querySelector('canvas');
        performance.mark('covered-header-check', {
          detail: {
            header: getComputedStyle(header).visibility,
            map: getComputedStyle(map).visibility,
            opaque: sky && getComputedStyle(sky).opacity === '1',
            inert: document.querySelector<HTMLElement>('.site')?.inert,
          },
        });
      });
      showHeader.observe(portal, { attributeFilter: ['data-header'] });
      const showMap = new MutationObserver(() => {
        showMap.disconnect();
        const sky = portal.shadowRoot?.querySelector('canvas');
        const current = map.getBoundingClientRect();
        performance.mark('covered-map-check', {
          detail: {
            site: sample().visible,
            map: getComputedStyle(map).visibility,
            headerGated:
              portal.hasAttribute('data-header') ||
              getComputedStyle(header).visibility === 'hidden',
            sameSize:
              current.width > 0 &&
              current.height > 0 &&
              current.width === bounds.width &&
              current.height === bounds.height,
            opaque: sky && getComputedStyle(sky).opacity === '1',
            inert: document.querySelector<HTMLElement>('.site')?.inert,
          },
        });
      });
      showMap.observe(portal, { attributeFilter: ['data-map'] });
      const restore = new MutationObserver(() => {
        restore.disconnect();
        const sky = portal.shadowRoot?.querySelector('canvas');
        const after = sample();
        performance.mark('covered-page-check', {
          detail: {
            before: before.visible,
            after: after.visible,
            mapGated:
              portal.hasAttribute('data-map') ||
              getComputedStyle(map).visibility === 'hidden',
            headerGated:
              portal.hasAttribute('data-header') ||
              getComputedStyle(header).visibility === 'hidden',
            sized: before.width > 0 && before.height > 0,
            sameSize: before.width === after.width && before.height === after.height,
            opaque: sky && getComputedStyle(sky).opacity === '1',
            inert: document.querySelector<HTMLElement>('.site')?.inert,
          },
        });
      });
      restore.observe(portal, { attributeFilter: ['data-backdrop'] });
    });
    watch.observe(document, { subtree: true, childList: true });
  });
  await start(page);
  await page.waitForFunction(
    () => performance.getEntriesByName('covered-page-check').length,
  );
  const result = await page.evaluate((): unknown => {
    const sample = performance.getEntriesByName('covered-page-check')[0];
    if (!(sample instanceof PerformanceMark)) throw Error('Missing paint transition');
    return sample.detail;
  });
  expect(result).toEqual({
    before: 'hidden',
    after: 'visible',
    mapGated: true,
    headerGated: true,
    sized: true,
    sameSize: true,
    opaque: true,
    inert: true,
  });
  await page.waitForFunction(
    () => performance.getEntriesByName('covered-map-check').length,
  );
  const restored = await page.evaluate((): unknown => {
    const sample = performance.getEntriesByName('covered-map-check')[0];
    if (!(sample instanceof PerformanceMark)) throw Error('Missing map transition');
    return sample.detail;
  });
  expect(restored).toEqual({
    site: 'visible',
    map: 'visible',
    headerGated: true,
    sameSize: true,
    opaque: true,
    inert: true,
  });
  await released(page, /^complete$/);

  expect(
    await page.evaluate((): unknown => {
      const mark = performance.getEntriesByName('covered-header-check')[0];
      if (!(mark instanceof PerformanceMark)) throw Error('Missing header transition');
      return mark.detail;
    }),
  ).toEqual({ header: 'visible', map: 'visible', opaque: true, inert: true });
});

test('a missed lift keeps the sky opaque until the covered paints resume', async ({
  page,
}) => {
  await page.addInitScript(() => {
    // Blink can snap a current-frame start to the timeline, but stores the
    // same timestamp differently on a later frame. Read an effect-free clock
    // on each assignment frame so both comparisons stay exact.
    const nativeStart = (time: number) => {
      const clock = new Animation();
      clock.startTime = time;
      const start = clock.startTime;
      clock.cancel();
      return start;
    };
    const sample = (layer: Animation | undefined, expected: CSSNumberish | null) => ({
      expected,
      start: layer?.startTime,
      current: layer?.currentTime,
      rate: layer?.playbackRate,
      state: layer?.playState,
      pending: layer?.pending,
      attached: layer?.timeline === document.timeline,
    });
    const aligned = (clock: ReturnType<typeof sample>) =>
      typeof clock.start === 'number' &&
      clock.start === clock.expected &&
      typeof clock.current === 'number' &&
      clock.rate === 1 &&
      clock.state === 'running' &&
      !clock.pending &&
      clock.attached;

    let first: { time: number; start: CSSNumberish | null } | undefined;
    // Miss all three cues and the 990.08 ms fade boundary. Leave the native
    // animation timeline running, as it would during a gap between callbacks.
    const frame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) =>
      frame(function deliver(time) {
        const start = performance.getEntriesByName('first-light-start')[0];
        if (start && time - start.startTime < 1200) {
          frame(deliver);
          return;
        }
        if (start) window.requestAnimationFrame = frame;
        callback(time);
        if (!start && performance.getEntriesByName('first-light-start').length)
          first = { time, start: nativeStart(time) };
      });
    const watch = new MutationObserver(([change]) => {
      const host = change?.target;
      if (!(host instanceof HTMLElement) || host.id !== 'first-light') return;
      watch.disconnect();
      const sky = host.shadowRoot?.querySelector('canvas');
      const veil = host.shadowRoot?.querySelector('.veil')?.getAnimations()[0];
      if (!sky || !veil || !first)
        throw Error('Missing entrance layers or first frame');
      const { time, start } = first;
      const held = sky.getAnimations()[0];
      performance.mark('missed-lift', {
        detail: {
          pastFade: Number(veil.currentTime) > 990.08,
          opacity: getComputedStyle(sky).opacity,
          held: held?.playState === 'paused' && held.currentTime === 0,
          restored:
            host.hasAttribute('data-backdrop') && host.hasAttribute('data-header'),
        },
      });
      frame((resumed) => {
        const [fade, extra] = sky.getAnimations();
        const veilClock = sample(veil, start);
        const skyClock = sample(fade, nativeStart(time));
        const sameFade = !!held && fade === held && !extra;
        const synchronized = sameFade && aligned(veilClock) && aligned(skyClock);
        const opacity = getComputedStyle(sky).opacity;
        const fading = Number(opacity) < 1;
        performance.mark('resumed-fade', {
          detail: {
            synchronized,
            fading,
            ...(!(synchronized && fading) && {
              time,
              resumed,
              timeline: document.timeline.currentTime,
              veilClock,
              skyClock,
              sameFade,
              opacity,
              delta:
                typeof skyClock.start === 'number' &&
                typeof veilClock.start === 'number'
                  ? skyClock.start - veilClock.start
                  : null,
            }),
          },
        });
      });
    });
    watch.observe(document, { subtree: true, attributeFilter: ['data-map'] });
  });
  await start(page);
  await released(page, /^complete$/);
  const marks = await page.evaluate(() =>
    ['missed-lift', 'resumed-fade'].map((name): unknown => {
      const mark = performance.getEntriesByName(name)[0];
      if (!(mark instanceof PerformanceMark)) throw Error('Missing ' + name);
      return mark.detail;
    }),
  );
  expect(marks).toEqual([
    { pastFade: true, opacity: '1', held: true, restored: true },
    { synchronized: true, fading: true },
  ]);
});

test('the first painted sky runs on a 3640 ms clock and releases both surfaces', async ({
  page,
}) => {
  const portal = await start(page);
  const paint = await portal.evaluateHandle((node) => {
    const [sky, light] = node.shadowRoot?.querySelectorAll('canvas') ?? [];
    const animation = sky?.getAnimations()[0];
    if (!sky || !light || !animation?.effect) throw Error('Missing entrance layers');
    const pixel = sky.getContext('2d')?.getImageData(0, 0, 1, 1);
    return {
      painted: (pixel?.data[2] ?? 0) > 0 && light.width > 0 && light.height > 0,
      duration: animation.effect.getTiming().duration,
      rate: animation.playbackRate,
      sizes: () => [sky.width, sky.height, light.width, light.height],
    };
  });
  try {
    expect(
      await paint.evaluate(({ painted, duration, rate }) => [painted, duration, rate]),
    ).toEqual([true, 3640, 1]);
    await released(page, /^complete$/);
    expect(await paint.evaluate((sample) => sample.sizes())).toEqual([0, 0, 0, 0]);
    await expect(page.locator('.vsample[data-light-sample]')).toHaveCount(0);
  } finally {
    await paint.dispose();
  }
});

test('Escape restores owned inert state, keyboard and scrolling for this tab', async ({
  page,
}) => {
  const portal = await start(page);
  await expect(portal).toBeFocused();
  await expect(portal).toHaveAttribute('aria-modal', 'true');
  await expect(portal).toHaveAttribute('aria-keyshortcuts', 'Escape');
  await expect(portal.getByRole('button')).toHaveCount(0);
  await expect(page.locator('html.first-light-lock')).toHaveCSS('overflow-y', 'hidden');
  await expect(page.locator('.site')).toHaveJSProperty('inert', true);
  await page.evaluate(() => {
    for (const id of ['late', 'already-inert']) {
      const node = document.createElement('button');
      node.id = id;
      node.inert = id === 'already-inert';
      document.body.append(node);
    }
  });
  await expect(page.locator('#late')).toHaveJSProperty('inert', true);
  await page.mouse.click(60, 42);
  await page.mouse.wheel(0, 320);
  await page.keyboard.press('PageDown');
  await page.keyboard.press('Tab');
  await expect(portal).toBeFocused();
  expect(await page.evaluate(() => [scrollY, location.hash])).toEqual([0, '']);
  await page.keyboard.press('Escape');
  await released(page, /^escape$/);
  await expect(page.locator('#late')).toHaveJSProperty('inert', false);
  await expect(page.locator('#already-inert')).toHaveJSProperty('inert', true);
  await page.locator('.skip-link').focus();
  await expect(page.locator('.skip-link')).toBeFocused();
  await page.mouse.wheel(0, 320);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  expect(await page.evaluate(() => sessionStorage.getItem('first-light.entered'))).toBe(
    '1',
  );
  await page.goto('./');
  await unlocked(page);
  await neverStarted(page);
});

test('refresh, language navigation and a new tab skip until a week has elapsed', async ({
  page,
  context,
}) => {
  await start(page);
  await page.keyboard.press('Escape');
  await released(page, /^escape$/);

  const requests: string[] = [];
  page.on('request', (request) => {
    if (stage.test(request.url())) requests.push(request.url());
  });
  await page.reload();
  await unlocked(page);
  await neverStarted(page);
  await page.goto('./id/');
  await unlocked(page);
  await neverStarted(page);
  expect(requests).toEqual([]);

  const saved = await page.evaluate(() => localStorage.getItem('first-light.played'));
  expect(saved).toMatch(/^\d{13}$/);
  const returning = await context.newPage();
  const loads: string[] = [];
  returning.on('request', (request) => {
    if (stage.test(request.url())) loads.push(request.url());
  });
  await returning.goto('./');
  await unlocked(returning);
  await neverStarted(returning);
  expect(loads).toEqual([]);
  expect(
    await returning.evaluate(() => localStorage.getItem('first-light.played')),
  ).toBe(saved);
  await returning.close();
  await page.evaluate(() => {
    localStorage.setItem('first-light.played', String(Date.now() - 604800000));
  });
  const independent = await context.newPage();
  await start(independent);
  await expect(independent.locator('#first-light')).toBeFocused();
  await independent.keyboard.press('Escape');
  await released(independent, /^escape$/);
  expect(
    await independent.evaluate(() => sessionStorage.getItem('first-light.entered')),
  ).toBe('1');
});

test('a blocked stage releases the gate without a first animation frame', async ({
  page,
}) => {
  await page.route(stage, (route) => route.abort());
  await page.goto('./');
  await released(page, /^initialization$/);
  expect(
    await page.evaluate(() => localStorage.getItem('first-light.played')),
  ).toBeNull();
  await neverStarted(page);
});

test('the independent timeout releases a stalled import and rejects a late mount', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  const held = Promise.withResolvers<undefined>();
  await page.route(stage, async (route) => {
    await held.promise;
    await route.continue();
  });
  try {
    await page.goto('./', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#first-light')).toBeFocused();
    const bottom = await page
      .locator('#top')
      .evaluate((node) => node.getBoundingClientRect().bottom);
    await page.mouse.click(24, Math.min(955, bottom + 24));
    await expect(page.locator('#portfolio-night')).toHaveAttribute(
      'data-launch-count',
      '0',
    );
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await released(page, /^timeout$/);
    const loaded = page.waitForResponse(stage);
    held.resolve(undefined);
    const response = await loaded;
    expect(response.ok()).toBe(true);
    expect(await response.finished()).toBeNull();
    await page.waitForLoadState('load');
    await page.keyboard.press('Tab');
    await released(page, /^timeout$/);
    await neverStarted(page);
  } finally {
    held.resolve(undefined);
  }
});

for (const mode of ['reduced motion', 'forced colors', 'fragment', 'denied storage']) {
  test(mode + ' bypasses the film without requesting the stage', async ({ page }) => {
    if (mode === 'reduced motion') await page.emulateMedia({ reducedMotion: 'reduce' });
    if (mode === 'forced colors') {
      await page.emulateMedia({ forcedColors: 'active' });
      test.skip(
        !(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)),
        'Forced colors unavailable',
      );
    }
    if (mode === 'denied storage')
      await page.addInitScript(() => {
        for (const name of ['sessionStorage', 'localStorage'])
          Object.defineProperty(window, name, {
            get() {
              throw new DOMException('Storage disabled', 'SecurityError');
            },
          });
      });
    const requests: string[] = [];
    page.on('request', (request) => {
      if (stage.test(request.url())) requests.push(request.url());
    });
    await page.goto(mode === 'fragment' ? './#projects' : './');
    await unlocked(page);
    await neverStarted(page);
    expect(requests).toEqual([]);
    if (mode !== 'denied storage')
      expect(
        await page.evaluate(() => localStorage.getItem('first-light.played')),
      ).toBeNull();
    if (mode !== 'denied storage')
      expect(
        await page.evaluate(() => sessionStorage.getItem('first-light.entered')),
      ).toBe('1');
  });
}

test('a live reduced-motion preference releases the entrance immediately', async ({
  page,
}) => {
  await start(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await released(page, /^preference$/);
  await expect(page.locator('#motion-toggle')).toBeDisabled();
});

test('an in-page jump cancels the entrance and preserves the destination', async ({
  page,
}) => {
  await start(page);
  await page.evaluate(() => {
    location.hash = 'projects';
  });
  await released(page, /^(hashchange|popstate)$/);
  await expect(page).toHaveURL(/#projects$/);
  await expect(page.locator('#projects')).toBeInViewport();
});

test.describe('touch entrance', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
  test('a tap stays on the cover while the zoom gestures stay available', async ({
    page,
  }) => {
    const portal = await start(page);
    await page.touchscreen.tap(40, 40);
    await expect(portal).toBeFocused();
    // Check cancellation policy without changing system/browser zoom.
    const policy = await portal.evaluate((node) => {
      const move = (count: number) => {
        const event = new Event('touchmove', { bubbles: true, cancelable: true });
        Object.defineProperty(event, 'touches', { value: { length: count } });
        return node.dispatchEvent(event);
      };
      const wheel = (ctrlKey: boolean) =>
        node.dispatchEvent(
          new WheelEvent('wheel', { ctrlKey, bubbles: true, cancelable: true }),
        );
      return [move(1), move(2), wheel(false), wheel(true)];
    });
    expect(policy).toEqual([false, true, false, true]);
    await page.keyboard.press('Escape');
    await released(page, /^escape$/);
  });
});

const played = 'first-light.played';
const today = 1800000000000;
for (const [label, raw, expected] of [
  ['one millisecond remaining', String(today - 604799999), false],
  ['exact expiry', String(today - 604800000), true],
  ['clock moved backwards', String(today + 1), true],
  ['malformed', '1.800e12', true],
  ['leading whitespace', ' 1800000000000', true],
] as const) {
  test('independent tab with ' + label, async ({ page }) => {
    await page.addInitScript(
      ({ key, value, now }) => {
        Date.now = () => now;
        localStorage.setItem(key, value);
        localStorage.setItem('unrelated', 'intact');
      },
      { key: played, value: raw, now: today },
    );
    if (expected) {
      await start(page);
      await page.keyboard.press('Escape');
      await released(page, /^escape$/);
    } else {
      await page.goto('./');
      await unlocked(page);
      await neverStarted(page);
    }
    expect(
      await page.evaluate(
        (key) => [localStorage.getItem(key), localStorage.getItem('unrelated')],
        played,
      ),
    ).toEqual([expected ? String(today) : raw, 'intact']);
  });
}

for (const fault of ['read', 'write', 'session'] as const) {
  test(
    'playback survives denied ' + fault + ' with the other store',
    async ({ page }) => {
      await page.addInitScript(
        ({ kind, key }) => {
          if (kind === 'session') {
            Object.defineProperty(window, 'sessionStorage', {
              get() {
                throw new DOMException('Blocked', 'SecurityError');
              },
            });
          } else if (kind === 'read') {
            Object.defineProperty(window, 'localStorage', {
              get() {
                throw new DOMException('Blocked', 'SecurityError');
              },
            });
          } else {
            const put = localStorage.setItem.bind(localStorage);
            const putTab = sessionStorage.setItem.bind(sessionStorage);
            Storage.prototype.setItem = function (k: string, v: string) {
              if (k === key) throw new DOMException('Full', 'QuotaExceededError');
              (this === localStorage ? put : putTab)(k, v);
            };
          }
        },
        { kind: fault, key: played },
      );
      await start(page);
      await page.keyboard.press('Escape');
      await released(page, /^escape$/);
      if (fault === 'session')
        expect(await page.evaluate((key) => localStorage.getItem(key), played)).toMatch(
          /^\d{13}$/,
        );
      else
        expect(
          await page.evaluate(() => sessionStorage.getItem('first-light.entered')),
        ).toBe('1');
      await page.goto('./id/');
      await unlocked(page);
      await neverStarted(page);
    },
  );
}

test('rechecks a competing playback before the first tick', async ({ page }) => {
  const held = Promise.withResolvers<undefined>();
  await page.route(stage, async (route) => {
    await held.promise;
    await route.continue();
  });
  try {
    await page.goto('./', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#first-light')).toHaveCount(1);
    const recent = await page.evaluate((key) => {
      const value = String(Date.now() - 5000);
      localStorage.setItem(key, value);
      return value;
    }, played);
    held.resolve(undefined);
    await released(page, /^bypass$/);
    await neverStarted(page);
    expect(await page.evaluate((key) => localStorage.getItem(key), played)).toBe(
      recent,
    );
  } finally {
    held.resolve(undefined);
  }
});

test('Escape before the stage arrives consumes the week without starting late', async ({
  page,
}) => {
  const held = Promise.withResolvers<undefined>();
  await page.route(stage, async (route) => {
    await held.promise;
    await route.continue();
  });
  try {
    await page.goto('./', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#first-light')).toBeFocused();
    await page.keyboard.press('Escape');
    await released(page, /^escape$/);
    expect(await page.evaluate((key) => localStorage.getItem(key), played)).toMatch(
      /^\d{13}$/,
    );
    const response = page.waitForResponse(stage);
    held.resolve(undefined);
    await response;
    await neverStarted(page);
  } finally {
    held.resolve(undefined);
  }
});

test('a quota failure in both stores releases the lock without starting', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const put = localStorage.setItem.bind(localStorage);
    const putTab = sessionStorage.setItem.bind(sessionStorage);
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === 'first-light.entered' || key === 'first-light.played')
        throw new DOMException('Full', 'QuotaExceededError');
      (this === localStorage ? put : putTab)(key, value);
    };
  });
  await page.goto('./');
  await released(page, /^bypass$/);
  await neverStarted(page);
  expect(await page.evaluate((key) => localStorage.getItem(key), played)).toBeNull();
  await page.locator('.skip-link').focus();
  await expect(page.locator('.skip-link')).toBeFocused();
});

test('a first deep link consumes only this tab’s opportunity', async ({
  page,
  context,
}) => {
  await page.goto('./#projects');
  await unlocked(page);
  await neverStarted(page);
  expect(await page.evaluate((key) => localStorage.getItem(key), played)).toBeNull();
  await page.goto('./id/');
  await unlocked(page);
  await neverStarted(page);
  const next = await context.newPage();
  await start(next);
  await next.keyboard.press('Escape');
  await released(next, /^escape$/);
  expect(await page.evaluate((key) => localStorage.getItem(key), played)).toMatch(
    /^\d{13}$/,
  );
  await next.close();
});
