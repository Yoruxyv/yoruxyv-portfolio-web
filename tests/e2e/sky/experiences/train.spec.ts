// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import en from '@/i18n/locales/en/home.json' with { type: 'json' };
import id from '@/i18n/locales/id/home.json' with { type: 'json' };
import zh from '@/i18n/locales/zh/home.json' with { type: 'json' };
import { returningTab, settledPage } from '../../entrance';
import { clickVillageWindow } from '../village/village-window';

const opener = '[aria-controls="train-dialog"]';
const stops = [
  ['Sunny', '晴る', 'CkvWJNt77mU&t=144s', 'ArrowUp', 0.22],
  ['Setting Sun', '斜陽', 'bqigIHMComE&t=61s', 'ArrowRight', 0.5],
  ['Nautilus', 'ノーチラス', 'j83OVgv6woA&t=43s', 'ArrowDown', 0.79],
  ['The First Night', '第一夜', '-R8UiY_44Y0&t=9s', 'Enter', 0],
] as const;
test.use({ hasTouch: true, reducedMotion: 'reduce' });

async function board(page: Page) {
  await page.locator(opener).press('Enter');
  const glass = page.locator('.train-field');
  await expect(glass).toBeVisible();
  return glass;
}

test('the ticket ring keeps all 38 marks and the short gap at the seam', async ({
  page,
}) => {
  await page.goto('./');
  await board(page);
  const stamp = page.locator('.train-ticket svg');
  await expect(stamp).toHaveAttribute('aria-hidden', 'true');
  await expect(stamp.locator('[stroke-dasharray]')).toHaveCount(0);
  // Sample the browser's expansion of the local references. Leave out the
  // wave and rim, which can overlap the ring in the finished illustration.
  const ink = await stamp.evaluate(async (svg) => {
    const ring = svg.cloneNode(true);
    if (!(ring instanceof SVGSVGElement)) throw Error('Missing ticket stamp');
    for (const art of ring.querySelectorAll(':scope > circle, :scope > path'))
      art.remove();
    ring.setAttribute('width', '480');
    ring.setAttribute('height', '480');
    const source = new Blob([new XMLSerializer().serializeToString(ring)], {
      type: 'image/svg+xml',
    });
    const url = URL.createObjectURL(source);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 480;
      const g = canvas.getContext('2d');
      if (!g) throw Error('Missing canvas');
      g.drawImage(image, 0, 0);
      const pixels = g.getImageData(0, 0, 480, 480).data;
      return Array.from({ length: 113 }, (_, i) => {
        const angle = (i + 0.5) / 18;
        const x = Math.floor(240 + 180 * Math.cos(angle));
        const y = Math.floor(240 + 180 * Math.sin(angle));
        return pixels[(y * 480 + x) * 4 + 3];
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  });
  expect(ink).toEqual(Array.from({ length: 113 }, (_, i) => (i % 3 ? 0 : 255)));
});

test('a short mark shares the flock silhouettes and keeps both moving wings', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1120, height: 860 });
  await page.goto('./');
  const glass = await board(page);
  await glass.press('ArrowUp');
  // Reduced motion draws one frame on release. A short mark supplies 56
  // samples, so the flock has 14 birds. Track only explicit paths on the glass.
  const fills = await glass.evaluate((el) => {
    if (!(el instanceof HTMLCanvasElement)) throw Error('Missing glass');
    const context = el.getContext('2d');
    if (!context) throw Error('Missing brush');
    const paths = new Map<Path2D, number>();
    const fill = context.fill.bind(context);
    context.fill = (path?: Path2D | CanvasFillRule, rule?: CanvasFillRule) => {
      if (path instanceof Path2D) {
        paths.set(path, (paths.get(path) ?? 0) + 1);
        fill(path, rule);
      } else fill(path);
    };
    try {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      return [...paths.values()];
    } finally {
      Reflect.deleteProperty(context, 'fill');
    }
  });
  await expect(page.locator('.train-ticket')).toContainText('Sunny');
  expect(fills.filter((count) => count === 14)).toHaveLength(2);
  expect(fills.filter((count) => count === 1)).toHaveLength(28);
});

