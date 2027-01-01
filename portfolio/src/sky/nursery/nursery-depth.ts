// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { onAbort } from '@/shared/listen';
import type { Visit } from '@/sky/experience/experience';

type Depth = Pick<Visit, 'dialog' | 'scene' | 'signal'>;

// Run once after the field's size read. CSS owns the portrait touch condition.
// The source is static, integrity-checked NurseryDepth, never a user drawing.
export function prepareDepth({ dialog, scene, signal }: Depth) {
  const covered = () =>
    dialog.open &&
    dialog.dataset.windowFlight === 'journey' &&
    dialog.classList.contains('boarding') &&
    !dialog.classList.contains('landing') &&
    !document.hidden &&
    !signal.aborted;
  if (
    !navigator.maxTouchPoints ||
    !covered() ||
    !getComputedStyle(dialog).getPropertyValue('--flight-depth')
  )
    return;
  const art = scene.querySelector<SVGSVGElement>('svg.nursery-depth');
  if (!art || art.querySelector('script, foreignObject, style, image, use, a, [href]'))
    return;

  const image = document.createElement('img');
  let url = '';
  let timeout = 0;
  const restore = () => {
    clearTimeout(timeout);
    image.onload = image.onerror = null;
    image.remove();
    image.removeAttribute('src');
    art.removeAttribute('data-pending');
    if (url) URL.revokeObjectURL(url);
    url = '';
  };
  try {
    const copy = art.cloneNode(true);
    if (!(copy instanceof SVGSVGElement)) return;
    copy.removeAttribute('class');
    const svg = new XMLSerializer().serializeToString(copy);
    url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    onAbort(signal, restore);
    image.alt = '';
    image.draggable = false;
    image.className = 'nursery-depth';
    image.setAttribute('aria-hidden', 'true');
    image.onerror = restore;
    image.onload = () => {
      if (!covered() || !url) {
        restore();
        return;
      }
      clearTimeout(timeout);
      image.onload = null;
      art.before(image);
      art.removeAttribute('data-pending');
    };
    // Even a stalled decode cannot hide the vector at the start of the fade.
    art.setAttribute('data-pending', '');
    timeout = window.setTimeout(restore, 800);
    image.src = url;
    return restore;
  } catch {
    restore();
    return;
  }
}
