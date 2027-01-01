// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { GitHubError } from '../../../portfolio/scripts/github/client.ts';
import { render } from '../preview/render.js';
import { readData } from '../editorial/data.js';
import { cacheObservation, currentObservation } from '../editorial/observations.js';
import { refresh } from '../editorial/sync.js';
import { routes, editorFiles } from './http.js';
import { run, withPortfolio } from './workspace.js';

const host = '127.0.0.1';
function listen(handler, port) {
  const server = createServer(
    { requestTimeout: 30000, headersTimeout: 10000 },
    handler,
  );
  server.setTimeout(30000, (socket) => socket.destroy());
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen({ port, host, exclusive: true }, () => {
      server.off('error', reject);
      resolve(server);
    });
  });
}

function stop(server) {
  return new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  });
}

async function reserve(state, requested) {
  const first = requested ?? 4318;
  if (!Number.isInteger(first) || first < 1024 || first > 65534)
    throw Error('Choose a port between 1024 and 65534.');
  const last = requested === undefined ? first + 18 : first;
  for (let port = first; port <= last; port += 2) {
    state.editorOrigin = 'http://' + host + ':' + port;
    state.previewOrigin = 'http://' + host + ':' + (port + 1);
    const servers = [];
    try {
      servers.push(await listen(routes(state), port));
      servers.push(await listen(routes(state, true), port + 1));
      return servers;
    } catch (error) {
      await Promise.all(servers.map(stop));
      if (error.code !== 'EADDRINUSE') throw error;
    }
  }
  throw Error(
    'Studio ports occupied. Try npm run studio -- --port 4330 with two free consecutive ports.',
  );
}

async function build(state, observation, signal) {
  return withPortfolio(async (work) => {
    const bundle = await readData(work, observation);
    const { editorOrigin, previewOrigin } = state;
    bundle.data.previewOrigin = previewOrigin;
    const files = await render({
      work,
      data: bundle.data,
      live: bundle.live,
      editorOrigin,
      previewOrigin,
      run: (args, opts) => run(args, { ...opts, signal }),
    });
    const font = [...files.keys()].find(
      (key) => key.includes('/manrope-variable.') && key.endsWith('.woff2'),
    );
    if (!font || !files.get(bundle.data.cv.url)?.equals(bundle.pdf))
      throw Error('Preview is missing expected assets.');
    return { ...bundle, files, font };
  });
}

export async function start({ port, offline = false, signal } = {}) {
  const controller = new AbortController();
  const lifetime = signal
    ? AbortSignal.any([controller.signal, signal])
    : controller.signal;
  const state = {
    client: await editorFiles(),
    session: randomBytes(32).toString('hex'),
    status: { busy: false, phase: 'Idle' },
  };
  const servers = await reserve(state, port);
  let updating,
    closing,
    nextRefresh = 0;
  function close() {
    if (!closing) {
      controller.abort();
      closing = Promise.all([...servers.map(stop), updating]).then(() => {});
    }
    return closing;
  }
  lifetime.addEventListener(
    'abort',
    () => {
      if (!controller.signal.aborted) void close();
    },
    { once: true },
  );
  try {
    lifetime.throwIfAborted();
    state.bundle = await build(state, await currentObservation(offline), lifetime);
    lifetime.throwIfAborted();
  } catch (error) {
    await close();
    throw error;
  }

  async function update() {
    try {
      const observation = await refresh(lifetime, (step) =>
        Object.assign(state.status, step),
      );
      state.status.phase = 'Rendering the new observation';
      const next = await build(state, observation, lifetime);
      lifetime.throwIfAborted();
      await cacheObservation(observation);
      // Keep the currently served files and observation together, even on failure.
      state.bundle = next;
      state.status = { busy: false, phase: 'Complete' };
    } catch (error) {
      state.status = {
        busy: false,
        phase: 'Failed',
        message:
          error instanceof GitHubError
            ? error.message
            : 'Refresh interrupted. Check GitHub access and local inputs.',
      };
    }
  }
  state.requestRefresh = () => {
    if (state.status.busy) return 409;
    if (Date.now() < nextRefresh) return 429;
    nextRefresh = Date.now() + 60000;
    state.status = { busy: true, phase: 'Starting' };
    updating = update();
    return 202;
  };
  return {
    editorOrigin: state.editorOrigin,
    previewOrigin: state.previewOrigin,
    close,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'])
    process.once(signal, cancel);
  try {
    const { values } = parseArgs({
      options: { port: { type: 'string' }, offline: { type: 'boolean' } },
    });
    const started = performance.now();
    console.log('Building a private preview of the portfolio…');
    const { editorOrigin } = await start({
      port: values.port === undefined ? undefined : Number(values.port),
      offline: values.offline,
      signal: controller.signal,
    });
    console.log(
      'Portfolio Studio ready in ' + Math.round(performance.now() - started) + ' ms',
    );
    console.log('Workbench  ' + editorOrigin + '/');
    console.log('Standalone ' + editorOrigin + '/preview');
    console.log('Temporary drafts only. Press Ctrl+C to stop both listeners.');
  } catch (error) {
    if (!controller.signal.aborted) {
      const message =
        /^(Studio ports occupied|Choose a port|Missing tracked|Incomplete Workbench|Preview is missing|Unexpected public)/.test(
          error.message,
        )
          ? error.message
          : 'Check npm ci, the portfolio sources, translation catalogs and media. Use --offline for bundled history.';
      console.error('Studio could not start. ' + message);
      process.exitCode = 1;
    }
  }
}
