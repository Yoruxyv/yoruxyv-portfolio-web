// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { $, join } from './ui.js';
import { fmt } from './model.js';
const MB = 1024 * 1024;
function inspectPng(view, chunk) {
  for (let i = 8; i + 12 <= view.byteLength; i += 12 + view.getUint32(i))
    if (chunk(i + 4) === 'acTL') throw Error('Choose a still PNG.');
  return ['PNG', view.getUint32(16), view.getUint32(20)];
}
function inspectWebp(view, chunk) {
  const u32 = (i) => view.getUint32(i, true);
  if (chunk === 'VP8X') {
    if (view.getUint8(20) & 2) throw Error('Animated WebP is unsupported.');
    return ['WEBP', (u32(24) & 0xffffff) + 1, (u32(27) & 0xffffff) + 1];
  }
  if (chunk === 'VP8L')
    return ['WEBP', (u32(21) & 0x3fff) + 1, ((u32(21) >>> 14) & 0x3fff) + 1];
  if (chunk === 'VP8 ')
    return [
      'WEBP',
      view.getUint16(26, true) & 0x3fff,
      view.getUint16(28, true) & 0x3fff,
    ];
}
function inspectJpeg(view) {
  let i = 2;
  while (i + 9 < view.byteLength && view.getUint8(i) === 255) {
    const marker = view.getUint8(i + 1);
    if ([192, 193, 194].includes(marker))
      return ['JPEG', view.getUint16(i + 7), view.getUint16(i + 5)];
    i += 2 + view.getUint16(i + 2);
  }
}
export function inspect(b) {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const chunk = (i) => String.fromCharCode(...b.subarray(i, i + 4));
  if (view.getUint32(0) === 0x89504e47 && chunk(12) === 'IHDR')
    return inspectPng(view, chunk);
  let result;
  if (chunk(0) === 'RIFF' && chunk(8) === 'WEBP') result = inspectWebp(view, chunk(12));
  else if (view.getUint16(0) === 0xffd8) result = inspectJpeg(view);
  if (!result) throw Error('Choose a valid, still PNG, WebP or JPEG.');
  return result;
}
export async function ingest(file, pixels) {
  if (!file || file.size < 24 || file.size > 16 * MB)
    throw Error('Choose a still image under the 16 MiB review limit.');
  const b = new Uint8Array(await file.arrayBuffer());
  let info;
  try {
    info = inspect(b);
  } catch (err) {
    if (err instanceof RangeError)
      throw Error('Incomplete image header.', { cause: err });
    throw err;
  }
  const [format, width, height] = info;
  if (!width || !height || width * height > pixels || Math.max(width, height) > 16384)
    throw Error(
      'Exceeds the ' +
        Math.round(pixels / 1e6) +
        ' MP limit or preview canvas maximum.',
    );
  const blob = new Blob([b], { type: 'image/' + format.toLowerCase() });
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    throw Error('Could not decode this image. Try another file.');
  }
  try {
    if (bitmap.width * bitmap.height !== width * height)
      throw Error('Unexpected dimensions. Please use another image.');
    return {
      id: 'img-' + crypto.randomUUID().slice(0, 12),
      file: file.name.slice(0, 240) || 'Clipboard image',
      bytes: blob.size,
      format,
      width: bitmap.width,
      height: bitmap.height,
      url: URL.createObjectURL(blob),
      blob,
    };
  } finally {
    bitmap.close();
  }
}
export function release(a) {
  if (a && !a.original) URL.revokeObjectURL(a.url);
}
const options = (values) =>
  join(values, ([v, label]) => `<option value="${v}">${label}</option>`);
const slider = (name, label, min, max, initial) =>
  `<label>${label}<output for="${name}">${initial}%</output><input type="range" id="${name}" min="${min}" max="${max}" value="${initial}"></label>`;
