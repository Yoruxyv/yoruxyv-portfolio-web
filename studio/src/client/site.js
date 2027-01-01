// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { $ } from './ui.js';
import { resolveTarget } from './project-record.js';

const home = (lang) => (lang === 'en' ? '/' : '/' + lang + '/');
const routePattern = /^\/(?:(id|zh)\/)?(?:engineering\/|privacy\/|lost\/)?$/;

export function renderer(
  data,
  onPick,
  onStatus,
  escape,
  onRoute,
  onTime,
  onObservation,
) {
  const origin = data.previewOrigin;
  const stage = $('#stage');
  const device = $('#device');
  const waiting = $('#waiting');
  let latest;
  let route = '/';
  let frame;
  let page;
  let overflow = false;
  let rev = 0;
  let pendingReset = false;
  let jumpOnReady = false;
  let timeout;
  let mismatch;
  const known = new Set();

  function size() {
    if (!latest || !stage.clientWidth) return;
    const w = stage.clientWidth - 12;
    const h = stage.clientHeight - 12;
    const width = latest.fit ? Math.max(1120, w) : latest.width;
    const scale = Math.min(1, w / width, latest.fit ? 1 : h / latest.height);
    if (scale <= 0) return;
    const height = latest.fit ? Math.round(h / scale) : latest.height;
    device.style.width = width * scale + 'px';
    device.style.height = height * scale + 'px';
    Object.assign(frame.style, {
      width: width + 'px',
      height: height + 'px',
      transform: 'scale(' + scale + ')',
    });
    onStatus(scale, overflow, width, height);
  }

  function load(path, jump = false) {
    page = null;
    jumpOnReady = jump;
    route = path;
    frame = document.createElement('iframe');
    frame.title = 'Live portfolio';
    frame.allow = 'fullscreen';
    frame.setAttribute(
      'sandbox',
      'allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox allow-downloads',
    );
    frame.src = origin + route;
    // A distinct WindowProxy makes a late ready event from an earlier
    // language, observation or navigation unambiguously stale.
    device.replaceChildren(frame);
    waiting.hidden = false;
    waiting.textContent = 'Opening portfolio…';
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      if (!page)
        waiting.textContent = 'The portfolio did not respond. Try Restart preview.';
    }, 18000);
    size();
  }

  function send(message) {
    frame.contentWindow.postMessage({ ...message, page }, origin);
  }

  function deliver(jump = false) {
    if (!page) {
      jumpOnReady ||= jump;
      return;
    }
    const d = latest.before ? latest.baseline : latest.draft;
    const assets = {};
    const targets = {};
    const kept = new Set();
    for (const p of d.projects) {
      targets[p.id] = {
        repo: resolveTarget(p, 'repository', data),
        sources: p.sources.map((s) => resolveTarget(p, s.target, data)),
      };
      for (const { asset: id } of p.shots) {
        const item = latest.assets[id];
        if (!item) continue;
        kept.add(id);
        if (!known.has(id)) assets[id] = item;
      }
    }
    known.clear();
    for (const id of kept) known.add(id);
    const pulls = Object.fromEntries(
      d.highlights.map((uid) => [uid, latest.pulls[uid]]),
    );
    send({
      kind: 'draft',
      rev: ++rev,
      stamp: latest.stamp,
      lang: latest.lang,
      d,
      assets,
      targets,
      pulls,
      focus: jump && latest.follow ? latest.focus : '',
      follow: latest.follow,
      profileBase: latest.baseline.profile,
      pick: !latest.before && latest.pick,
      recent: data.recent,
      noRecent: data.texts[latest.lang].experience.noRecentWork,
    });
  }

  // A manual refresh can finish between the editor's data request and the
  // frame's navigation. Never combine two observations. Reconcile once per
  // mismatch, then let the user retry explicitly if the server moved again.
  async function reconcileFrame(version) {
    page = null;
    waiting.hidden = false;
    waiting.textContent = 'The observation changed. Restart preview to reconnect.';
    const key = data.built + '/' + version;
    if (key === mismatch) return;
    mismatch = key;
    const previous = frame;
    try {
      await onObservation();
      if (previous === frame && latest.version === data.built) load(route, jumpOnReady);
    } catch {
      if (previous === frame)
        waiting.textContent =
          'Could not confirm the current observation. Restart preview to retry.';
    }
  }
  function receive(event) {
    if (event.origin !== origin || event.source !== frame?.contentWindow) return;
    const m = event.data;
    if (m?.kind === 'ready') {
      const routeMatch = routePattern.exec(m.path);
      if (
        !routeMatch ||
        (routeMatch[1] ?? 'en') !== m.lang ||
        typeof m.page !== 'string'
      )
        return;
      route = m.path;
      clearTimeout(timeout);
      if (m.version !== data.built || latest.version !== data.built) {
        void reconcileFrame(m.version);
        return;
      }
      mismatch = undefined;
      page = m.page;
      known.clear();
      if (pendingReset) {
        pendingReset = false;
        send({ kind: 'reset' });
        return;
      }
      const jump = jumpOnReady;
      jumpOnReady = false;
      if (latest.lang !== m.lang) {
        latest = { ...latest, lang: m.lang };
        onRoute(m.lang);
      } else deliver(jump);
      return;
    }
    if (!page || m?.page !== page) return;
    if (m.kind === 'select' && latest.pick && !latest.before)
      onPick(m.group, m.id, m.key);
    else if (m.kind === 'escape') escape();
    else if (m.kind === 'error') {
      waiting.hidden = false;
      waiting.textContent =
        'Draft preview paused. Restart preview to reload the page. Your edits are intact.';
    } else if (m.kind === 'paint' && m.rev === rev) {
      waiting.hidden = true;
      overflow = m.overflow;
      size();
      if (m.stamp) onTime(performance.now() - m.stamp);
    }
  }

  function update(state, jump = false) {
    const old = latest;
    latest = state;
    if (
      !old ||
      state.lang !== old.lang ||
      state.generation !== old.generation ||
      (jump && state.follow && route !== home(state.lang))
    ) {
      const suffix =
        jump && state.follow ? '' : route.replace(/^\/(?:(?:id|zh)\/)?/, '');
      load(home(state.lang) + suffix, jump);
    } else {
      deliver(jump);
      size();
    }
  }
  update.restart = (reset = false) => {
    if (!latest) return;
    mismatch = undefined;
    if (reset && page) send({ kind: 'reset' });
    else {
      pendingReset = reset;
      load(reset ? home(latest.lang) : route, !reset);
    }
  };
  update.visit = (dest) => {
    if (latest)
      load(home(latest.lang) + (dest === 'engineering' ? 'engineering/' : ''));
  };
  const observer = new ResizeObserver(size);
  observer.observe(stage);
  window.addEventListener('message', receive);
  update.dispose = () => {
    latest = null;
    page = null;
    clearTimeout(timeout);
    observer.disconnect();
    window.removeEventListener('message', receive);
    frame?.remove();
    frame = null;
  };
  return update;
}
