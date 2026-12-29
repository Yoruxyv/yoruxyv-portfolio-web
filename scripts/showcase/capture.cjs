// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
/* global document, window, sessionStorage, requestAnimationFrame, cancelAnimationFrame, getComputedStyle */
const { performance } = require('node:perf_hooks');
const { setTimeout, clearTimeout } = require('node:timers');
const { URL } = require('node:url');
const { Buffer } = require('node:buffer');
// Browser-only showcase harness. Reuse tests/e2e/entrance.ts's returning-tab marker.
const assert = require('node:assert/strict');
const { hash, captureFps } = require('./contract.cjs');
const { chromium } = require('@playwright/test');
const sharp = require('sharp');
const origin = 'https://yoruxyv.dev/';
const width = 960,
  height = 546;

// Expose a single browser-side step after the normal site has initialized.
// The harness advances animation callbacks and CSS time. The site draws every frame.
function prepareClock() {
  sessionStorage.setItem('first-light.entered', '1');
  const request = requestAnimationFrame.bind(window),
    cancel = cancelAnimationFrame.bind(window);
  const queue = new Map();
  let paused = false,
    serial = 0,
    now = 0;
  window.requestAnimationFrame = (callback) => {
    const id = ++serial;
    const item = { callback };
    queue.set(id, item);
    if (!paused)
      item.native = request((t) => {
        if (!paused && queue.delete(id)) {
          callback(t);
          // Freeze at a rendering milestone inside the page. Font checks and slow CDP
          // round trips must not move the painting past the calibration point.
          // reportFrame exposes skyTime at whole-second crossings only.
          if (
            Number(document.querySelector('.living-painting')?.dataset.skyTime) >= 1
          ) {
            paused = true;
            now = t;
          }
        }
      });
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    const item = queue.get(id);
    if (item?.native) cancel(item.native);
    queue.delete(id);
  };
  window.beginTake = () =>
    new Promise((resolve) =>
      request((t) => {
        if (!paused) now = t;
        paused = true;
        // Match the CSS timeline to the virtual camera. Keep actual keyframes.
        const animations = document
          .getAnimations()
          .filter((a) => a.playState === 'running')
          .map((a) => {
            a.pause();
            return [a, a.currentTime];
          });
        const canvas = document.querySelector('.living-painting');
        const gl = canvas.getContext('webgl');
        const program = gl.getParameter(gl.CURRENT_PROGRAM);
        const uniform = gl.getUniformLocation(program, 'u_frame');
        const pointer = gl.getUniformLocation(program, 'u_pointer');
        if (!uniform || !pointer) throw Error('Unexpected painting uniforms');
        const renderer = gl.getExtension('WEBGL_debug_renderer_info');
        window.paintStep = (elapsed) => {
          for (const [animation, start] of animations)
            animation.currentTime = start + elapsed;
          for (const [id, item] of [...queue])
            if (queue.delete(id)) item.callback(now + elapsed);
          if (
            gl.isContextLost() ||
            canvas.dataset.motion !== 'running' ||
            canvas.dataset.pointerActive !== 'true' ||
            document.querySelector('.painted-scene').dataset.paintingRenderer !==
              'webgl'
          )
            throw Error('Inactive WebGL painting or pointer');
          if (gl.getError() !== gl.NO_ERROR) throw Error('Painting GL error');
          if (gl.getUniform(program, pointer)[2] < 0.001)
            throw Error('Inactive painting');
          return gl.getUniform(program, uniform)[3];
        };
        resolve(renderer ? gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL) : 'WebGL');
      }),
    );
}

