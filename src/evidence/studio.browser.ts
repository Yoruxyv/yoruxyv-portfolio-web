// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { bindAction, listeners } from '@/shared/listen';
import { byId } from '@/shared/by-id';
import { pageDialog } from '@/browser/dialogs';

const tabs = (root: Element) => root.querySelectorAll<HTMLElement>('[data-studio-tab]');

function selectTab(root: Element, id: string, focus = false) {
  for (const button of tabs(root)) {
    const active = button.dataset.studioTab === id;
    button.ariaSelected = String(active);
    button.tabIndex = active ? 0 : -1;
    if (active && focus) button.focus();
  }
  if (id === 'lab') {
    for (const observations of root.querySelectorAll<HTMLDetailsElement>(
      '.lab-observations',
    ))
      observations.open = false;
  }
  for (const panel of root.querySelectorAll<HTMLElement>('[data-studio-panel]')) {
    panel.hidden = panel.dataset.studioPanel !== id;
  }
}

function selectOption(
  root: Element,
  selector: 'device' | 'story-version' | 'workers',
  panelKey: 'device-panel' | 'version-panel' | 'worker-stat',
  value: string,
) {
  const attribute = 'data-' + selector;
  const panel = 'data-' + panelKey;
  for (const button of root.querySelectorAll('[' + attribute + ']')) {
    button.ariaPressed = String(button.getAttribute(attribute) === value);
  }
  for (const item of root.querySelectorAll<HTMLElement>('[' + panel + ']')) {
    item.hidden = item.getAttribute(panel) !== value;
  }
}

function bindTabs(content: HTMLElement, on: ReturnType<typeof listeners>) {
  on(content, 'keydown', (event) => {
    const key = ['ArrowRight', 'ArrowLeft', 'Home', 'End'].indexOf(event.key);
    if (key < 0) return;
    const items = [...tabs(content)];
    const position = (items as (EventTarget | null)[]).indexOf(event.target);
    if (position < 0) return;
    const next = [(position + 1) % items.length, position - 1, 0, -1][key];
    const id = items.at(next ?? position)?.dataset.studioTab;
    if (!id) return;
    event.preventDefault();
    selectTab(content, id, true);
  });
}

/** Restore the active device and worker count after replacing the dialog body. */
function bindControls(content: HTMLElement, on: ReturnType<typeof listeners>) {
  let device: string | undefined;
  let workers: string | undefined;
  const current = () =>
    content.querySelector<HTMLElement>('[data-device-panel]:not([hidden])');
  const observations = () =>
    current()?.querySelector<HTMLDetailsElement>('.lab-observations');
  const restore = () => {
    device ??= current()?.dataset.devicePanel;
    if (!device) return;
    selectOption(content, 'device', 'device-panel', device);
    const panel = current();
    if (!panel) return;
    workers ??= panel.querySelector<HTMLElement>('[data-workers][aria-pressed=true]')
      ?.dataset.workers;
    if (workers) selectOption(panel, 'workers', 'worker-stat', workers);
  };

  on(content, 'click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const data = target.closest('button')?.dataset;
    if (!data) return;
    const {
      selectTab: jump,
      studioTab,
      storyVersion,
      device: machine,
      workers: count,
    } = data;
    const tab = jump ?? studioTab;
    if (tab) selectTab(content, tab, !!jump);
    if (storyVersion)
      selectOption(content, 'story-version', 'version-panel', storyVersion);
    if (machine || count) {
      const expanded = observations()?.open;
      device = machine ?? device;
      workers = count ?? workers;
      restore();
      const next = observations();
      if (next) next.open = !!expanded;
    }
  });
  return restore;
}

/** Bind the rendered evidence dialogs for the lifetime of the page signal. */
export function mountEvidence(signal: AbortSignal) {
  const viewer = pageDialog('work-dialog', signal);
  const title = byId('work-title');
  const kicker = byId('work-kicker');
  const content = byId('work-content');
  if (!viewer || !title || !kicker || !content) return;

  const on = listeners(signal);
  const restoreBenchmark = bindControls(content, on);
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    '[data-open-project], [data-open-story]',
  )) {
    const { openProject, openTab } = button.dataset;
    const key = openProject ? 'project-' + openProject : button.id;
    const template = byId('evidence-' + key);
    if (!(template instanceof HTMLTemplateElement)) continue;
    bindAction(button, signal, () => {
      title.textContent = template.dataset.title ?? '';
      kicker.textContent = template.dataset.kicker ?? '';
      content.replaceChildren(template.content.cloneNode(true));
      restoreBenchmark();
      selectTab(content, openTab ?? 'overview');
      viewer.show(button);
    });
  }
  // A first navigation can run the module before CSS :target is available.
  const followStory = () => {
    const id = location.hash.slice(1);
    if (id) {
      const trigger = byId(id);
      if (trigger?.dataset.openStory) trigger.click();
    }
  };
  bindTabs(content, on);
  on(window, 'hashchange', followStory);
  followStory();
  on(viewer.dialog, 'close', () => {
    if (!viewer.dialog.open) content.replaceChildren();
  });
}
