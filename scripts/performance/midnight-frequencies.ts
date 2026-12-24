// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, type Page } from '@playwright/test';
import { z } from 'zod';
import { startServer } from '../build/static-server';

const mode = z.enum(['immediate', 'prepared', 'mobile']);
const record = z.object({
  name: z.string(),
  ts: z.number(),
  pid: z.number(),
  ph: z.string(),
  id2: z.object({ local: z.string() }).optional(),
  args: z
    .object({
      frame_reporter: z.object({ state: z.string() }).optional(),
      args: z.object({ interval_us: z.number().optional() }).optional(),
    })
    .optional(),
});
type Entry = z.infer<typeof record>;

function presented(events: Entry[]) {
  const starts = new Map<string, Entry>();
  const ticks = new Set<number>();
  let firstFull = Infinity;
  const click = mark(events, 'click');
  for (const e of events) {
    const id = e.id2?.local;
    if (!id || e.name !== 'PipelineReporter') continue;
    if (e.ph === 'b') starts.set(id, e);
    if (e.ph !== 'e') continue;
    const start = starts.get(id);
    starts.delete(id);
    const state = start?.args?.frame_reporter?.state;
    if (state === 'STATE_PRESENTED_ALL' || state === 'STATE_PRESENTED_PARTIAL')
      ticks.add(e.ts);
    if (state === 'STATE_PRESENTED_ALL' && start && start.ts >= click)
      firstFull = Math.min(firstFull, e.ts);
  }
  if (!Number.isFinite(firstFull)) throw Error('Missing full presentation');
  return { ticks, firstFull };
}

function mark(events: Entry[], key: string) {
  const matches = events.filter((e) => e.name === 'mf-' + key);
  const [entry] = matches;
  if (!entry || matches.length !== 1) throw Error('Missing or duplicate mark ' + key);
  return entry.ts;
}

// Chrome trace timestamps are microseconds. Clip both edges before taking the maximum.
export function summarize(raw: unknown[], dwell: boolean) {
  const entries = raw
    .filter(
      (e) =>
        typeof e === 'object' &&
        e &&
        'name' in e &&
        typeof e.name === 'string' &&
        /^(mf-|PipelineReporter$|Scheduler::BeginFrame$)/.test(e.name),
    )
    .map((e) => record.parse(e))
    .sort((a, b) => a.ts - b.ts);
  const click = mark(entries, 'click');
  const pid = entries.find((item) => item.name === 'mf-click')?.pid;
  const events = entries.filter((e) => e.pid === pid);
  const usable = Math.max(
    mark(events, 'ready'),
    mark(events, 'reveal'),
    events.some((e) => e.name === 'mf-short') ? click : mark(events, 'unlock'),
  );
  const end = Math.max(usable, mark(events, 'flight'));
  const { ticks, firstFull } = presented(events);
  const intervals = events
    .flatMap((e) =>
      e.name === 'Scheduler::BeginFrame' && e.args?.args?.interval_us
        ? [e.args.args.interval_us]
        : [],
    )
    .sort((a, b) => a - b);
  const period = intervals[Math.floor(intervals.length / 2)];
  if (!period || usable <= click) throw Error('Incomplete opening trace');
  function peak(from: number, to: number) {
    let last = from,
      worst = 0,
      count = 0;
    for (const t of ticks) {
      if (t <= from || t >= to) continue;
      worst = Math.max(worst, t - last);
      last = t;
      count++;
    }
    if (!count) throw Error('No presentations in measurement window');
    return Math.max(worst, to - last) / 1000;
  }
  return {
    periodMs: period / 1000,
    firstFullMs: (firstFull - click) / 1000,
    usableMs: (usable - click) / 1000,
    hoverPeakMs: dwell ? peak(mark(events, 'intent'), click) : null,
    openingPeakMs: peak(click, end),
  };
}

