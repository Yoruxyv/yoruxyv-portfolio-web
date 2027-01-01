// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Run from preview-parity.js using the same two offline builds. Only the
// version markers are simulated, no GitHub requests or publication writes.
import assert from 'node:assert/strict';

export async function verifyRefresh(editor, { editorOrigin, previewOrigin }) {
  const context = editor.context();
  const action = (page, id) =>
    page
      .locator('[data-do="' + id + '"]')
      .first()
      .click();
  const frame = (page) => page.frameLocator('#device iframe');
  const ready = (page) =>
    page.locator('#waiting[hidden]').waitFor({ state: 'attached' });
  const edit = (text) => editor.locator('[data-field="introduction:en"]').fill(text);
  const draft = (page, text) =>
    frame(page).locator('.hero-description').filter({ hasText: text }).waitFor();
  const errors = [];
  context.on('weberror', (event) => errors.push(event.error().message));
  await action(editor, 'nav:profile');
  await edit('First change');
  const [linked] = await Promise.all([
    editor.waitForEvent('popup'),
    action(editor, 'pop'),
  ]);
  await draft(linked, 'First change');
  await linked.evaluate(() => {
    // Keep only the actual popup returned to Playwright as a replay target.
    globalThis.opener.preview = globalThis;
    globalThis.addEventListener('message', (event) => {
      if (
        event.origin !== globalThis.location.origin ||
        event.source !== globalThis.opener
      )
        return;
      const { data } = event;
      if (data?.kind === 'draft') globalThis.early ??= data;
    });
  });
  await edit('Second change');
  await draft(linked, 'Second change');
  const early = await linked.evaluate(() => globalThis.early);
  assert.ok(early.sequence > 0);
  async function replay() {
    await linked.evaluate(({ channel, sequence }) => {
      globalThis.addEventListener('message', (event) => {
        if (
          event.origin !== globalThis.location.origin ||
          event.source !== globalThis.opener
        )
          return;
        const { data } = event;
        if (data?.channel === channel && data.sequence === sequence)
          globalThis.replayed = true;
      });
    }, early);
    await editor.evaluate(
      (msg) => globalThis.preview.postMessage(msg, globalThis.location.origin),
      early,
    );
    await linked.waitForFunction(() => globalThis.replayed);
    await action(linked, 'before');
    await ready(linked);
    await action(linked, 'live');
    await draft(linked, 'Newest draft');
  }
  await edit('Newest draft');
  await draft(linked, 'Newest draft');
  await replay();
  await linked.reload();
  await draft(linked, 'Newest draft');
  early.sequence = Number.MAX_SAFE_INTEGER;
  await replay();
  const standalone = await context.newPage();
  await standalone.goto(editorOrigin + '/preview');
  await ready(standalone);
  const saved = await frame(standalone).locator('.hero-description').textContent();
  assert.notEqual(saved, 'Newest draft');
  console.log('PASS linked preview reload, stale delivery and independent preview');

  let changedSource = false;
  const observation = 'simulated-observation';
  await context.route(editorOrigin + '/data.json', async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.built = changedSource ? 'another-observation' : observation;
    if (changedSource) json.revision = 'another-source';
    await route.fulfill({ response, json });
  });
  await context.route(previewOrigin + '/', async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    const body = html.replace(/data-inventory="([^"]+)"/, (_, encoded) => {
      const inventory = JSON.parse(decodeURIComponent(encoded));
      inventory.version = observation;
      return 'data-inventory="' + encodeURIComponent(JSON.stringify(inventory)) + '"';
    });
    await route.fulfill({ response, body });
  });
  async function current(page) {
    await frame(page)
      .locator('script[data-inventory*="' + observation + '"]')
      .waitFor({ state: 'attached' });
    await ready(page);
  }
  // A new preview frame observes a different successful build before its
  // parent. The parent must reconcile, then resend the unsaved edit.
  await action(editor, 'options');
  await action(editor, 'restart');
  await Promise.all([current(editor), current(linked)]);
  await draft(linked, 'Newest draft');
  const announce = () =>
    linked.evaluate(() => {
      const bus = new globalThis.BroadcastChannel('studio-observations');
      bus.postMessage('updated');
      bus.close();
    });
  await announce();
  await current(standalone);
  assert.equal(
    await frame(standalone).locator('.hero-description').textContent(),
    saved,
  );
  changedSource = true;
  await announce();
  await editor
    .locator('#toast')
    .filter({ hasText: 'Portfolio sources changed' })
    .waitFor();
  await edit('Edited after source mismatch');
  await draft(linked, 'Edited after source mismatch');
  assert.deepEqual(errors, []);
  console.log(
    'PASS frame refresh during navigation, cross-tab update and source guard',
  );
}
