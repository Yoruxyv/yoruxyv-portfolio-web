// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
const assert = require('node:assert/strict');
const process = require('node:process');
const fs = require('node:fs');
const path = require('node:path');
const console = require('node:console');
const { budget, fromRelease, signature, readRegular } = require('./contract.cjs');
const { shouldCapture, generate } = require('./generate.cjs');
const { eventData, verifiedSource, base, receipts } = require('./github.cjs');
const { verifyPublished } = require('./publish.cjs');
const env = process.env;
// Actions command files are line-oriented. Serialize only the expected numeric
// fields and fixed-width hex values, preserving leading zeroes on object IDs.
function outputValue(name, value) {
  if (['archive', 'run', 'fence'].includes(name)) {
    assert(Number.isSafeInteger(value) && value > 0, 'Invalid Actions ID');
    return value.toFixed(0);
  }
  if (name === 'expected' && value === 'empty') return 'empty';
  assert(['revision', 'expected', 'digest', 'key'].includes(name));
  const width = name === 'revision' || name === 'expected' ? 40 : 64;
  assert(
    typeof value === 'string' && value.length === width && /^[0-9a-f]+$/.test(value),
    'Invalid Actions digest',
  );
  return BigInt('0x' + value)
    .toString(16)
    .padStart(width, '0');
}
function output(name, value) {
  fs.appendFileSync(env.GITHUB_OUTPUT, name + '=' + outputValue(name, value) + '\n');
}
function summary(line) {
  console.log(line);
  fs.appendFileSync(env.GITHUB_STEP_SUMMARY, line + '\n\n');
}

function plan(mode, previous, cap, key, verify) {
  if (mode === 'initialize')
    assert.equal(previous, null, 'Generated ref already exists');
  if (mode === 'refresh' || mode === 'auto')
    assert(
      previous,
      'Missing chore/readme-showcase. Confirm the deletion was unintended and the ref is absent. ' +
        'Only the owner can restore it with README showcase on main, mode=initialize. See docs/operations/readme-showcase.md.',
    );
  try {
    if (shouldCapture(previous, cap, key) || mode !== 'auto') return true;
    // A matching input signature alone says nothing about the published bytes.
    verify();
    return false;
  } catch (cause) {
    throw new Error(
      'Cannot verify chore/readme-showcase. Compare the ref, manifest and both WebPs with the last successful writer. ' +
        'Do not delete or initialize an existing ref. See docs/operations/readme-showcase.md.',
      { cause },
    );
  }
}
async function command(step) {
  const ctx = eventData();
  const tmp = env.RUNNER_TEMP;
  const proof = path.join(tmp, 'showcase-receipt.json');
  if (step === 'locate') {
    const selected = await verifiedSource(ctx);
    if (!selected) return summary('No current production deployment for this event.');
    fs.writeFileSync(proof, JSON.stringify(selected.data), { flag: 'wx' });
    for (const k of ['run', 'archive', 'revision', 'fence']) output(k, selected[k]);
    summary(
      'Verified production source ' +
        outputValue('revision', selected.revision) +
        ' from Quality run ' +
        outputValue('run', selected.run) +
        '.',
    );
    return;
  }
  const receipt = JSON.parse(readRegular(proof, 65536));
  const source = fromRelease(path.join(tmp, 'release'), receipt, env.REVISION);
  const key = signature(source),
    cap = budget('.');
  if (step === 'plan') {
    const current = await base();
    if (String((await receipts(ctx.id))[0]?.id) !== env.FENCE)
      return summary(
        'Superseded while checking the release. Keeping the previous pair.',
      );
    const capture = plan(ctx.mode, current.record, cap, key, () =>
      verifyPublished(current.oid, current.record, cap),
    );
    if (!capture)
      return summary(
        'Hero inputs unchanged. Verified both published WebPs at ' +
          current.oid +
          '. Dependency installation, capture and publication skipped.',
      );
    output('key', key);
    output('expected', current.oid);
    return;
  }
  assert.equal(step, 'capture');
  assert.equal(key, env.PLANNED_KEY);
  assert(!env.GH_TOKEN && !env.GITHUB_TOKEN && !env.VERCEL_TOKEN);
  const start = Date.now();
  const result = await generate(source, cap, path.join(tmp, 'pair'));
  const { checks, record, digest, render } = result;
  assert(!shouldCapture(record, cap, key), 'A repeated input must be a no-op');
  console.log(JSON.stringify({ checks, record, render }));
  summary(
    'Verified ' +
      checks.frames +
      ' distinct 960 × 546 frames and sky crops in ' +
      checks.milliseconds +
      ' ms. ' +
      record.contributions +
      ' merged contributions. Animation ' +
      record.files[0].bytes +
      ' bytes, still ' +
      record.files[1].bytes +
      ' bytes, gallery headroom ' +
      checks.remaining +
      ' bytes. Generation and validation took ' +
      ((Date.now() - start) / 1000).toFixed(2) +
      ' s.',
  );
  output('digest', digest);
}
module.exports = { plan, outputValue };
if (require.main === module)
  command(process.argv[2]).catch((e) => {
    console.error('Showcase stopped.', e.message);
    process.exitCode = 1;
  });
