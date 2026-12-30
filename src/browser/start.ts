// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { bindAction, listeners } from '@/shared/listen';
import { enter } from '@/sky/entrance/gate';
import { mountDiscovery } from '@/sky/village/discovery';
import { listen, preference } from '@/sky/audio/cues';
import { byId } from '@/shared/by-id';
import { mountNight } from '@/sky/night/night';
import { mountPainting } from '@/sky/painting/painting';
import { prepareVisitor } from '@/sky/experience/preparation';
import { reducedMotionQuery } from '@/sky/core/preference';
import { mountArchive } from '@/contributions/archive.browser';
import { mountContact } from '@/profile/contact.browser';
import { mountLightbox } from '@/projects/screenshot.browser';
import { mountEvidence } from '@/evidence/studio.browser';
import { pageDialog } from './dialogs';
import { mountNavigation } from './navigation';

function mountOptional<T>(name: string, mount: () => T): T | undefined {
  try {
    return mount();
  } catch (error) {
    console.warn(name, error);
    return undefined;
  }
}

/** Bind one document. Persisted page transitions reuse its controllers and observers. */
function mountPage() {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  mountOptional('entrance', enter);
  const on = listeners(signal);
  const reduced = matchMedia(reducedMotionQuery);

  const soundButton = listen;
  if (soundButton && preference.name) {
    const loadSound = (press?: Event) => {
      import('@/sky/audio/soundscape')
        .then((audio) => audio.toggle(signal, !press))
        .catch(() => {
          // A failed module import remains failed for the document's lifetime.
          soundButton.hidden = true;
        });
    };
    bindAction(soundButton, signal, loadSound);
    try {
      if (localStorage.getItem(preference.name) === 'on') loadSound();
    } catch {
      /* Private browsing can disable storage. */
    }
  }
  const toggle = byId('motion-toggle');
  const star = byId('send-star');
  let requested = true;
  let suspended = false;
  const motion = () => requested && !reduced.matches;

  // Let native deep-link positioning settle before enabling smooth in-page jumps.
  const root = document.documentElement;
  const classes = document.body.classList;
  if (location.hash && document.readyState !== 'complete') {
    root.style.scrollBehavior = 'auto';
    on(window, 'load', () => {
      requestAnimationFrame(() => {
        root.style.scrollBehavior = '';
      });
    });
  }
  const syncPreference = () => {
    const playing = motion();
    const still = reduced.matches;
    const key = playing ? 'pause' : still ? 'off' : 'resume';
    classes.toggle('motion-off', !playing);
    if (!playing) {
      for (const item of document.querySelectorAll('.reveal.in-view'))
        item.classList.remove('in-view');
    }
    if (toggle) {
      toggle.toggleAttribute('disabled', still);
      toggle.dataset.skyPlaying = String(playing);
      toggle.ariaLabel = toggle.dataset[key] ?? '';
      toggle.title = toggle.dataset[key + 'Title'] ?? '';
    }
    if (star) {
      star.toggleAttribute('disabled', !playing || !night);
      star.title = star.dataset[key] ?? '';
    }
    update();
  };
  const update = () => {
    const modal = !!document.querySelector('dialog[open]');
    if (!modal || !classes.contains('studio-open'))
      root.classList.toggle('modal-gutter', modal && root.clientWidth < innerWidth);
    classes.toggle('studio-open', modal);
    const animate = motion() && !modal && !suspended;
    painting?.setMotion(animate);
    night?.setMotion(animate);
  };

  if (toggle)
    on(toggle, 'click', () => {
      requested = !requested;
      syncPreference();
    });
  on(reduced, 'change', syncPreference);
  const watchDialogs = new MutationObserver(update);
  for (const dialog of document.querySelectorAll('dialog'))
    watchDialogs.observe(dialog, { attributes: true, attributeFilter: ['open'] });

  const credits = byId('credits');
  const notes = pageDialog('colophon', signal);
  const status = byId('notes');
  if (credits && notes && status)
    bindAction(credits, signal, () => {
      notes.show(credits);
      import('./colophon').catch(() => {
        status.hidden = false;
      });
    });
  mountArchive(signal);
  mountContact(signal);
  mountEvidence(signal);
  mountLightbox(signal);
  mountNavigation(motion, signal);
  const night = mountOptional('night', () => mountNight(motion()));
  if (star && night) on(star, 'click', night.send);
  const painting = mountOptional('painting', () =>
    mountPainting(reduced, syncPreference, night?.launchStar),
  );
  if (painting)
    mountOptional('visitor preparation', () => {
      prepareVisitor(painting, signal);
    });
  mountOptional('discovery', () => {
    mountDiscovery(
      (x, y) => painting?.stir(x, y),
      (...args) => !suspended && motion() && (painting?.launchStar(...args) ?? false),
      signal,
    );
  });
  syncPreference();

  on(window, 'pagehide', (event) => {
    // A cached document resumes without running mountPage again. Keep its listeners bound.
    if (event.persisted) {
      suspended = true;
      update();
      return;
    }
    watchDialogs.disconnect();
    lifetime.abort();
    night?.dispose();
    painting?.dispose();
  });
  on(window, 'pageshow', (event) => {
    if (!event.persisted) return;
    suspended = false;
    syncPreference();
  });
}

mountPage();
