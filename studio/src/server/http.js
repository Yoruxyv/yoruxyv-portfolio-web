// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
import { readdir, readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import sharp from 'sharp';
import { regularFile, studio } from './workspace.js';
import { review } from '../editorial/review.js';

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
  '.xml': 'application/xml',
  '.glsl': 'text/plain',
  '.pdf': 'application/pdf',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
};
export async function editorFiles() {
  const directory = join(studio, 'src/client');
  const files = new Map();
  for (const name of await readdir(directory)) {
    if (
      !/^(?:index\.html|mark\.svg|[a-z-]+\.(?:js|css))$/.test(name) ||
      name.startsWith('bridge.')
    )
      continue;
    files.set('/' + name, await readFile(await regularFile(directory, name)));
  }
  for (const key of ['/index.html', '/app.js', '/site.js', '/style.css'])
    if (!files.has(key)) throw Error('Incomplete Workbench client.');
  return files;
}

function policy(preview, other) {
  const common =
    "default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self' blob:; ";
  return (
    common +
    (preview
      ? "script-src 'self' 'unsafe-inline'; media-src 'self' blob:; worker-src 'self' blob:; frame-ancestors " +
        other
      : "script-src 'self'; object-src 'self' blob:; frame-src 'self' blob: " +
        other +
        "; frame-ancestors 'none'")
  );
}

async function readBody(request, max) {
  const expected = Number(request.headers['content-length']);
  if (!Number.isSafeInteger(expected) || expected < 1 || expected > max) return;
  const chunks = [];
  let count = 0;
  for await (const chunk of request) {
    count += chunk.length;
    if (count > expected) return;
    chunks.push(chunk);
  }
  if (count === expected) return Buffer.concat(chunks);
}

export async function lossless(bytes, pixels) {
  const codec = (b) =>
    sharp(b, { limitInputPixels: pixels, failOn: 'warning' }).timeout({ seconds: 12 });
  const meta = await codec(bytes).metadata();
  if (meta.format !== 'png' || (meta.pages ?? 1) !== 1)
    throw Error('Expected a single PNG.');
  const result = await codec(bytes).webp({ lossless: true, effort: 5 }).toBuffer();
  const rgba = (b) => codec(b).ensureAlpha().raw().toBuffer();
  if (!(await rgba(bytes)).equals(await rgba(result))) throw Error('Pixel mismatch.');
  return result;
}

// No request parameter is ever used as a file path or subprocess argument.
export function routes(state, preview = false) {
  const { editorOrigin, previewOrigin, session } = state;
  const origin = preview ? previewOrigin : editorOrigin;
  const csp = policy(preview, preview ? editorOrigin : previewOrigin);
  let processing = false;
  async function post(req, path, bundle, send, json) {
    const { headers } = req;
    const { data } = bundle;
    if (headers.origin !== origin || headers['x-workbench'] !== session)
      return send(403);
    if (path === '/refresh') {
      const code = state.requestRefresh();
      return json(state.status, code);
    }
    if (!['/lossless', '/review'].includes(path)) return send(404);
    const image = path === '/lossless';
    if (headers['content-type'] !== (image ? 'image/png' : 'application/json'))
      return send(415);
    if (processing) return send(429);
    processing = true;
    try {
      const bytes = await readBody(req, (image ? 16 : 24) * 1024 * 1024);
      if (!bytes) return send(413);
      if (image)
        return send(200, await lossless(bytes, data.limits.pixels), 'image/webp');
      const input = JSON.parse(bytes.toString('utf8'));
      if (input?.version !== data.built) return send(409);
      const report = await review(bundle, input);
      if (bundle !== state.bundle) return send(409);
      return json(report);
    } finally {
      processing = false;
    }
  }

  return async function serve(req, res) {
    const send = (status, bytes, type = 'text/plain') => {
      res.writeHead(status, {
        'Content-Type': type,
        'Cache-Control': 'no-store',
        'Content-Security-Policy': csp,
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex',
        'Cross-Origin-Resource-Policy': preview ? 'same-site' : 'same-origin',
      });
      res.end(bytes);
    };
    const json = (value, code = 200) =>
      send(code, JSON.stringify(value), types['.json']);
    const file = (path, bytes) =>
      bytes
        ? send(200, bytes, types[extname(path)] ?? 'application/octet-stream')
        : send(404);
    try {
      const { headers, method } = req;
      if (
        req.socket.remoteAddress !== '127.0.0.1' ||
        'http://' + headers.host !== origin
      )
        return send(403);
      const path = req.url.split('?')[0];
      const bundle = state.bundle;
      if (!bundle) return send(503, 'Preparing the portfolio…');
      const { data, files } = bundle;
      if (preview) {
        if (!['GET', 'HEAD'].includes(method)) return send(405);
        const key = path.endsWith('/') ? path + 'index.html' : path;
        return file(key, files.get(key));
      }
      if (
        !['none', 'same-origin', undefined].includes(headers['sec-fetch-site']) &&
        !['/', '/preview'].includes(path)
      )
        return send(403);
      if (headers.origin && headers.origin !== origin) return send(403);
      if (method === 'POST') return await post(req, path, bundle, send, json);
      if (!['GET', 'HEAD'].includes(method)) return send(405);
      if (path === '/session.json') return json({ session, lossless: true });
      if (path === '/data.json') return json(data);
      if (path === '/status') return json({ ...state.status, stamp: data.built });
      if (path === data.cv.url) return file(path, bundle.pdf);
      if (path === '/font.woff2') return file(path, files.get(bundle.font));
      if (path.startsWith('/media/')) return file(path, files.get(path));
      const key = path === '/' || path === '/preview' ? '/index.html' : path;
      return file(key, state.client.get(key));
    } catch {
      if (!res.headersSent)
        send(422, 'Could not validate these inputs. Check the fields and try again.');
      else res.destroy();
    }
  };
}
