// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const process = require('node:process');
const { hash, repositoryRoot } = require('./contract.cjs');
const { normalizeManifest } = require('./generate.cjs');

test('only the initial showcase finding is ignored in history and the checkout', (t) => {
  const initial = '70c3ea2a9e7ed35660e3cdcaf30af7f4261bd3e3';
  const ignore = path.join(repositoryRoot, '.gitleaksignore');
  assert.equal(
    fs.readFileSync(ignore, 'utf8').trim(),
    initial + ':current/manifest.json:generic-api-key:3',
  );

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'showcase-scan-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const checkout = path.join(tmp, 'checkout');
  const history = path.join(tmp, 'history.git');
  const report = path.join(tmp, 'report.json');
  function scan(mode, folder, expected) {
    const result = spawnSync(
      process.env.GITLEAKS_BINARY || 'gitleaks',
      [
        mode,
        '--redact',
        '--no-banner',
        '--config',
        path.join(repositoryRoot, '.gitleaks.toml'),
        '--gitleaks-ignore-path',
        ignore,
        '--report-format',
        'json',
        '--report-path',
        report,
        folder,
      ],
      { timeout: 30000 },
    );
    if (result.error) throw result.error;
    assert.equal(result.status, expected);
    const findings = JSON.parse(fs.readFileSync(report, 'utf8'));
    if (!expected) assert.deepEqual(findings, []);
    return findings;
  }

  // Synthetic values only. Exercise the real pinned scanner with the repository
  // configuration, including the exact same file, rule and line in another commit.
  const legacy = { version: 1, key: hash('synthetic legacy credential') };
  const clean = normalizeManifest(legacy);
  function write(name, data) {
    const file = path.join(checkout, name, 'manifest.json');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
  }
  write('current', clean);
  scan('dir', checkout, 0);
  write('current', legacy);
  write('previous', { ...clean, token: 'ghp_' + hash('synthetic PAT').slice(0, 36) });
  fs.writeFileSync(path.join(checkout, 'settings.env'), 'API_KEY=' + hash('outside'));

  // An isolated bare repository keeps the fixture out of the actual Git history.
  fs.mkdirSync(history);
  function git(...args) {
    return execFileSync('git', args, {
      cwd: history,
      encoding: 'utf8',
      timeout: 10000,
    }).trim();
  }
  git('init', '--bare', '--quiet');
  git('--work-tree=' + checkout, 'add', '--all');
  const oid = git(
    '-c',
    'user.name=Test',
    '-c',
    'user.email=test@example.invalid',
    'commit-tree',
    git('write-tree'),
    '-m',
    'Synthetic scanner fixture',
  );
  git('update-ref', 'refs/heads/fixture', oid);
  for (const [mode, folder] of [
    ['dir', checkout],
    ['git', history],
  ]) {
    const results = scan(mode, folder, 1);
    for (const [file, rule, line] of [
      ['current/manifest.json', 'generic-api-key', 3],
      ['previous/manifest.json', 'github-pat', 4],
      ['settings.env', 'generic-api-key', 1],
    ]) {
      assert(
        results.some(
          (r) =>
            r.File.replaceAll('\\', '/').endsWith(file) &&
            r.RuleID === rule &&
            r.StartLine === line &&
            (mode === 'dir' || r.Commit === oid),
        ),
        mode + ' failed to detect ' + rule + ' in ' + file,
      );
    }
  }
});
