// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { returningTab, settledPage } from '../../entrance';
import { expect, test } from '@playwright/test';
import { clickVillageWindow } from './village-window';

test('each language ships the ordered village shells and their window controls', async ({
  page,
}) => {
  for (const path of ['./', 'id/', 'zh/']) {
    await page.goto(path);
    const shells = page.locator('dialog[data-scene]');
    const ids = await shells.evaluateAll((dialogs) =>
      dialogs.map((dialog) => dialog.id),
    );
    expect(ids).toEqual([
      'nursery-dialog',
      'visitor-dialog',
      'moonkeeper-dialog',
      'wind-dialog',
      'train-dialog',
      'atlas-dialog',
    ]);
    for (const id of ids) {
      await expect(page.locator(`[aria-controls="${id}"]`)).toHaveCount(1);
      const dialog = page.locator('#' + id);
      const status = id.replace(/-dialog$/, '-progress');
      await expect(dialog).toHaveAttribute('aria-describedby', status);
      // The loader reads these two direct children by position.
      const children = dialog.locator(':scope > *');
      await expect(children.nth(1)).toHaveAttribute('id', status);
      await expect(children.nth(1)).toHaveRole('status');
      await expect(children.nth(1)).toHaveAttribute('data-loading', /\S/);
      await expect(children.nth(1)).toHaveAttribute('data-error', /\S/);
      await expect(children.nth(2)).toHaveAttribute('data-retry', '');
      await expect(children.nth(2)).toHaveText(/\S/);
    }
  }
});

for (const name of ['train', 'wind', 'moonkeeper']) {
  test(name + ' starts independent resources only on activation', async ({ page }) => {
    const gate = Promise.withResolvers<undefined>();
    const requests: string[] = [];
    page.on('request', (r) => {
      const file = r.url().split('/').at(-1) ?? '';
      if (
        /^(?:train|wind|moonkeeper|sound|environment)[.-]/.test(file) ||
        file.endsWith('.mp3')
      ) {
        requests.push(file.replace(/\.[^.]+\./, '.'));
      }
    });
    await page.route('**/' + name + '.*.js', async (route) => {
      await gate.promise;
      await route.continue();
    });
    // Enter must precede the optional Train preflight even on a busy runner.
    if (name === 'train') {
      await page.clock.install({ time: new Date(0) });
      await page.clock.pauseAt(new Date(60_000));
    }
    await returningTab(page);
    await page.goto('./', { waitUntil: 'networkidle' });
    const button = page.locator('[aria-controls="' + name + '-dialog"]');
    await button.focus();
    const box = await button.boundingBox();
    if (!box) throw Error('Missing village window');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(
      page.locator('[aria-controls="' + name + '-dialog"]:hover'),
    ).toBeVisible();
    expect(requests).toEqual([]);
    const expected = [name + '.js', name + '.css', name + '.txt'];
    if (name !== 'train') expected.push(name + '.webp');
    if (name !== 'moonkeeper') expected.push('sound.js');
    try {
      await button.press('Enter');
      if (name === 'train') await page.clock.resume();
      await expect.poll(() => [...requests].sort()).toEqual(expected.sort());
      await expect(page.locator('#' + name + '-progress')).toHaveText(/\S/);
    } finally {
      gate.resolve(undefined);
    }
    const field = page.locator('.' + name + '-field');
    await expect(field).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(field).toHaveCount(0);
    await button.press('Enter');
    await expect(field).toBeVisible();
    expect(requests.sort()).toEqual(expected);
  });
}

test('still scenes paint once on mount and redraw after a real resize', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.evaluate(() => {
    const proto = CanvasRenderingContext2D.prototype;
    // Count the start of a frame without depending on the number of
    // particles, bells or water reflections in the approved artwork.
    for (const method of ['setTransform', 'clearRect'] as const) {
      const original: unknown = Object.getOwnPropertyDescriptor(proto, method)?.value;
      if (typeof original !== 'function') throw Error('Canvas method missing');
      Object.defineProperty(proto, method, {
        configurable: true,
        value(this: CanvasRenderingContext2D, ...args: unknown[]) {
          const selector =
            method === 'clearRect'
              ? '.nursery-field canvas'
              : '[data-wind] > canvas, canvas.moonkeeper-field';
          const canvas = this.canvas;
          if (canvas.matches(selector))
            canvas.dataset.paints = String(Number(canvas.dataset.paints ?? 0) + 1);
          Reflect.apply(original, this, args);
        },
      });
    }
  });
  for (const name of ['wind', 'moonkeeper', 'nursery']) {
    await page.setViewportSize({ width: 1120, height: 860 });
    await page.locator('[aria-controls="' + name + '-dialog"]').press('Enter');
    const canvas = page.locator('#' + name + '-dialog canvas').first();
    await expect(canvas).toBeVisible();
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
    await expect(canvas).toHaveAttribute('data-paints', '1');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(canvas).toHaveAttribute('data-paints', '2');
    await page.keyboard.press('Escape');
    await expect(canvas).toHaveCount(0);
  }
});