for (const [path, copy] of [
  ['./', en],
  ['./id/', id],
  ['./zh/', zh],
] as const) {
  test(
    'touch, keys and four localized ticket invitations at ' + path,
    async ({ page }) => {
      const traffic: string[] = [];
      page.on('request', (r) => {
        if (
          /wind\.|-audio\.|environment\.|\.mp3|youtube|spotify|apple\.com|yorushika\.com/.test(
            r.url(),
          )
        )
          traffic.push(r.url());
      });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(path);
      const glass = await board(page),
        card = page.locator('#train-card'),
        ticket = page.locator('.train-ticket'),
        story = page.locator('.train-story em');
      await expect(page.locator('#train-dialog h2')).toHaveText(copy.trainTitle);
      await expect(glass).toHaveAccessibleDescription(copy.trainGuide);
      const heading = await page.locator('.train-heading h2').boundingBox();
      const sound = await page.locator('.train-sound').boundingBox();
      if (!heading || !sound) throw Error('Missing heading or sound control');
      expect(heading.y).toBeGreaterThanOrEqual(sound.y + sound.height);
      await expect(page.locator('.train-motion')).toBeDisabled();
      await expect(ticket).toBeDisabled();
      await page.locator('.train-sound').tap();
      for (const [title, jp, cue, key, y] of stops) {
        if (y) {
          const size = await glass.boundingBox();
          if (!size) throw Error('Missing glass');
          await glass.tap({ position: { x: 80, y: Math.floor(size.height * y) } });
        } else await glass.press('Enter');
        await expect(ticket).toContainText(copy.windListen);
        await expect(ticket).toContainText(title);
        const first = await story.innerText();
        await glass.press(key);
        if (y) await glass.press('Space');
        await expect(ticket).toContainText(title);
        await expect(story).not.toHaveText(first);
        await ticket.tap();
        await expect(card).toHaveAccessibleName(title);
        await expect(card.locator('div[lang=ja]')).toHaveText(jp);
        await expect(card).toContainText('n-buna');
        const moment = card.locator('a').first();
        await expect(moment).toHaveAttribute('title', copy.trainMoment);
        await expect(moment).toHaveAttribute(
          'href',
          'https://www.youtube.com/watch?v=' + cue,
        );
        await expect(
          card.locator('a[rel~="noopener"][rel~="noreferrer"][target="_blank"]'),
        ).toHaveCount(5);
        const urls = await card
          .locator('a')
          .evaluateAll((nodes) => nodes.map((a) => a.getAttribute('href')));
        expect(urls[1]).toMatch(/^https:\/\/yorushika\.com\/lyrics\/detail\/\d+\/$/);
        expect(urls[2]).toMatch(/^https:\/\/open\.spotify\.com\/track\/\w{22}$/);
        expect(urls[3]).toMatch(/^https:\/\/music\.apple\.com\/id\/song\/\d+$/);
        expect(urls[4]).toBe(urls[0]?.split('&')[0]);
        await expect(card.locator('blockquote,audio,iframe,video')).toHaveCount(0);
        await page.keyboard.press('Escape');
        await expect(ticket).toBeFocused();
      }
      if (path === './')
        expect(
          (await new AxeBuilder({ page }).include('#train-dialog').analyze())
            .violations,
        ).toEqual([]);
      await glass.press('Escape');
      await expect(ticket).toBeDisabled();
      await expect(story).toHaveText(copy.trainIntro);
      await glass.press('Escape');
      await expect(page.locator(opener)).toBeFocused();
      await board(page);
      await expect(ticket).toBeDisabled();
      await expect(page.locator('.train-sound')).toHaveAttribute(
        'aria-pressed',
        'false',
      );
      expect(traffic).toEqual([]);
    },
  );
}

