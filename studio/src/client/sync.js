// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { $ } from './ui.js';

export async function readJson(path) {
  const response = await fetch(path, {
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error('Studio data unavailable.');
  return response.json();
}

async function requestRefresh(session) {
  const r = await fetch('/refresh', {
    method: 'POST',
    headers: { 'X-Workbench': session.session },
    signal: AbortSignal.timeout(6000),
  });
  if (!r.ok && r.status !== 409)
    throw Error(
      r.status === 429
        ? 'Wait before refreshing again.'
        : 'Refresh unavailable. Check the local server and GitHub access.',
    );
}

async function waitForObservation(set) {
  for (let n = 0; n < 270; n++) {
    const r = await readJson('/status');
    if (!r.busy) return r;
    set(r.phase + (r.requests ? ' · ' + r.requests + ' reads' : ''));
    await new Promise((done) => setTimeout(done, 3000));
  }
  throw Error('Refresh wait expired. Reopen Studio to check its status.');
}

// Subscribe to successful updates from other editor tabs. No background
// polling unless an explicit refresh is already in flight.
export function syncControls({ session, tell, accept, refreshView, observation }) {
  const bus =
    typeof BroadcastChannel === 'function'
      ? new BroadcastChannel('studio-observations')
      : null;
  let refreshing = false;
  let progress = '';
  function set(value) {
    progress = value;
    if ($('#progress')) $('#progress').textContent = progress;
    const btn = $('[data-do="refresh"]');
    if (btn) {
      btn.disabled = refreshing;
      btn.textContent = refreshing ? 'Refreshing…' : 'Refresh from GitHub';
    }
  }
  async function refresh(resume = false) {
    if (refreshing) return;
    refreshing = true;
    try {
      set('Contacting GitHub…');
      if (!resume) await requestRefresh(session);
      const status = await waitForObservation(set);
      if (status.phase === 'Failed')
        throw Error(status.message || 'GitHub refresh failed.');
      await accept();
      bus?.postMessage('updated');
      set('Latest observation loaded. Draft edits are preserved.');
      tell(progress);
      refreshView();
    } catch (error) {
      set(
        (error.name === 'Error' ? error.message : 'GitHub refresh interrupted.') +
          ' Keeping the current observation.',
      );
      tell(progress);
    } finally {
      refreshing = false;
      set(progress);
    }
  }
  async function checkObservation() {
    try {
      if (!refreshing && (await accept())) {
        refreshView();
        tell('Observation updated in another Workbench tab.');
      }
    } catch (error) {
      tell(error.name === 'Error' ? error.message : 'Refresh data to reconnect.');
    }
  }
  if (bus) bus.onmessage = checkObservation;
  // Cover the interval between fetching the initial data and subscribing,
  // and a document returning from the browser's back/forward cache.
  const resume = () =>
    readJson('/status')
      .then((r) => {
        if (r.busy) return refresh(true);
        if (r.stamp && r.stamp !== observation()) return checkObservation();
      })
      .catch(() => tell('Refresh status unavailable.'));
  void resume();
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) void resume();
  });
  return { refresh, state: () => ({ refreshing, progress }) };
}