async function sample(page: Page, url: string, kind: z.infer<typeof mode>) {
  const session = await page.context().newCDPSession(page);
  if (kind === 'mobile') {
    await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await session.send('Network.enable');
    await session.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 160,
      downloadThroughput: 500000,
      uploadThroughput: 125000,
    });
  }
  const errors: Error[] = [];
  page.on('pageerror', (error) => errors.push(error));
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForSelector('.painted-scene[data-painting-renderer="webgl"]', {
    timeout: 12000,
  });
  const pane = page.locator('[aria-controls="train-dialog"] .pane');
  await pane.scrollIntoViewIfNeeded();
  await delay(300);
  const point = await pane.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    const dialog = document.querySelector('#train-dialog'),
      progress = document.querySelector('#train-progress');
    if (
      !dialog ||
      !progress ||
      !document.hasFocus() ||
      document.hidden ||
      !document.elementFromPoint(x, y)?.closest('[aria-controls="train-dialog"]')
    )
      throw Error('Check focus and pane visibility');
    window.addEventListener(
      'click',
      () => {
        performance.mark('mf-click');
        const ready = new MutationObserver(() => {
          if (progress.textContent) return;
          performance.mark('mf-ready');
          ready.disconnect();
        });
        ready.observe(progress, { childList: true });
        let locked = false;
        const unlock = new MutationObserver(() => {
          if (dialog.classList.contains('boarding')) locked = true;
          if (!locked || dialog.classList.contains('boarding')) return;
          performance.mark('mf-unlock');
          unlock.disconnect();
        });
        unlock.observe(dialog, { attributes: true, attributeFilter: ['class'] });
      },
      { capture: true, once: true },
    );
    document.addEventListener(
      'animationend',
      (e) => {
        if (e.target !== dialog) return;
        if (e.animationName === 'desk-star-flight') {
          performance.mark('mf-flight');
          // The historical 460 ms entrance never applied a boarding lock.
          if (e.elapsedTime === 0.46) performance.mark('mf-short');
        }
        if (e.animationName === 'night-open') performance.mark('mf-reveal');
      },
      true,
    );
    return { x, y, width: innerWidth, height: innerHeight, dpr: devicePixelRatio };
  });
  const raw: unknown[] = [];
  session.on('Tracing.dataCollected', (data) => raw.push(...data.value));
  await session.send('Tracing.start', {
    categories: 'blink.user_timing,benchmark',
    transferMode: 'ReportEvents',
    options: 'record-as-much-as-possible',
  });
  if (kind === 'prepared') {
    await page.evaluate(() => {
      performance.mark('mf-intent');
    });
    await page.mouse.move(point.x, point.y);
    await delay(2300);
  }
  const beforeClick = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .some((r) => /\/train\.[\w-]{8}\.js$/.test(r.name)),
  );
  if (kind === 'mobile') await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
  await page.waitForFunction(
    () =>
      ['ready', 'flight', 'reveal'].every(
        (k) => performance.getEntriesByName('mf-' + k).length,
      ) &&
      (performance.getEntriesByName('mf-unlock').length ||
        performance.getEntriesByName('mf-short').length),
    null,
    { timeout: 10000, polling: 100 },
  );
  await delay(350);
  const done = new Promise<boolean>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(Error('Trace timed out'));
    }, 10000);
    session.once('Tracing.tracingComplete', (e) => {
      clearTimeout(timer);
      resolve(e.dataLossOccurred);
    });
  });
  const [lost] = await Promise.all([done, session.send('Tracing.end')]);
  if (
    lost ||
    errors.length ||
    !(await page.evaluate(() => document.hasFocus() && !document.hidden))
  )
    throw Error('Trace loss, page error or lost focus');
  return {
    kind,
    ...point,
    trainScriptBeforeClick: beforeClick,
    ...summarize(raw, kind === 'prepared'),
  };
}

if (import.meta.main) {
  const kind = mode.parse(process.argv[2]);
  const server = await startServer(process.argv[3], 0, '/', { immutableScripts: true });
  try {
    const mobile = kind === 'mobile';
    const browser = await chromium.launch({
      channel: 'chrome',
      headless: mobile,
      args: mobile ? ['--enable-gpu'] : [],
    });
    try {
      const page = await browser.newPage(
        mobile
          ? {
              viewport: { width: 390, height: 844 },
              hasTouch: true,
              isMobile: true,
              deviceScaleFactor: 2,
            }
          : { viewport: null },
      );
      console.log(
        JSON.stringify({
          chrome: browser.version(),
          ...(await sample(page, server.url, kind)),
        }),
      );
    } finally {
      await browser.close();
    }
  } finally {
    await server.close();
  }
}