async function preparePage(browser, reduced, resource, errors) {
  const page = await browser.newPage({
    viewport: reduced ? { width: 1440, height: 900 } : { width: 1280, height: 800 },
    locale: 'en-US',
    timezoneId: 'UTC',
    reducedMotion: reduced ? 'reduce' : 'no-preference',
    serviceWorkers: 'block',
    deviceScaleFactor: 1,
  });
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push(e.name));
  await page.context().route('**/*', async (route) => {
    const req = route.request();
    try {
      assert(
        req.url().startsWith(origin) &&
          req.method() === 'GET' &&
          req.resourceType() !== 'media',
      );
      const url = new URL(req.url());
      const { body, contentType } = resource(url.pathname + url.search);
      await route.fulfill({ status: 200, contentType, body });
    } catch {
      errors.push('Blocked or missing ' + new URL(req.url()).pathname);
      await route.abort().catch(() => {});
    }
  });
  await page.context().routeWebSocket('**/*', (socket) => socket.close());
  if (!reduced) await page.addInitScript(prepareClock);
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await page.evaluate(async () => {
    const fonts = await document.fonts.load('550 80px Manrope');
    await document.fonts.ready;
    if (!fonts.some((f) => f.status === 'loaded')) throw Error('Missing Manrope');
    await document.querySelector('.night-painting').decode();
  });
  await page.waitForFunction(
    (reduce) => {
      const scene = document.querySelector('.painted-scene');
      const loaded = (s) =>
        document
          .querySelector(s)
          ?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        getComputedStyle(document.querySelector(s)).opacity === '1';
      return (
        !document.querySelector(
          '#first-light,html.first-light-lock,.site[inert],dialog[open]',
        ) &&
        [
          '#hero-title',
          '.hero-actions',
          '.hero-description',
          '#site-header',
          '.painting-credit',
        ].every(loaded) &&
        (reduce
          ? loaded('.night-painting') && scene.dataset.paintingRenderer === 'static'
          : scene.dataset.paintingRenderer === 'webgl' &&
            loaded('.living-painting') &&
            Number(document.querySelector('.living-painting').dataset.skyTime) >= 1)
      );
    },
    reduced,
    { polling: 80 },
  );
  const info = await page.evaluate(() => {
    const read = (s) => document.querySelector(s).innerText.trim().replace(/\s+/g, ' ');
    const link = '.hero-actions a[href="#contributions"]';
    const nodes = [
      '#site-header .brand',
      '#hero-title',
      '.hero-description',
      link,
      '.painting-credit',
    ];
    return {
      name: read('#hero-title'),
      cta: read(link),
      proof: read('.hero-proof a[href="#contributions"] strong'),
      rows: document.querySelectorAll('.pr-row').length,
      lang: document.documentElement.lang,
      source: document.querySelector('#site-header .github-link').href,
      poster: document.querySelector('.night-painting').currentSrc,
      heading: getComputedStyle(document.querySelector('h1')).fontFamily,
      serif: getComputedStyle(document.querySelector('h1 em')).fontFamily,
      rects: nodes.map((s) => {
        const e = document.querySelector(s);
        const { x, y, width, height } = e.getBoundingClientRect();
        return [x, y, width, height];
      }),
    };
  });
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('DOM.enable');
  await devtools.send('CSS.enable');
  const { root } = await devtools.send('DOM.getDocument');
  info.faces = {};
  for (const [selector, expectedFont] of [
    ['.hero-description', 'Manrope'],
    ['#hero-title em', 'Georgia'],
  ]) {
    const { nodeId } = await devtools.send('DOM.querySelector', {
      nodeId: root.nodeId,
      selector,
    });
    const { fonts } = await devtools.send('CSS.getPlatformFontsForNode', { nodeId });
    info.faces[selector] = fonts.map((f) => f.familyName);
    assert(
      fonts.some((f) => f.familyName.includes(expectedFont) && f.glyphCount > 0),
      'Missing rendered ' + expectedFont,
    );
  }
  await devtools.detach();
  assert.equal(info.lang, 'en');
  assert.equal(info.name, 'Hans Valerie.');
  assert(info.rows > 0 && info.proof.replaceAll(',', '') === String(info.rows));
  assert.equal(info.cta, info.rows.toLocaleString('en-US') + ' merged contributions');
  assert.match(info.heading, /Manrope/);
  assert.match(
    info.source,
    /^https:\/\/github\.com\/Yoruxyv\/yoruxyv-portfolio-web\/tree\/[a-f0-9]{40}$/,
  );
  for (const [x, y, w, h] of info.rects)
    assert(
      x >= 0 &&
        y >= 0 &&
        w > 0 &&
        h > 0 &&
        x + w <= (reduced ? 1440 : 1280) &&
        y + h <= (reduced ? 819 : 728) + 1,
      'Content cropped or invisible ' + JSON.stringify([x, y, w, h]),
    );
  assert.deepEqual(errors, []);
  return { page, info };
}

