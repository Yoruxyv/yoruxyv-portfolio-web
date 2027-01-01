// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { all, attr, link, pick, position, q, text } from './dom.js';

// New highlights can use a regular evidence panel, never the specialized
// localization showcase. Bind spare controls before mountEvidence runs.
function storySlots(grid) {
  const cards = all('.story-card[data-open-story]', grid).map((el) => {
    const id = el.dataset.openStory;
    const template = document.getElementById('evidence-story-' + id);
    const specialized = !!q('.localization-scope', template.content);
    return { el, id, template, specialized };
  });
  const regular = cards.find((card) => !card.specialized);
  if (!regular) throw new Error('Missing a standard contribution template.');
  const capacity = cards.length;
  for (let i = 0; i < capacity; i++) {
    // Keep each authored card paired with its own template, date and labels.
    // The underscore cannot collide with an editorial story ID.
    const id = 'draft_' + i;
    const el = regular.el.cloneNode(true);
    const template = regular.template.cloneNode(true);
    el.id = 'story-' + id;
    el.dataset.openStory = id;
    el.setAttribute('data-away', '');
    template.id = 'evidence-story-' + id;
    regular.template.after(template);
    grid.append(el);
    cards.push({ el, id, template, spare: true });
  }
  return cards;
}

function excerpt(panel, version, select, record, value) {
  const old = q('.story-excerpt pre,.story-excerpt p', panel);
  if (old) {
    const tag = record.code ? 'pre' : 'p';
    const node = old.localName === tag ? old : document.createElement(tag);
    if (node !== old) old.replaceWith(node);
    text(select(node, version), value(version));
  }
  const note = q('.story-excerpt-note', panel);
  select(note, 'excerptNote');
  if (note.firstChild?.nodeType !== Node.TEXT_NODE)
    note.prepend(document.createTextNode(''));
  text(note.firstChild, value('excerptNote') + ' ');
  const source = q('a', note);
  const key = version + 'Source';
  link(select(source, key), record.sources[key]);
  source.hidden = !record.sources[key];
}

function details(root, uid, record, pull, lang) {
  const value = (k) => record[k][lang];
  const select = (node, key) => pick(node, 'contrib', uid, key);
  const set = (selector, key) => text(select(q(selector, root), key), value(key));
  set('.story-preamble span:nth-child(2)', 'kind');
  set('.studio-lead', 'headline');
  set('.studio-summary', 'problem');
  text(q('.story-repo', root), pull.slug + ' · #' + pull.number);
  if (!pull.story) {
    const locale = document.documentElement.lang;
    const date = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    text(
      q('.story-preamble span:last-child', root),
      date.format(new Date(pull.day)).replace(/\bSept\b/, 'Sep'),
    );
  }
  all('.story-answer>p', root)
    .slice(0, 2)
    .forEach((node, i) => {
      const key = i ? 'validation' : 'change';
      text(select(node, key), value(key));
    });
  for (const version of ['before', 'after'])
    excerpt(
      q('[data-version-panel="' + version + '"]', root),
      version,
      select,
      record,
      value,
    );
  const links = all('.story-proof a', root);
  link(links[0], pull.href);
  link(links[1], pull.href + '/files');
  if (links[2]) {
    link(select(links[2], 'testSource'), record.sources.testSource);
    links[2].hidden = !record.sources.testSource;
  }
}

function updateCard(slot, uid, pull, story, lang) {
  const { el, template } = slot;
  slot.uid = uid;
  attr(el, 'data-review-uid', uid);
  pick(el, 'contrib', uid, 'title');
  for (const [key, selector] of Object.entries({
    kind: '.story-kind',
    title: 'strong',
    teaser: '.story-teaser',
  }))
    text(pick(q(selector, el), 'contrib', uid, key), story[key][lang]);
  // Leave the sparkle and the original number styling in place.
  const meta = q('.story-bottom>span', el);
  text(meta.firstChild, pull.slug.split('/')[1] + ' · ');
  text(q('.story-number', meta), '#' + pull.number);
  attr(template, 'data-title', story.title[lang]);
  details(template.content, uid, story, pull, lang);
}

export function bindStories() {
  const grid = q('#contributions .story-grid');
  const cards = storySlots(grid);
  return ({ d, pulls, lang }, active) => {
    const selected = new Set();
    q('#contributions .story-shelf').toggleAttribute('data-away', !d.highlights.length);
    text(
      pick(q('.story-shelf-heading p'), 'contrib', '', 'subtitle'),
      d.subtitle[lang],
    );
    d.highlights.forEach((uid, index) => {
      const pull = pulls[uid];
      const record = d.stories[uid];
      const available = cards.filter((c) => c.spare && !selected.has(c));
      const slot =
        cards.find((c) => c.id === pull.story) ??
        available.find((c) => c.uid === uid) ??
        available[0];
      if (!slot) throw new Error('A contribution has no suitable evidence panel.');
      selected.add(slot);
      slot.el.removeAttribute('data-away');
      position(grid, slot.el, index);
      updateCard(slot, uid, pull, record, lang);
      if (active === uid && q('#work-dialog[open]')) {
        text(q('#work-title'), record.title[lang]);
        details(q('#work-content'), uid, record, pull, lang);
      }
    });
    // Detach unused controls after the public module has bound them. They can
    // be restored without rebinding or disturbing an open evidence dialog.
    for (const card of cards) if (!selected.has(card)) card.el.remove();
  };
}