for (const missing of [false, true]) {
  test(
    missing
      ? 'Train still opens without a grain pattern'
      : 'Train shares one grain pattern across both opening paints',
    async ({ page }) => {
      await returningTab(page);
      await page.goto('./');
      const probe = await page.evaluateHandle((missing) => {
        const proto = CanvasRenderingContext2D.prototype;
        const create = Reflect.get(proto, 'createPattern');
        const fill = Reflect.get(proto, 'fillRect');
        let count = 0;
        let texture: CanvasPattern | null = null;
        const targets = new Set<string>();
        proto.createPattern = function (source, repeat) {
          if (
            repeat === 'repeat' &&
            source instanceof HTMLCanvasElement &&
            source.width === 173 &&
            source.height === 173
          ) {
            count++;
            texture = missing ? null : create.call(this, source, repeat);
            return texture;
          }
          return create.call(this, source, repeat);
        };
        proto.fillRect = function (...args) {
          if (
            Math.abs(this.globalAlpha - 0.065) < 0.0001 &&
            this.fillStyle === (missing ? 'rgba(0, 0, 0, 0)' : texture)
          ) {
            if (this.canvas.matches('.train-field')) targets.add('glass');
            if (this.canvas.width === 360 && this.canvas.height === 208)
              targets.add('preview');
          }
          fill.apply(this, args);
        };
        return () => {
          proto.fillRect = fill;
          proto.createPattern = create;
          return { count, targets: [...targets] };
        };
      }, missing);
      const button = page.locator('[aria-controls="train-dialog"]');
      await clickVillageWindow(button);
      await expect(page.locator('.train-field')).toBeVisible();
      await expect(page.locator('#train-progress')).toBeEmpty();
      expect(await probe.evaluate((read) => read())).toEqual({
        count: 1,
        targets: ['preview', 'glass'],
      });
      await page.keyboard.press('Escape');
      await expect(button).toBeFocused();
      await probe.dispose();
    },
  );
}

