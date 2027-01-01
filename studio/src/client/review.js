// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { btn, e, join } from './ui.js';
import { sourceIdentities } from './validate.js';
import { base64, referencedMedia } from './media.js';

function issueLink(x, i) {
  return btn(
    'issue:' + i,
    e(x.message),
    x.level === 'block' ? 'alert' : 'globe',
    'issue ' + x.level,
  );
}
function fields(changes) {
  const files = Map.groupBy(changes, (row) => row.file);
  const value = (v) => e(JSON.stringify(v));
  return join(
    [...files],
    ([
      file,
      rows,
    ]) => `<details class="patch" ${changes.length <= 15 || file.endsWith('/stories.json') ? 'open' : ''}>
 <summary>${e(file)} · ${rows.length}</summary>${join(rows, (row) => `<div class="change"><b>${e(row.path || '/')}</b>${row.before === undefined ? '' : `<code class="del">− ${value(row.before)}</code>`}${row.after === undefined ? '' : `<code class="add">+ ${value(row.after)}</code>`}</div>`)}</details>`,
  );
}
export async function reviewDraft({
  draft,
  model,
  dialog,
  open,
  session,
  data,
  stillCurrent,
}) {
  const issues = model.issues(draft);
  open(
    'Review draft',
    `<p>Temporary draft only. Your portfolio files remain unchanged.</p>
 <div class="issues">${join(issues, issueLink)}</div>
 <div id="source-review" aria-live="polite">Checking the proposed records…</div>
 <div class="modalFoot">${btn('discard', 'Discard draft', 'trash', 'danger')}${btn('close', 'Keep editing', 'back', 'secondary')}</div>`,
    true,
  );
  const root = dialog.querySelector('#source-review');
  const request = new AbortController();
  dialog.addEventListener('close', () => request.abort(), { once: true });
  const stale = () => !dialog.open || !root.isConnected || request.signal.aborted;
  try {
    const images = {};
    for (const img of referencedMedia(model.assets, draft)) {
      if (stale()) return;
      if (!img.lossy && ['WEBP', 'PNG'].includes(img.format))
        images[img.id] = await base64(img.blob);
    }
    if (!stillCurrent()) throw Error();
    const response = await fetch('/review', {
      method: 'POST',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(30000)]),
      headers: { 'X-Workbench': session.session, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        version: data.built,
        draft,
        images,
        sources: sourceIdentities(draft, model),
      }),
    });
    if (stale()) return;
    if (!response.ok) {
      root.textContent =
        response.status === 413
          ? 'Review exceeds the local size limit. Optimize large images first.'
          : 'Cannot review this version. Check the observation and retry. Your draft is intact.';
      return;
    }
    const { issues: policy, changes, valid } = await response.json();
    if (stale()) return;
    if (!stillCurrent()) throw Error();
    const blocked = !valid || issues.some((i) => i.level === 'block');
    root.innerHTML = `<p class="${blocked ? 'bad' : 'gold'}">${blocked ? 'Requires correction' : 'Draft checks passed'} · ${changes.length} projected changes</p>${join(policy, (x) => `<p class="bad">${e(x)}</p>`)}${fields(changes)}<p class="muted">Differences show proposed source values. Files, manual evidence review and publication stay separate.</p>`;
  } catch {
    if (!stale())
      root.textContent =
        'Source checks unavailable. Keep your draft and try Review again.';
  }
}