test('a cancelled mark, a closed loop and quick changes animate the flock and whale', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const Native = window.Path2D;
    window.Path2D = class extends Native {
      constructor(path?: string | Path2D) {
        super(path);
        if (typeof path !== 'string') return;
        const data = document.documentElement.dataset;
        if (path.startsWith('M-195 -14'))
          data.whale = String(Number(data.whale ?? 0) + 1);
        if (path.startsWith('M.13 0Q-.45')) data.wing = path;
      }
    };
  });
  await page.goto('./');
  await settledPage(page);
  const glass = await board(page),
    ticket = page.locator('.train-ticket');
  await page.locator('.train-sound').click();
  const rect = await glass.boundingBox();
  if (!rect) throw Error('Missing glass');
  const move = (x: number, y: number) =>
    page.mouse.move(rect.x + rect.width * x, rect.y + rect.height * y, { steps: 3 });
  await move(0.32, 0.24);
  await page.mouse.down();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.mouse.up();
  await expect(ticket).toBeDisabled();
  await page.mouse.down();
  await move(0.68, 0.24);
  await move(0.68, 0.7);
  await move(0.32, 0.7);
  await move(0.32, 0.24);
  await page.mouse.up();
  await expect(ticket).toContainText('The First Night');
  for (const key of ['ArrowUp', 'ArrowRight', 'ArrowDown']) {
    await glass.press(key);
    await glass.press('Space');
  }
  await expect(ticket).toContainText('Nautilus');
  const html = page.locator('html');
  // The whale is behind the expanding wipe. Observe the reveal before
  // checking that both animations continue on subsequent frames.
  await page.waitForFunction(
    () => document.documentElement.hasAttribute('data-whale'),
    undefined,
    { polling: 50 },
  );
  const revealed = Number(await html.getAttribute('data-whale'));
  const wing = await html.getAttribute('data-wing');
  expect(wing).toBeTruthy();
  await expect
    .poll(async () => Number(await html.getAttribute('data-whale')), {
      intervals: [50],
    })
    .toBeGreaterThan(revealed + 3);
  await expect(html).not.toHaveAttribute('data-wing', wing ?? '');
  await page.locator('.train-motion').click();
  await expect(page.locator('.train-motion')).toHaveAttribute('aria-pressed', 'false');
  const count = await html.getAttribute('data-whale');
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            resolve();
          }),
        ),
      ),
  );
  expect(await html.getAttribute('data-whale')).toBe(count);
  await page.keyboard.press('Escape');
  await expect(glass).toHaveCount(0);
});