async function capture(resource, { expectedRevision, motionResource }) {
  const fps = captureFps,
    frames = fps * 4;
  const start = performance.now(),
    errors = [];
  const browser = await chromium.launch({
    args: [
      '--enable-unsafe-swiftshader',
      '--force-color-profile=srgb',
      '--disable-background-networking',
      '--host-resolver-rules=MAP * ~NOTFOUND',
    ],
  });
  const deadline = setTimeout(() => void browser.close().catch(() => {}), 150_000);
  try {
    const { page: poster, info: still } = await preparePage(
      browser,
      true,
      resource,
      errors,
    );
    assert(still.source.endsWith('/' + expectedRevision));
    const png = await poster.screenshot({
      clip: { x: 0, y: 0, width: 1440, height: 819 },
      type: 'png',
    });
    await poster.close();
    const { page, info: motion } = await preparePage(
      browser,
      false,
      motionResource,
      errors,
    );
    assert.equal(still.source, motion.source);
    assert.equal(still.cta, motion.cta);
    const client = await page.context().newCDPSession(page);
    const renderer = await page.evaluate(() => window.beginTake());
    const drawingBuffer = await page.evaluate(() => {
      const c = document.querySelector('.living-painting');
      return [c.width, c.height];
    });
    assert.deepEqual(drawingBuffer, [1002, 800]);
    assert.match(renderer, /SwiftShader/);
    const times = [],
      pixels = Buffer.alloc(width * height * 3 * frames);
    const point = async (i) => {
      const angle = (i / frames) * 2 * Math.PI;
      await page.mouse.move(879 + 171 * Math.sin(angle), 280 - 80 * Math.cos(angle));
    };
    const tick = (ms) => page.evaluate((t) => window.paintStep(t), ms);
    await point(-fps);
    let ms = 75;
    const initial = await tick(ms),
      distance = 1.8 - initial;
    assert(distance > 0.07 && distance < 1.8, 'Painting passed calibration');
    const steps = Math.ceil(distance / 0.065);
    let last = initial;
    for (let k = 0; k < steps; k++)
      last = await tick((ms += (1000 * distance) / steps));
    assert(Math.abs(last - 1.8) < 1e-5);
    const distinct = new Set(),
      skies = new Set();
    for (let i = -fps + 1; i <= frames; i++) {
      await point(i);
      const t = await tick(ms + ((i + fps) * 1000) / fps);
      if (i < 0) continue;
      assert(Math.abs(t - 2.8 - i / fps) < 1e-5, 'Unexpected shader time at ' + i);
      if (i === frames) break; // Check the four-second boundary without sampling it twice.
      times.push(t);
      const { data } = await client.send('Page.captureScreenshot', {
        format: 'png',
        optimizeForSpeed: true,
        clip: { x: 0, y: 0, width: 1280, height: 728, scale: 1 },
        fromSurface: true,
      });
      const frame = await sharp(Buffer.from(data, 'base64'))
        .resize(width, height)
        .removeAlpha()
        .raw()
        .toBuffer();
      assert.equal(frame.length, width * height * 3);
      const sky = await sharp(frame, { raw: { width, height, channels: 3 } })
        .extract({ left: 480, top: 80, width: 466, height: 326 })
        .raw()
        .toBuffer();
      skies.add(hash(sky));
      assert.equal(skies.size, i + 1, 'Repeated source sky');
      distinct.add(hash(frame));
      assert.equal(distinct.size, i + 1, 'Repeated source frame');
      frame.copy(pixels, i * frame.length);
    }
    assert.deepEqual(errors, []);
    return {
      png,
      pixels,
      meta: {
        browser: browser.version(),
        renderer,
        drawingBuffer,
        still,
        motion,
        times,
        frameHash: hash(pixels),
        stillHash: hash(png),
        captureSeconds: (performance.now() - start) / 1000,
      },
    };
  } finally {
    clearTimeout(deadline);
    await browser.close();
  }
}
module.exports = { capture, width, height };
