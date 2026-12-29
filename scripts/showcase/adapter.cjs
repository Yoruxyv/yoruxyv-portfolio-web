// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// Temporary response for the offline motion page only. Do not change the release.
const { Buffer } = require('node:buffer');
const assert = require('node:assert/strict');
const { hash } = require('./contract.cjs');
const ts = require('typescript'); // existing portfolio development dependency
// The reviewed implementation is src/sky/painting/painting.ts at 39e8024.
const approved = '1f210aa017f4e820d922125796cd798b4556d180a59252e2920b85aa33bcb42c';
// Bind the budget and tick together. Minified variable names can change between
// unrelated builds. Keep property names, operators, values and binding reuse.
function fingerprint(budget, tick) {
  const names = new Map(),
    parts = [];
  function scan(node) {
    if (
      ts.isIdentifier(node) &&
      !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)
    ) {
      if (!names.has(node.text)) names.set(node.text, names.size);
      parts.push(['id', names.get(node.text)]);
    } else if (!node.getChildCount()) parts.push([node.kind, node.getText()]);
    else for (const child of node.getChildren()) scan(child);
  }
  scan(budget);
  scan(tick);
  return hash(JSON.stringify(parts));
}

function captureSource(source) {
  const candidates = Object.keys(source.index).filter((p) =>
    /^\/_astro\/Portfolio[.][a-zA-Z0-9._-]+\.js$/.test(p),
  );
  assert.equal(candidates.length, 1, 'Expected one portfolio script');
  const entry = candidates[0],
    original = source.asset(entry);
  const digest = hash(original.body);
  assert.equal(digest, source.index[entry].key, 'Unexpected release module digest');
  const text = original.body.toString('utf8');
  assert.equal(hash(text), digest, 'Invalid UTF-8');
  const ast = ts.createSourceFile(
    'portfolio.js',
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  assert.equal(ast.parseDiagnostics.length, 0, 'Review changed script syntax');
  const profiles = [],
    ticks = [];
  function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.getWidth(ast) < 768) {
      const code = node.getText(ast);
      if (code.includes('UNMASKED_RENDERER_WEBGL') && code.includes('String('))
        profiles.push(node);
      if (
        code.includes('.afterPaint') &&
        code.includes('requestAnimationFrame(') &&
        code.includes('Math.min(')
      )
        ticks.push(node);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.equal(profiles.length, 1, 'Review software profile');
  assert.equal(ticks.length, 1, 'Review painting clock');
  const budget = profiles[0],
    tick = ticks[0];
  assert.equal(budget.parent, tick.parent, 'Unexpected painting scope');
  assert.equal(
    fingerprint(budget, tick),
    approved,
    'Review changed painting code before updating the capture contract',
  );
  const edits = [];
  function locate(node) {
    if (ts.isNumericLiteral(node) && ['640', '20'].includes(node.text))
      edits.push(node);
    ts.forEachChild(node, locate);
  }
  locate(budget);
  assert.deepEqual(
    edits.map((n) => n.text),
    ['640', '20'],
  );
  const [width, rate] = edits;
  // Retain fine-pointer sizing at DPR 1 and permit 60 Hz under the existing 1.5x multiplier.
  const body = Buffer.from(
    text.slice(0, width.getStart()) +
      '1600' +
      text.slice(width.end, rate.getStart()) +
      '40' +
      text.slice(rate.end),
  );
  return {
    read: (p) =>
      p === entry ? { ...original, body: Buffer.from(body) } : source.asset(p),
    audit: {
      modulePath: entry,
      original: digest,
      supplied: hash(body),
      approved,
    },
  };
}
module.exports = { captureSource };