test.describe('Train fragment recovery during the first journey', () => {
  test.use({
    hasTouch: false,
    reducedMotion: 'no-preference',
    viewport: { width: 1440, height: 960 },
  });
  const fragment = '**/train.*.txt';
  const retry = '#train-dialog [data-retry]';

  test.beforeEach(async ({ page }) => {
    await returningTab(page);
    await page.goto('./');
    await settledPage(page);
  });

  test('a reset repeats only the fragment and keeps one flight', async ({ page }) => {
    const assets: string[] = [];
    page.on('request', (r) => {
      if (/\/(train|experience|sound)\.[\w-]{8}\.(js|css)$/.test(r.url()))
        assets.push(r.url());
    });
    let attempts = 0;
    const held = Promise.withResolvers<undefined>();
    await page.route(fragment, async (route) => {
      if (++attempts === 1) {
        await held.promise;
        await route.abort('connectionreset');
      } else await route.continue();
    });
    try {
      await clickVillageWindow(page.locator(opener));
      const light = page.locator('#train-dialog .wisp');
      await expect(light).toHaveCount(1);
      const first = await light.elementHandle();
      held.resolve(undefined);
      await expect.poll(() => attempts).toBe(2);
      expect(await first.evaluate((el) => el.isConnected)).toBe(true);
    } finally {
      held.resolve(undefined);
    }
    await expect(page.locator('.train-field')).toBeVisible();
    await expect(page.locator('#train-progress')).toBeEmpty();
    await expect(page.locator(retry)).toBeHidden();
    await expect(page.locator('[data-train]')).toHaveCount(1);
    expect(attempts).toBe(2);
    expect(assets).toHaveLength(4);
    expect(new Set(assets).size).toBe(4);
  });

  test('a failure after the first flight leaves recovery to the visitor', async ({
    page,
  }) => {
    let attempts = 0;
    const held = Promise.withResolvers<undefined>();
    await page.route(fragment, async (route) => {
      attempts++;
      await held.promise;
      await route.abort('connectionreset');
    });
    try {
      await clickVillageWindow(page.locator(opener));
      await expect.poll(() => attempts).toBe(1);
      const light = page.locator('#train-dialog .wisp');
      await expect(light).toHaveCount(1);
      await expect(light).toHaveCount(0);
      await expect(page.locator('#train-dialog .gold-flight i')).toHaveCount(0);
      await expect(page.locator('#train-dialog .gold-flight .afterglow')).toBeVisible();
    } finally {
      held.resolve(undefined);
    }
    await expect(page.locator(retry)).toBeFocused();
    expect(attempts).toBe(1);
    await expect(page.locator('#train-dialog .gold-flight')).toHaveCount(0);
    await expect(page.locator('[data-train]')).toHaveCount(0);
  });

  test('a stream failure after successful headers can recover once', async ({
    page,
  }) => {
    const attempts = await page.evaluateHandle(() => {
      const request = window.fetch.bind(window);
      const seen: (RequestCache | undefined)[] = [];
      window.fetch = async (input, options) => {
        const response = await request(input, options);
        if (typeof input === 'string' && input.endsWith('.txt')) {
          seen.push(options?.cache);
          if (seen.length === 1) {
            // Model the body-read TypeError from a truncated HTTP response.
            // An errored synthetic stream maps to AbortError in Firefox.
            response.blob = () => Promise.reject(new TypeError('Interrupted body'));
          }
        }
        return response;
      };
      return seen;
    });
    await clickVillageWindow(page.locator(opener));
    await expect(page.locator('.train-field')).toBeVisible();
    await expect(page.locator('#train-progress')).toBeEmpty();
    expect(await attempts.jsonValue()).toEqual([undefined, 'reload']);
    await expect(page.locator('[data-train]')).toHaveCount(1);
    await expect(page.locator(retry)).toBeHidden();
  });

  test('a corrupt recovery cannot mount and Retry requests fresh verified bytes', async ({
    page,
  }) => {
    const calls = await page.evaluateHandle(() => {
      const request = window.fetch.bind(window);
      const seen: (RequestCache | undefined)[] = [];
      window.fetch = (input, options) => {
        if (typeof input === 'string' && input.endsWith('.txt'))
          seen.push(options?.cache);
        return request(input, options);
      };
      return seen;
    });
    await page.route(fragment, (route) =>
      route.fulfill({
        body: '<div id="untrusted"></div>',
        contentType: 'text/plain',
      }),
    );
    await clickVillageWindow(page.locator(opener));
    await expect(page.locator(retry)).toBeFocused();
    await expect(
      page.locator('#untrusted,[data-train],.gold-flight .wisp'),
    ).toHaveCount(0);
    expect(await calls.jsonValue()).toEqual([undefined, 'reload']);
    await page.unroute(fragment);
    await page.locator(retry).press('Enter');
    await expect(page.locator('.train-field')).toBeVisible();
    expect(await calls.jsonValue()).toEqual([undefined, 'reload', 'reload']);
    await expect(page.locator('[data-train]')).toHaveCount(1);
  });

  test('closing during recovery retires the second transfer before reopening', async ({
    page,
  }) => {
    let attempts = 0;
    const held = Promise.withResolvers<undefined>();
    await page.route(fragment, async (route) => {
      if (++attempts === 1) return route.abort('connectionreset');
      if (attempts === 2) await held.promise;
      await route.continue();
    });
    try {
      await clickVillageWindow(page.locator(opener));
      await expect.poll(() => attempts).toBe(2);
      await page.keyboard.press('Escape');
      await expect(page.locator(opener)).toBeFocused();
      await board(page);
    } finally {
      held.resolve(undefined);
    }
    await expect(page.locator('#train-progress')).toBeEmpty();
    await expect(page.locator('[data-train]')).toHaveCount(1);
    await expect(page.locator(retry)).toBeHidden();
    expect(attempts).toBe(3);
  });
});