test('closing a partially painted train discards it before reopening', async ({
  page,
}) => {
  await page.goto('./');
  const sheets = await page.evaluateHandle(() => {
    const canvases: HTMLCanvasElement[] = [];
    const prototype = HTMLCanvasElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'getContext');
    const context: unknown = descriptor?.value;
    if (!descriptor || typeof context !== 'function') throw Error('Missing canvas API');
    Object.defineProperty(prototype, 'getContext', {
      value(this: HTMLCanvasElement, ...args: unknown[]): unknown {
        if (!this.isConnected && document.querySelector('[data-train][inert]'))
          canvases.push(this);
        return Reflect.apply(context, this, args);
      },
    });
    const schedule = window.setTimeout.bind(window);
    window.setTimeout = new Proxy(schedule, {
      apply(target, receiver, args: Parameters<typeof schedule>) {
        // Wait past the layout yield and the temporary grain texture.
        if (args[1] === 8 && canvases.some((canvas) => canvas.width > 1)) {
          window.setTimeout = schedule;
          Object.defineProperty(prototype, 'getContext', descriptor);
          window.addEventListener(
            'resume-paint',
            () => Reflect.apply(target, receiver, args),
            { once: true },
          );
          document.documentElement.dataset.yielded = 'true';
          return 0;
        }
        return Reflect.apply(target, receiver, args);
      },
    });
    return canvases;
  });
  const button = page.locator('[aria-controls="train-dialog"]');
  await clickVillageWindow(button);
  await expect(page.locator('html')).toHaveAttribute('data-yielded', 'true');
  // Hold a real paint batch while sampling the first pointer flight.
  const train = page.locator('#train-dialog');
  const half = await train.evaluate((dialog) => {
    const star = dialog
      .getAnimations({ subtree: true })
      .find(
        (animation) =>
          animation instanceof CSSAnimation &&
          animation.animationName === 'desk-star-flight',
      );
    if (!star) throw Error('Missing Train flight');
    star.pause();
    star.currentTime = 730;
    const style = getComputedStyle(dialog, '::backdrop');
    return [
      style.animationDuration,
      star.currentTime,
      star.effect?.getTiming().duration,
    ];
  });
  expect(half).toEqual(['1.46s', 730, 1460]);
  // Let the wisp finish while paint is stalled. The pane's initial ink
  // animation also hides the canvas briefly, before it can raster behind the light.
  await expect(train.locator('.wisp')).toHaveCount(0);
  await expect(train.locator('.gold-flight .afterglow')).toBeVisible();
  await expect(page.locator('[data-train][inert]')).toHaveCount(1);
  await expect(train).toHaveCSS('opacity', '0.004');
  await expect(train).toHaveCSS('pointer-events', 'none');
  // Skip the waiting light without dismissing the dialog. The unfinished
  // canvas must remain mounted and hidden until Escape discards it.
  await page.keyboard.press('ArrowRight');
  await expect(train.locator('.gold-flight')).toHaveCount(0);
  await expect(train.locator('[data-train][inert] .train-field')).toHaveCSS(
    'visibility',
    'hidden',
  );
  await expect(page.locator('.train-field')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-train]')).toHaveCount(0);
  expect(
    await sheets.evaluate((items) => items.every((canvas) => canvas.width === 1)),
  ).toBe(true);
  await sheets.dispose();
  await button.press('Enter');
  await expect(page.locator('.train-field')).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('resume-paint')));
  await page.locator('.train-field').press('ArrowUp');
  await page.keyboard.press('Space');
  await expect(page.locator('.train-ticket')).toContainText('Sunny');
  await expect(page.locator('#train-progress')).toBeEmpty();
  await expect(page.locator('[data-train]')).toHaveCount(1);
});

test('Train restores only matching sheets and releases a late decode on dismissal', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const probe = await page.evaluateHandle(() => {
    const gate = Promise.withResolvers<undefined>();
    const encode = Reflect.get(HTMLCanvasElement.prototype, 'toBlob');
    const decode = window.createImageBitmap.bind(window);
    let encoded = 0;
    const images: ImageBitmap[] = [];
    HTMLCanvasElement.prototype.toBlob = function (callback, ...options) {
      encode.call(
        this,
        (blob) => {
          callback(blob);
          if (blob?.type === 'image/png') encoded++;
        },
        ...options,
      );
    };
    window.createImageBitmap = new Proxy(decode, {
      async apply(target, receiver, args: Parameters<typeof decode>) {
        const image: ImageBitmap = await Reflect.apply(target, receiver, args);
        if (args[0] instanceof Blob && args[0].type === 'image/png') {
          images.push(image);
          if (images.length === 1) await gate.promise;
        }
        return image;
      },
    });
    return {
      encoded: () => encoded,
      widths: () => images.map((image) => image.width),
      release: () => {
        gate.resolve(undefined);
      },
    };
  });
  const button = page.locator('[aria-controls="train-dialog"]');
  const glass = page.locator('.train-field');
  const close = async () => {
    await page.keyboard.press('Escape');
    await expect(glass).toHaveCount(0);
  };
  try {
    await button.press('Enter');
    await expect(glass).toBeVisible();
    await close();
    await expect.poll(() => probe.evaluate((p) => p.encoded())).toBe(3);
    await button.press('Enter');
    await expect.poll(() => probe.evaluate((p) => p.widths()[0])).toBeGreaterThan(0);
    await expect(glass).toBeHidden();
    await close();
    await button.press('Enter');
    await expect(glass).toBeVisible();
    await probe.evaluate((p) => {
      p.release();
    });
    await expect.poll(() => probe.evaluate((p) => p.widths())).toEqual([0, 0, 0, 0]);
    await expect(page.locator('#train-progress')).toBeEmpty();
    await close();
    await page.setViewportSize({ width: 390, height: 844 });
    await button.press('Enter');
    await expect(glass).toBeVisible();
    expect(await probe.evaluate((p) => p.widths())).toHaveLength(4);
    await glass.press('ArrowUp');
    await glass.press('Space');
    await expect(page.locator('.train-ticket')).toContainText('Sunny');
  } finally {
    await probe.evaluate((p) => {
      p.release();
    });
    await probe.dispose();
  }
});

