// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import sharp from 'sharp';

const action = (page, name) => page.locator('[data-do="' + name + '"]:visible').first();
const field = (page, name, lang = 'en') =>
  page.locator('[data-field="' + name + ':' + lang + '"]');
const frame = (page) => page.frameLocator('#device iframe');
const description = '#project-folio-parade .project-description';
const errors = new WeakMap();
test.beforeEach(async ({ page }) => {
  const problems = [];
  errors.set(page, problems);
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(r.status() + ' ' + new URL(r.url()).pathname);
  });
  await page.goto('/');
  await expect(page.locator('#app')).toBeVisible();
  await expect(page.locator('#waiting')).toBeHidden();
  await expect(frame(page).locator(description)).toBeVisible();
});
test.afterEach(({ page }) => {
  expect(errors.get(page)).toEqual([]);
});

test('real Astro text, editing history, inspection and source review', async ({
  page,
}) => {
  const inside = frame(page);
  const copy = field(page, 'description');
  const original = await copy.inputValue();
  const card = inside.locator(description);
  await expect(card).toHaveText(original);
  const frameNode = page.frames().find((f) => f.parentFrame());
  let reloads = 0;
  page.on('framenavigated', (f) => {
    if (f.parentFrame()) reloads++;
  });
  const scroll = await frameNode.evaluate(() => globalThis.scrollY);
  await copy.fill('Live text');
  await copy.fill('The newest draft wins');
  await expect(card).toHaveText('The newest draft wins');
  await expect(copy).toBeFocused();
  expect(await frameNode.evaluate(() => globalThis.scrollY)).toEqual(scroll);
  expect(reloads).toBe(0);
  await action(page, 'undo').click();
  await expect(card).toHaveText(original);
  await action(page, 'redo').click();
  await expect(card).toHaveText('The newest draft wins');
  await action(page, 'pick').click();
  await card.click();
  await expect(copy).toBeFocused();
  await action(page, 'review').click();
  const report = page.locator('#source-review');
  await expect(report).toContainText('portfolio/src/i18n/locales/en/projects.json');
  await expect(report).toContainText('The newest draft wins');
  await action(page, 'discard').click();
  await action(page, 'confirm').click();
  await expect(card).toHaveText(original);
  await expect(page.locator('#count')).toHaveText('0');
});

test('restore a hidden flagship, reorder cards and preserve the real evidence dialog', async ({
  page,
}) => {
  const inside = frame(page);
  await action(page, 'project:tachyron').click();
  await action(page, 'feature').click();
  await action(page, 'promote:keep').click();
  await expect(inside.locator('#project-tachyron.project-featured')).toBeVisible();
  await action(page, 'move:projects:0:1').click();
  const cards = inside.locator('.project-grid .project:not([data-away])');
  await expect(cards.nth(1)).toHaveAttribute('id', 'project-tachyron');
  await action(page, 'tab:tech').click();
  await page.locator('[data-project-field="tech"]').fill('Docker');
  await page.locator('[data-project-action="addTech:Docker"]').first().click();
  await expect(inside.locator('#project-tachyron .project-tech')).toContainText(
    'Docker',
  );
  await action(page, 'tab:details').click();
  await page.locator('[data-project-field="headline"]').fill('Evidence in context');
  await inside.locator('#project-tachyron .studio-trigger').click();
  await expect(inside.locator('#work-dialog')).toBeVisible();
  await expect(inside.locator('#work-content .studio-lead').first()).toHaveText(
    'Evidence in context',
  );
  await inside.locator('#work-close').click();
  await action(page, 'tab:links').click();
  const slug = page.locator('[data-project-field="slug"]');
  await slug.fill('Yoruxyv/example-draft');
  await expect(
    inside.locator('#project-tachyron .project-actions a').first(),
  ).toHaveAttribute('href', /Yoruxyv\/example-draft/i);
});