test('bad scene integrity, retry and dismissal during loading do not retain a stale visit', async ({
  page,
}) => {
  const scene = '**/train.*.txt';
  await page.goto('./');
  await page.route(
    scene,
    (r) => r.fulfill({ body: '<p>corrupt scene</p>', contentType: 'text/plain' }),
    { times: 1 },
  );
  await page.locator(opener).press('Enter');
  const retry = page.locator('#train-dialog [data-retry]');
  await expect(retry).toBeFocused();
  await expect(page.locator('[data-train]')).toHaveCount(0);
  const held = Promise.withResolvers<undefined>();
  await page.route(
    scene,
    async (r) => {
      await held.promise;
      await r.continue();
    },
    { times: 1 },
  );
  try {
    const request = page.waitForRequest(scene);
    await retry.click();
    await request;
    await page.keyboard.press('Escape');
    await expect(page.locator(opener)).toBeFocused();
  } finally {
    held.resolve(undefined);
  }
  await board(page);
  await expect(page.locator('[data-train]')).toHaveCount(1);
});

test('a dismissed loading scene restores lost focus but respects a newer target', async ({
  page,
}) => {
  const held = Promise.withResolvers<undefined>();
  await page.route('**/train.*.txt', async (route) => {
    await held.promise;
    await route.continue();
  });
  try {
    await page.goto('./');
    const trigger = page.locator(opener);
    for (const moveFocus of [false, true]) {
      await trigger.press('Enter');
      await expect(page.locator('#train-progress')).toHaveText(/\S/);
      await trigger.evaluate(async (button, move) => {
        const dialog = document.querySelector<HTMLDialogElement>('#train-dialog');
        if (!dialog?.open) throw Error('Expected an open Train dialog');
        const closed = new Promise<void>((resolve) => {
          dialog.addEventListener(
            'close',
            () => {
              resolve();
            },
            { once: true },
          );
        });
        dialog.close();
        // Reproduce WebKit losing native focus before the queued close event.
        button.blur();
        if (move) document.getElementById('listen')?.focus();
        await closed;
      }, moveFocus);
      await expect(moveFocus ? page.locator('#listen') : trigger).toBeFocused();
    }
  } finally {
    held.resolve(undefined);
  }
});

test('failed rail, changing weather, interruption and shared mute stay isolated from Wind', async ({
  page,
}) => {
  const audio: string[] = [];
  page.on('request', (r) => {
    if (/-audio\.|environment\.|\.mp3/.test(r.url()))
      audio.push(new URL(r.url()).pathname.split('/').at(-1)?.split('.')[0] ?? '');
  });
  await page.route('**/rail.*.mp3', (r) => r.abort());
  const supported = await page.evaluate(() => typeof AudioContext === 'function');
  if (supported)
    await page.addInitScript(() => {
      window.AudioContext = class extends window.AudioContext {
        constructor(options?: AudioContextOptions) {
          super(options);
          this.addEventListener('statechange', () => {
            document.documentElement.dataset.audio = this.state;
          });
        }
      };
    });
  await page.goto('./');
  const glass = await board(page),
    toggle = page.locator('.train-sound');
  expect(audio).toEqual([]);
  await page.locator('.train-hear').click();
  if (supported) {
    const html = page.locator('html');
    await expect.poll(() => audio).toContain('pane');
    await expect(html).toHaveAttribute('data-audio', 'running');
    await glass.press('ArrowDown');
    await glass.press('Space');
    await expect.poll(() => audio).toContain('tide');
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })),
    );
    await expect(html).toHaveAttribute('data-audio', 'closed');
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
    );
    await glass.press('Enter');
    await expect.poll(() => audio).toContain('bugs');
    await page.locator('.train-ticket').click();
    await expect(html).toHaveAttribute('data-audio', 'closed');
    await page.keyboard.press('Escape');
    await toggle.click();
    expect(new Set(audio)).toEqual(
      new Set(['train-audio', 'environment', 'rail', 'pane', 'surf', 'tide', 'bugs']),
    );
  } else {
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await glass.press('Enter');
    await expect(page.locator('.train-ticket')).toContainText('The First Night');
    return;
  }
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Escape');
  await page.locator('[aria-controls="wind-dialog"]').press('Enter');
  await expect(page.locator('.wind-sound')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('.wind-field button').first().press('Enter');
  expect(audio).not.toContain('wind-audio');
});