test('Train overlaps foreground and rain restores and releases both on close', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const probe = await page.evaluateHandle(() => {
    const gate = Promise.withResolvers<undefined>();
    const images: ImageBitmap[] = [];
    const encode = Reflect.get(HTMLCanvasElement.prototype, 'toBlob');
    const decode = window.createImageBitmap.bind(window);
    let encoded = 0;
    HTMLCanvasElement.prototype.toBlob = function (callback, ...options) {
      encode.call(
        this,
        (blob) => {
          callback(blob);
          if (blob?.type === 'image/png') encoded++;
        },
        ...options,
      );
    };
    window.createImageBitmap = new Proxy(decode, {
      async apply(target, receiver, args: Parameters<typeof createImageBitmap>) {
        const image: ImageBitmap = await Reflect.apply(target, receiver, args);
        if (args[0] instanceof Blob && args[0].type === 'image/png') {
          images.push(image);
          if (images.length > 1) await gate.promise;
        }
        return image;
      },
    });
    return {
      encoded: () => encoded,
      sizes: () => images.map((image) => image.height),
      release: () => {
        gate.resolve(undefined);
      },
    };
  });
  const button = page.locator('[aria-controls="train-dialog"]');
  const glass = page.locator('.train-field');
  const heights = () => probe.evaluate((p) => p.sizes());
  try {
    await button.press('Enter');
    await expect(glass).toBeVisible();
    await page.keyboard.press('Escape');
    await expect.poll(() => probe.evaluate((p) => p.encoded())).toBe(3);
    await button.press('Enter');
    // Neither pending bitmap is released to the application until both arrive.
    await expect.poll(async () => (await heights()).length).toBe(3);
    const [coast, strip, rain] = (await heights()).sort((a, b) => a - b);
    expect(coast).toBe(0);
    expect(strip).toBeGreaterThan(0);
    expect(rain).toBeGreaterThan(strip ?? 0);
    await expect(glass).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(glass).toHaveCount(0);
    await probe.evaluate((p) => {
      p.release();
    });
    await expect.poll(heights).toEqual([0, 0, 0]);
    await button.press('Enter');
    await expect(glass).toBeVisible();
    expect(await heights()).toEqual([0, 0, 0, 0, 0, 0]);
  } finally {
    await probe.evaluate((p) => {
      p.release();
    });
    await probe.dispose();
  }
});

test('a rapid Train revisit keeps late PNGs but replaces a failed restore', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const probe = await page.evaluateHandle(() => {
    const pending: (() => void)[] = [];
    const encode = Reflect.get(HTMLCanvasElement.prototype, 'toBlob');
    const decode = window.createImageBitmap.bind(window);
    let started = 0,
      finished = 0,
      attempts = 0;
    HTMLCanvasElement.prototype.toBlob = function (callback, ...options) {
      const hold = ++started <= 3;
      encode.call(
        this,
        (blob) => {
          if (hold)
            pending.push(() => {
              callback(blob);
            });
          else callback(blob);
          finished++;
        },
        ...options,
      );
    };
    window.createImageBitmap = new Proxy(decode, {
      apply(target, receiver, args: Parameters<typeof decode>) {
        if (args[0] instanceof Blob && args[0].type === 'image/png' && ++attempts === 2)
          return Promise.reject(new Error('Invalid foreground'));
        return Reflect.apply(target, receiver, args);
      },
    });
    return {
      counts: () => [started, finished, attempts],
      release: () => {
        for (const publish of pending.splice(0)) publish();
      },
    };
  });
  const counts = () => probe.evaluate((p) => p.counts());
  const glass = page.locator('.train-field');
  const open = async () => {
    await page.locator('[aria-controls="train-dialog"]').press('Enter');
    await expect(glass).toBeVisible();
    await expect(page.locator('#train-progress')).toBeEmpty();
  };
  const close = async () => {
    await page.keyboard.press('Escape');
    await expect(glass).toHaveCount(0);
  };
  try {
    await open();
    await close();
    await expect.poll(counts).toEqual([3, 3, 0]);
    await open();
    // This visit finished painting before the first set became available.
    await probe.evaluate((p) => {
      p.release();
    });
    await close();
    expect(await counts()).toEqual([3, 3, 0]);
    await open();
    await close();
    await expect.poll(counts).toEqual([4, 4, 3]);
    await open();
    await close();
    expect(await counts()).toEqual([4, 4, 6]);
  } finally {
    await probe.dispose();
  }
});

