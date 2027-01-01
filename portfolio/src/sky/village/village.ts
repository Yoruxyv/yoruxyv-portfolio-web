// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners, onAbort } from '@/shared/listen';
import { byId } from '@/shared/by-id';
import { bindDialog } from '@/browser/dialogs';
import { bindExperience } from '@/sky/experience/experience-loader';
import { refresh, discovery } from '@/sky/core/memories';
import type { LaunchStar } from '@/sky/painting/painting';
import type * as Keepsake from './keepsake';

/** Pair each button with its controlled dialog and measure its center on activation. */
export function bindVillageWindows(
  windows: Iterable<HTMLButtonElement>,
  launch: LaunchStar,
  signal: AbortSignal,
) {
  const on = listeners(signal);
  on(window, 'pageshow', refresh);
  on(window, 'storage', refresh);
  refresh();
  // Share the first import so simultaneous releases keep their original order.
  let pending: Promise<typeof Keepsake> | undefined;
  discovery.show = (page, unlocked) => {
    const show = () => {
      pending ??= import('./keepsake');
      pending
        .then(({ reveal }) => {
          reveal(page, unlocked, signal);
        })
        .catch(() => {
          // The memory and belfry remain usable without the optional illustration.
          pending = undefined;
        });
    };
    const scene = document.querySelector('dialog[open]');
    if (scene) on(scene, 'close', show, { once: true });
    else show();
  };
  onAbort(signal, () => {
    delete discovery.show;
  });
  for (const button of windows) {
    const dialog = byId(button.getAttribute('aria-controls') ?? '');
    if (!(dialog instanceof HTMLDialogElement)) continue;
    const close = dialog.querySelector<HTMLElement>('.desk-close');
    if (!close) continue;

    const open = bindDialog(dialog, close, signal);
    const visit = bindExperience(dialog, button, close, launch, signal);
    on(button, 'click', (event) => {
      if (dialog.open) return;
      const { x, y, width, height } = button.getBoundingClientRect();
      button.dataset.found = 'true';
      // Keyboard activation has no pointer departure. Leave the dialog and resource path identical.
      delete dialog.dataset.windowFlight;
      dialog.style.setProperty('--desk-star-x', `${x + width / 2}px`);
      dialog.style.setProperty('--desk-star-y', `${y + height / 2}px`);
      open(button);
      if (visit) visit(event.detail > 0);
      else dialog.toggleAttribute('data-window-flight', event.detail > 0);
    });
  }
}
