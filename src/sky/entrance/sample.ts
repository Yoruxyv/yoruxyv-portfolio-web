// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// First Light integration, 25 December 2026.
import { stamp } from '@/shared/stamp';
import { onAbort } from '@/shared/listen';

function stroke<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string>,
) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

/** One masked sample, only after the real Visitor pass has relinquished
 * its layer. Share the live SVG inputs without parsing a scene or sound. */
export function* sample(signal: AbortSignal, sealOnly = false) {
  if (
    signal.aborted ||
    !CSS.supports('mask-image:linear-gradient(transparent,transparent)')
  )
    return;
  const host = document.createElement('div');
  host.className = 'vsample gold-flight';
  host.dataset.lightSample = '';
  host.inert = true;
  host.setAttribute('aria-hidden', 'true');
  const paper = document.createElement('div');
  paper.className = 'stock';
  // On a direct visit only the stamp needs paint. Keep its inherited styles.
  if (sealOnly) paper.style.display = 'contents';
  const svg = stroke('svg', { viewBox: stamp.view });
  paper.append(svg);
  host.append(paper);
  onAbort(signal, () => {
    host.remove();
  });
  try {
    document.body.append(host);
    yield;
    svg.append(stroke('circle', stamp.rim));
    yield;
    // The ticket now repeats a filled mark. Only the rim and wave need
    // representative strokes, so there is no dashed circle to prepare.
    svg.append(stroke('path', stamp.wave));
    yield;
    if (sealOnly) return;
    paper.remove();
    const pane = document.createElement('div');
    pane.className = 'trim';
    host.append(pane);
    yield;
    pane.remove();
    for (const name of ['gold-tail', 'bloom']) {
      const light = document.createElement('i');
      light.className = name;
      host.append(light);
    }
    yield;
  } finally {
    host.remove();
  }
}