test('Train repaints a missing or undecodable snapshot and stays interactive', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.evaluate(() => {
    const encode = Reflect.get(HTMLCanvasElement.prototype, 'toBlob');
    let calls = 0;
    HTMLCanvasElement.prototype.toBlob = function (callback, ...options) {
      if (++calls === 1) throw Error('Snapshot unavailable');
      if (calls === 2) {
        callback(null);
        return;
      }
      encode.call(
        this,
        (blob) => {
          callback(blob);
          document.documentElement.dataset.encoded = String(!!blob);
        },
        ...options,
      );
    };
    const decode = window.createImageBitmap.bind(window);
    window.createImageBitmap = new Proxy(decode, {
      apply(target, receiver, args: Parameters<typeof decode>) {
        if (args[0] instanceof Blob && args[0].type === 'image/png') {
          document.documentElement.dataset.failedDecode = 'true';
          return Promise.reject(new Error('Decode unavailable'));
        }
        return Reflect.apply(target, receiver, args);
      },
    });
  });
  const button = page.locator('[aria-controls="train-dialog"]');
  const glass = page.locator('.train-field');
  await button.press('Enter');
  await expect(glass).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(glass).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-encoded', 'true');
  await button.press('Enter');
  await expect(glass).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-failed-decode', 'true');
  await expect(page.locator('#train-progress')).toBeEmpty();
  await glass.press('Enter');
  await expect(page.locator('.train-ticket')).toContainText('The First Night');
});

test('a slow texture keeps the 1460 ms path and a warm return uses the 460 ms hop', async ({
  page,
}) => {
  const gate = Promise.withResolvers<undefined>();
  await page.route('**/wind.*.webp', async (route) => {
    await gate.promise;
    await route.continue();
  });
  await page.goto('./');
  const button = page.locator('[aria-controls="wind-dialog"]');
  const dialog = page.locator('#wind-dialog');
  await clickVillageWindow(button);
  try {
    const journey = await dialog.evaluate((el) => {
      const wisp = el.querySelector('.gold-flight .wisp');
      const flight = wisp?.getAnimations()[0];
      if (!flight) throw Error('Missing cinematic flight');
      flight.pause();
      const samples = [0, 368, 643, 913, 1199, 1460].map((t) => {
        flight.currentTime = t;
        const style = getComputedStyle(wisp);
        return {
          position: style.transform,
          opacity: Number(style.opacity),
          phase: flight.effect?.getComputedTiming().progress,
        };
      });
      flight.currentTime = 710;
      flight.play();
      return {
        samples,
        opacity: getComputedStyle(el).opacity,
        duration: flight.effect?.getTiming().duration,
      };
    });
    expect(journey.duration).toBe(1460);
    expect(journey.opacity).toBe('0.004');
    expect(journey.samples.at(0)).toMatchObject({ opacity: 0, phase: 0 });
    expect(journey.samples.at(-1)).toMatchObject({ opacity: 0, phase: 1 });
    const travel = journey.samples.slice(1, -1);
    expect(new Set(travel.map((s) => s.position)).size).toBe(4);
    expect(travel.every((s) => s.opacity > 0.9)).toBe(true);
    expect(travel[1]?.phase).toBeCloseTo(643 / 1460, 4);
    await expect(page.locator('#wind-progress')).toHaveText(/\S/);
    const petals = dialog.locator('.gold-flight .afterglow');
    await expect(petals).toHaveCSS('opacity', '1');
    await expect(petals.locator('.air')).toBeVisible();
    await expect(dialog).toHaveClass(/\bboarding\b/);
    await expect(dialog).not.toHaveClass(/\blanding\b/);
    await expect(dialog).toHaveCSS('opacity', '0.004');
    await expect(page.locator('#wind-progress')).toHaveText(/\S/);
    gate.resolve(undefined);
    await expect(page.locator('#wind-progress')).toBeEmpty();
    await expect(dialog).toHaveClass(/\blanding\b/);
    await expect(dialog).not.toHaveClass(/\bboarding\b/);
    await expect(dialog).toHaveCSS('opacity', '1');
    await expect(dialog.locator('.gold-flight')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.locator('.wind-field')).toHaveCount(0);
    await page.addStyleTag({
      content: '#wind-dialog::backdrop {animation-play-state:paused!important}',
    });
    await clickVillageWindow(button);
    await expect(page.locator('.wind-field')).toBeVisible();
    await expect(dialog).toHaveCSS('animation-duration', '0.33s');
    await expect(dialog.locator('.gold-flight')).toHaveCount(0);
    const sample = (time: number) =>
      dialog.evaluate((el, t) => {
        for (const a of el.getAnimations({ subtree: true }))
          if (a instanceof CSSAnimation) a.currentTime = t;
        const star = getComputedStyle(el, '::backdrop');
        return {
          phase: Number(star.getPropertyValue('--desk-flight')),
          size: parseFloat(star.backgroundSize),
          duration: star.animationDuration,
        };
      }, time);
    const hop = await sample(368);
    expect(hop).toMatchObject({ duration: '0.46s, 0.46s, 0.54s', phase: 0.8 });
    expect(hop.size).toBeCloseTo((16 * 0.2) / 0.42, 2);
    expect((await sample(460)).size).toBe(0);
  } finally {
    gate.resolve(undefined);
  }
});