test.describe('Train backing stores', () => {
  test.use({ viewport: { width: 800, height: 1440 }, deviceScaleFactor: 2 });

  for (const reducedMotion of ['reduce', 'no-preference'] as const)
    test(`Train tracks replaced backgrounds through a captured stroke (${reducedMotion})`, async ({
      page,
    }) => {
      await returningTab(page);
      await page.emulateMedia({ reducedMotion });
      await page.goto('./');
      const glass = await board(page);
      await page.locator('.train-sound').click();
      const hero = page.locator('#living-painting');
      const size = () => glass.evaluate((canvas: HTMLCanvasElement) => canvas.width);
      const total = () =>
        page
          .locator('#living-painting, #portfolio-night-canvas, #train-dialog canvas')
          .evaluateAll((nodes) =>
            nodes.reduce(
              (sum, node) =>
                sum +
                (node instanceof HTMLCanvasElement ? node.width * node.height : 0),
              0,
            ),
          );
      await page
        .locator('#portfolio-night-canvas')
        .evaluate((node: HTMLCanvasElement) => {
          node.width = 894;
          node.height = 2683;
        });
      const small = (node: HTMLCanvasElement) => {
        node.width = 640;
        node.height = 511;
      };
      const grow = (node: HTMLCanvasElement) => {
        node.width = 1035;
        node.height = 826;
      };
      await hero.evaluate(small);
      const original = await size();
      const bounds = await glass.boundingBox();
      if (!bounds) throw Error('Missing glass');
      await glass.evaluate((node) => {
        node.addEventListener('gotpointercapture', (event) => {
          if (event instanceof PointerEvent)
            node.setAttribute('data-pointer', String(event.pointerId));
        });
      });
      const move = (x: number, y: number) =>
        page.mouse.move(bounds.x + x * bounds.width, bounds.y + y * bounds.height);
      await move(0.24, 0.22);
      await page.mouse.down();
      await move(0.55, 0.45);
      await hero.evaluate((node) => {
        const next = document.createElement('canvas');
        next.id = node.id;
        next.width = 1035;
        next.height = 826;
        node.replaceWith(next);
      });
      await expect.poll(total).toBeLessThanOrEqual(4_000_000);
      const constrained = await size();
      expect(constrained).toBeLessThan(original);
      await hero.evaluate(small);
      await expect.poll(size).toBe(original);
      await hero.evaluate(grow);
      await expect.poll(size).toBe(constrained);
      const writes = await glass.evaluate(async (node) => {
        const changes = new MutationObserver(() => {
          count++;
        });
        let count = 0;
        changes.observe(node, { attributeFilter: ['width', 'height'] });
        const canvas = document.querySelector<HTMLCanvasElement>('#living-painting');
        if (!canvas) throw Error('Missing painting');
        canvas.setAttribute('width', String(canvas.width));
        await new Promise(requestAnimationFrame);
        changes.disconnect();
        return count;
      });
      expect(writes).toBe(0);
      expect(await glass.boundingBox()).toEqual(bounds);
      expect(
        await glass.evaluate((node) =>
          node.hasPointerCapture(Number(node.getAttribute('data-pointer'))),
        ),
      ).toBe(true);
      await move(0.76, 0.78);
      await page.mouse.up();
      await expect(page.locator('.train-ticket')).toContainText('Sunny');
      await page.setViewportSize({ width: 801, height: 1440 });
      await expect.poll(size).toBeGreaterThan(constrained);
      await expect.poll(total).toBeLessThanOrEqual(6_000_000);
      await expect(page.locator('.train-ticket')).toContainText('Sunny');
      const prior = await glass.elementHandle();
      await page.locator('#train-dialog > [data-dismiss]').click();
      await expect(glass).toHaveCount(0);
      await hero.evaluate(small);
      expect(
        await prior.evaluate((node) => node instanceof HTMLCanvasElement && node.width),
      ).toBe(1);
      await board(page);
      await expect(page.locator('.train-ticket')).toBeDisabled();
      await expect.poll(total).toBeLessThanOrEqual(6_000_000);
    });
});
