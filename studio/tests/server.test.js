// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { routes } from '../src/server/http.js';
import { start } from '../src/server/start.js';
import {
  withPortfolio,
  regularFile,
  portfolio,
  systemEnvironment,
} from '../src/server/workspace.js';
import {
  currentObservation,
  verifyObservation,
  materialize,
} from '../src/editorial/observations.js';

const host = '127.0.0.1';
async function bind(port = 0) {
  const server = createServer();
  server.listen(port, host);
  await once(server, 'listening');
  return server;
}
async function end(server) {
  const closed = once(server, 'close');
  server.close();
  server.closeAllConnections();
  await closed;
}
test('partial startup releases the editor if the preview socket is occupied', async () => {
  const occupied = await bind();
  const port = occupied.address().port - 1;
  try {
    await assert.rejects(start({ port, offline: true }), /ports occupied/);
    assert(occupied.listening);
    await end(await bind(port));
  } finally {
    await end(occupied);
  }
});
test('cancellation before a build leaves both listeners reusable', async () => {
  const slot = await bind();
  const port = slot.address().port;
  await end(slot);
  await assert.rejects(start({ port, offline: true, signal: AbortSignal.abort() }), {
    name: 'AbortError',
  });
  await end(await bind(port));
  await end(await bind(port + 1));
});

test('failed renders clean private copies without touching authoritative or ignored documents', async () => {
  let generated;
  await assert.rejects(
    withPortfolio(async (work) => {
      generated = work;
      await stat(join(work, 'src/content/projects.json'));
      await assert.rejects(stat(join(work, 'src/profile/live.json')), {
        code: 'ENOENT',
      });
      throw Error('Interrupted build');
    }),
    /Interrupted build/,
  );
  await assert.rejects(stat(generated), { code: 'ENOENT' });
  await assert.rejects(regularFile(portfolio, '../package.json'));
  await assert.rejects(regularFile(portfolio, 'src/missing-content.json'));
  assert(
    !Object.keys(systemEnvironment()).some((k) =>
      /token|auth|secret|vercel|node_options/i.test(k),
    ),
  );
});
test('offline history is a single observation and partial refresh cannot replace it', async () => {
  const initial = await currentObservation(true);
  assert.equal(initial.contributions.source, 'v14');
  assert.equal(initial.profile, undefined);
  await assert.rejects(verifyObservation(initial));
  await assert.rejects(
    materialize(portfolio, { profile: {} }),
    /private preview directory/,
  );
  assert.deepEqual(await currentObservation(true), initial);
});

test('only the editor origin may review and refresh, and file access is allowlisted', async (t) => {
  const editor = await bind();
  const preview = await bind();
  t.after(async () => {
    await end(editor);
    await end(preview);
  });
  const origin = (s) => 'http://' + host + ':' + s.address().port;
  const editorOrigin = origin(editor);
  const previewOrigin = origin(preview);
  let called = 0;
  const state = {
    session: 'unit-session',
    editorOrigin,
    previewOrigin,
    status: { busy: false },
    client: new Map(),
    bundle: {
      data: { built: 'v1', cv: { url: '/approved.pdf' } },
      files: new Map([['/index.html', Buffer.from('portfolio')]]),
    },
    requestRefresh: () => {
      called++;
      return 202;
    },
  };
  editor.on('request', routes(state));
  preview.on('request', routes(state, true));
  assert.equal((await fetch(previewOrigin + '/session.json')).status, 404);
  assert.equal((await fetch(editorOrigin + '/package.json')).status, 404);
  assert.equal(
    (await fetch(editorOrigin + '/data.json', { headers: { Origin: previewOrigin } }))
      .status,
    403,
  );
  const headers = { Origin: editorOrigin, 'X-Workbench': state.session };
  assert.equal(
    (await fetch(editorOrigin + '/refresh', { method: 'POST' })).status,
    403,
  );
  assert.equal(
    (await fetch(previewOrigin + '/refresh', { method: 'POST', headers })).status,
    405,
  );
  assert.equal(called, 0);
  assert.equal(
    (await fetch(editorOrigin + '/refresh', { method: 'POST', headers })).status,
    202,
  );
  assert.equal(called, 1);
  const response = await fetch(editorOrigin + '/review', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ version: 'obsolete' }),
  });
  assert.equal(response.status, 409);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(await (await fetch(previewOrigin)).text(), 'portfolio');
});