test('a decoded bitmap belongs only to the visit that requested it', async ({
  page,
}) => {
  await page.goto('./');
  await settledPage(page);
  const button = page.locator('[aria-controls="moonkeeper-dialog"]');
  const pending = await page.evaluateHandle(() => {
    const gate = Promise.withResolvers<undefined>();
    const decode = window.createImageBitmap.bind(window);
    let held: ImageBitmap | undefined;
    window.createImageBitmap = new Proxy(decode, {
      async apply(target, receiver, args: Parameters<typeof decode>) {
        const bitmap: ImageBitmap = await Reflect.apply(target, receiver, args);
        if (
          args[0] instanceof Blob &&
          args[0].type === 'image/webp' &&
          document.querySelector('#moonkeeper-dialog[open]')
        ) {
          window.createImageBitmap = decode;
          held = bitmap;
          await gate.promise;
        }
        return bitmap;
      },
    });
    return {
      width: () => held?.width,
      release: () => {
        gate.resolve(undefined);
      },
    };
  });
  try {
    await button.press('Enter');
    await expect.poll(() => pending.evaluate((p) => p.width())).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    await button.press('Enter');
    const field = page.locator('.moonkeeper-field');
    await expect(field).toBeVisible();
    await pending.evaluate((p) => {
      p.release();
    });
    await expect.poll(() => pending.evaluate((p) => p.width())).toBe(0);
    await expect(field).toHaveCount(1);
    await expect(page.locator('#moonkeeper-progress')).toBeEmpty();
    await expect(page.locator('.moonkeeper-close')).toBeFocused();
  } finally {
    await pending.evaluate((p) => {
      p.release();
    });
    await pending.dispose();
  }
});

for (const name of ['nursery', 'visitor', 'moonkeeper', 'wind', 'train', 'atlas']) {
  test(
    name + ' recovers its own deferred scene through the shell',
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('./');
      const dialog = page.locator('#' + name + '-dialog');
      const opener = page.locator(`[aria-controls="${name}-dialog"]`);
      const progress = dialog.getByRole('status');
      const retry = dialog.locator('[data-retry]');
      const fragment = '**/' + name + '.*.txt';
      await page.route(fragment, (route) => route.abort());
      await opener.press('Enter');
      await expect(retry).toBeFocused();
      await expect(progress).toHaveText(
        (await progress.getAttribute('data-error')) ?? '',
      );
      await page.unroute(fragment);
      await retry.press('Enter');
      await expect(dialog.locator(`:scope > [data-${name}]:last-child`)).toBeVisible();
      await expect(dialog.locator(':scope > :last-child')).toHaveJSProperty(
        'inert',
        false,
      );
      await expect(dialog.locator('#' + name + '-progress')).toBeEmpty();
      await expect(retry).toBeHidden();
      await page.keyboard.press('Escape');
      await expect(opener).toBeFocused();
    },
  );
}