export async function crop(asset, pixels, session, dialog, open, done) {
  open(
    'Crop & optimize',
    `<div class="cropgrid">
 <div class="compare"><figure><figcaption>Before · ${asset.width} × ${asset.height} · ${fmt(asset.bytes)}</figcaption><div class="sourcepic"><img id="original" alt="Current screenshot" src="${asset.url}"><i id="cross"></i></div></figure>
 <figure><figcaption id="after">Draft</figcaption><canvas id="canvas"></canvas></figure></div>
 <div class="settings"><p>Click the original to set the focus, or use the sliders.</p>
 <label>Aspect ratio<select id="ratio">${options([
   ['0', 'Original'],
   [16 / 9, '16 : 9'],
   [4 / 3, '4 : 3'],
   [1, 'Square'],
   [9 / 16, '9 : 16'],
 ])}</select></label>
 ${slider('zoom', 'Zoom', 100, 350, 100)}${slider('fx', 'Horizontal focus', 0, 100, 50)}${slider('fy', 'Vertical focus', 0, 100, 50)}
 <label>Maximum width (px)<input type="number" id="maxw" min="1" max="16384" value="${asset.width}"></label>
 <label>Output<select id="format">${options([...(session.lossless ? [['sharp', 'WebP · lossless']] : []), ['png', 'PNG'], ['webp', 'WebP · lossy preview']])}</select></label>
 <div id="qualityRow" hidden>${slider('quality', 'WebP quality', 25, 100, 84)}</div>
 <p class="hint">A crop or resize creates a new original. Lossless checks compare against that canvas.</p></div></div>
 <div class="modalFoot"><span id="result" role="status">Preparing…</span><button class="primary" id="apply" disabled>Use edited copy</button></div>`,
    true,
  );
  const img = $('#original'),
    canvas = $('#canvas'),
    apply = $('#apply'),
    result = $('#result');
  const read = (id) => Number($('#' + id).value);
  let seq = 0,
    ready = null,
    timer,
    request;
  dialog.addEventListener(
    'close',
    () => {
      ++seq;
      clearTimeout(timer);
      request?.abort();
      release(ready);
      ready = null;
    },
    { once: true },
  );
  function paint() {
    const n = ++seq;
    clearTimeout(timer);
    request?.abort();
    release(ready);
    ready = null;
    apply.disabled = true;
    const r = read('ratio') || asset.width / asset.height,
      z = read('zoom') / 100;
    const w = Math.min(asset.width, asset.height * r) / z,
      h = w / r;
    const x = Math.max(
      0,
      Math.min(asset.width - w, (asset.width * read('fx')) / 100 - w / 2),
    );
    const y = Math.max(
      0,
      Math.min(asset.height - h, (asset.height * read('fy')) / 100 - h / 2),
    );
    const fmtName = $('#format').value;
    $('#qualityRow').hidden = fmtName !== 'webp';
    for (const input of dialog.querySelectorAll('[type=range]'))
      input.previousElementSibling.textContent = input.value + '%';
    $('#cross').style.left = read('fx') + '%';
    $('#cross').style.top = read('fy') + '%';
    if (!$('#maxw').checkValidity() || read('maxw') < 1) {
      result.textContent = 'Enter a positive maximum width.';
      return;
    }
    canvas.width = Math.max(1, Math.floor(Math.min(w, read('maxw'))));
    canvas.height = Math.max(1, Math.round(canvas.width / r));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x, y, w, h, 0, 0, canvas.width, canvas.height);
    $('#after').textContent = 'After · ' + canvas.width + ' × ' + canvas.height;
    result.textContent = 'Measuring output…';
    timer = setTimeout(async () => {
      try {
        let blob = await new Promise((resolve) =>
          canvas.toBlob(
            resolve,
            fmtName === 'webp' ? 'image/webp' : 'image/png',
            read('quality') / 100,
          ),
        );
        if (n !== seq) return;
        if (!blob || blob.size > 16 * MB)
          throw Error('Canvas too large. Reduce its width.');
        if (fmtName === 'sharp') {
          request = new AbortController();
          const response = await fetch('/lossless', {
            method: 'POST',
            headers: { 'Content-Type': 'image/png', 'X-Workbench': session.session },
            body: blob,
            signal: AbortSignal.any([request.signal, AbortSignal.timeout(20000)]),
          });
          if (!response.ok)
            throw Error('Lossless conversion unavailable. Select PNG or retry.');
          blob = await response.blob();
        }
        if (n !== seq) return;
        const a = await ingest(
          new File([blob], 'edited.' + (fmtName === 'png' ? 'png' : 'webp'), {
            type: blob.type,
          }),
          pixels,
        );
        if (n !== seq) {
          release(a);
          return;
        }
        ready = a;
        ready.lossy = fmtName === 'webp' && a.format === 'WEBP';
        ready.parent = asset.id;
        result.textContent =
          fmt(a.bytes) +
          ' · ' +
          Math.round((100 * (a.bytes - asset.bytes)) / asset.bytes) +
          '% change' +
          (ready.lossy ? ' · preview only' : '');
        apply.disabled = false;
      } catch (err) {
        if (n === seq) result.textContent = err.message;
      }
    }, 260);
  }
  img.addEventListener('click', (ev) => {
    const b = img.getBoundingClientRect();
    $('#fx').value = (100 * (ev.clientX - b.left)) / b.width;
    $('#fy').value = (100 * (ev.clientY - b.top)) / b.height;
    paint();
  });
  apply.onclick = () => {
    if (!ready) return;
    const a = ready;
    ready = null;
    done(a);
  };
  try {
    await img.decode();
    if (!dialog.open || !img.isConnected) return;
    $('.settings').addEventListener('input', paint);
    paint();
  } catch {
    result.textContent = 'Preview failed to decode. Close and try another file.';
  }
}

// Undo and redo keep references, not copies of file bytes. Unreachable media
// leave the picker immediately and release their blob URLs.
export function collectMedia(assets, drafts) {
  const keep = new Set();
  for (const draft of drafts)
    for (const p of draft.projects) for (const shot of p.shots) keep.add(shot.asset);
  for (const [id, a] of assets)
    if (!a.original && !keep.has(id)) {
      release(a);
      assets.delete(id);
    }
}
export function referencedMedia(assets, draft) {
  const ids = new Set(draft.projects.flatMap((p) => p.shots.map((s) => s.asset)));
  return [...ids].map((id) => assets.get(id)).filter((asset) => !asset.original);
}
export function base64(blob) {
  return new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = () => no(Error('Could not read draft image.'));
    r.readAsDataURL(blob);
  });
}