test('synchronized archive, authored stories, draft recovery and responsive preview', async ({
  page,
}) => {
  const data = await page.evaluate(() => fetch('/data.json').then((r) => r.json()));
  const inside = frame(page);
  const total = data.live.repositories.flatMap((repo) => repo.pulls).length;
  await expect(inside.locator('.pr-row')).toHaveCount(total);
  await expect(inside.locator('.contribution-total strong')).toHaveText(String(total));
  await action(page, 'nav:contrib').click();
  await page
    .locator('[data-filter="q"]')
    .fill('#' + data.live.repositories[0].pulls[0].number);
  await expect(page.locator('#results')).toContainText(data.live.repositories[0].name);
  await action(page, 'move:highlights:0:1').click();
  await page.locator('.pin .storybtn').first().click();
  await field(page, 'title').fill('Draft story headline');
  await expect(inside.locator('.story-card:not([data-away])').first()).toContainText(
    'Draft story headline',
  );
  await expect(inside.locator('.story-card .repo-stars')).toHaveCount(0);
  await action(page, 'history').click();
  await action(page, 'checkpoint').click();
  await page.reload();
  await action(page, 'restore').click();
  await expect(inside.locator('.story-card:not([data-away])').first()).toContainText(
    'Draft story headline',
  );
  await action(page, 'screen:mobile').click();
  await expect(page.locator('#device iframe')).toHaveCSS('width', '390px');
  await action(page, 'custom').click();
  await page.locator('#cw').fill('420');
  await page.locator('#ch').fill('840');
  await action(page, 'size').click();
  await expect(page.locator('#device iframe')).toHaveCSS('width', '420px');
  await action(page, 'full').click();
  await expect(page.locator('#app')).toHaveClass(/full/);
  await action(page, 'full').click();
  await expect(page.locator('#app')).not.toHaveClass(/full/);
});

test('story fields keep literal text and only link to pinned evidence after navigation', async ({
  page,
}) => {
  await action(page, 'nav:contrib').click();
  const first = page.locator('.pin .storybtn').first();
  await first.click();
  const title = field(page, 'title');
  const literal = 'A "quote" & <label> in a draft';
  await title.fill(literal);
  const proof = field(page, 'beforeSource');
  const link = page.locator('[data-proof="beforeSource"]');
  const original = await proof.inputValue();
  await expect(link).toHaveAttribute('href', original);
  await proof.fill('https://github.com/github/spec-kit');
  await expect(link).toBeHidden();
  await action(page, 'back').click();
  await first.click();
  await expect(title).toHaveValue(literal);
  await expect(link).not.toHaveAttribute('href');
  await proof.fill(original);
  await expect(link).toHaveAttribute('href', original);
});

test('profile, locale and linked standalone preview follow the draft', async ({
  page,
}) => {
  await action(page, 'nav:profile').click();
  await field(page, 'introduction').fill('A local profile draft');
  await expect(frame(page).locator('.hero-description')).toContainText(
    'A local profile draft',
  );
  const opened = page.waitForEvent('popup');
  await action(page, 'pop').click();
  const popup = await opened;
  await expect(frame(popup).locator('.hero-description')).toContainText(
    'A local profile draft',
  );
  for (const [lang, html] of [
    ['id', 'id'],
    ['zh', 'zh-Hans'],
  ]) {
    await action(page, 'lang:' + lang).click();
    await expect(frame(page).locator('html')).toHaveAttribute('lang', html);
    await field(page, 'introduction', lang).fill('Localized ' + lang);
    await expect(frame(popup).locator('.hero-description')).toContainText(
      'Localized ' + lang,
    );
  }
  await popup.close();
  await action(page, 'nav:cv').click();
  await expect(page.locator('.cv-info a')).toHaveAttribute('href', /\.pdf$/);
});

test('replacement, crop and revert stay local', async ({ page }) => {
  const image = await sharp({
    create: { width: 480, height: 270, channels: 3, background: '#dd9933' },
  })
    .png()
    .toBuffer();
  await action(page, 'tab:media').click();
  await page
    .locator('#file')
    .setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: image });
  await action(page, 'crop').click();
  await page.locator('#maxw').fill('320');
  await page.locator('#apply').click();
  const img = frame(page).locator('#project-folio-parade [data-inspect] img').first();
  await expect(img).toHaveAttribute('src', /^blob:/);
  await expect.poll(() => img.evaluate((node) => node.naturalWidth)).toBe(320);
  await action(page, 'restoreImage').click();
  await expect(img).not.toHaveAttribute('src', /^blob:/);
});

test('keyboard, reduced motion and responsive editor', async ({
  page,
  browserName,
}) => {
  const separator = page.getByRole('separator');
  const start = await separator.getAttribute('aria-valuenow');
  await separator.focus();
  await separator.press('ArrowRight');
  await expect(separator).not.toHaveAttribute('aria-valuenow', start);
  if (browserName === 'chromium') {
    const audit = await new AxeBuilder({ page }).exclude('#device iframe').analyze();
    expect(audit.violations.map((v) => v.id)).toEqual([]);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#app')).toBeVisible();
  expect(
    await page.evaluate(() => globalThis.document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
