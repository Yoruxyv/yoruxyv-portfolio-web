// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { all, attr, link, pick, position, q, repeat, text } from './dom.js';

function details(root, p, targets, lang, benchmark, model = root) {
  const select = (node, key) => pick(node, 'projects', p.id, key);
  text(
    select(q('[data-studio-panel="overview"] .studio-lead', root), 'headline'),
    p.headline[lang],
  );
  text(
    select(q('[data-studio-panel="overview"] .studio-summary', root), 'description'),
    p.copy.description[lang],
  );
  repeat(q('.studio-facts', root), [p.copy.role[lang], ...p.tech], text);
  repeat(
    q('.studio-notes', root),
    p.notes,
    (node, note, i) => {
      text(select(q('h3', node), `notes.${i}.heading`), note.heading[lang]);
      text(select(q('p', node), `notes.${i}.text`), note.text[lang]);
    },
    q('.studio-notes', model),
  );
  link(q('.story-proof a', root), targets.repo);
  repeat(
    q('.studio-source-list', root),
    p.sources,
    (node, source, i) => {
      text(q('strong', node), source.label[lang]);
      text(q('span', node), source.detail[lang]);
      link(select(node, `sources.${i}.target`), targets.sources[i]);
    },
    q('.studio-source-list', model),
  );
  if (!benchmark) text(select(q('.studio-source-note', root), 'scope'), p.scope[lang]);
}

function media(el, p, asset, lang, inspecting) {
  const box = q('.project-media', el);
  box.hidden = !asset;
  if (!asset) return;
  const label = p.shots[0].alt[lang];
  const button = pick(q('[data-inspect]', box), 'projects', p.id, 'caption');
  attr(button, 'data-project-name', p.name);
  const open = inspecting && q('#project-lightbox[open]');
  const image = q('img', button) ?? q('img', q('template', button).content);
  for (const node of [image, open && q('#lightbox-image', open)].filter(Boolean)) {
    attr(node, 'width', asset.width);
    attr(node, 'height', asset.height);
    attr(node, 'src', asset.url);
    attr(node, 'alt', label);
  }
  if (open) {
    text(q('#lightbox-title', open), p.name);
    text(q('#lightbox-caption', open), label);
    open.style.setProperty('--lightbox-ratio', asset.width / asset.height);
  }
  const placeholder = q('svg', button);
  attr(placeholder, 'viewBox', `0 0 ${asset.width} ${asset.height}`);
  attr(placeholder, 'width', asset.width);
  attr(placeholder, 'height', asset.height);
  attr(q('a.project-visual', box), 'href', asset.url);
  text(pick(q('.image-caption', box), 'projects', p.id, 'caption'), label);
}

// Use the actual ProjectTechnologies output (including brand artwork and
// attribution) instead of a second icon library or an external lookup.
function technologyBank({ tech, firstTech, intro }, first) {
  const labels = q('.project-tech', first);
  const marks = new Map(tech.map((name, i) => [name, labels.children[i]]));
  const notice = q('.project-tech-attribution', first)?.cloneNode(true);
  const update = (el, names) => {
    const target = q('.project-tech', el);
    const key = JSON.stringify(names);
    if (target.dataset.labels === key) return;
    target.dataset.labels = key;
    target.replaceChildren(
      ...names.map((name) => {
        const mark = marks.get(name);
        if (mark) return mark.cloneNode(true);
        const label = document.createElement('span');
        label.textContent = name;
        return label;
      }),
    );
    q('.project-tech-attribution', el)?.remove();
    const brands = names.filter((name) => /^(dart|flutter)$/i.test(name));
    if (brands.length && notice) {
      const note = notice.cloneNode(true);
      const trademark = brands
        .map((name) => intro.trademark.replace('{brand}', name))
        .join(' ');
      text(note, trademark + ' ' + intro.flutterDisclaimer);
      target.after(note);
    }
  };
  update(first, firstTech);
  // The same card supplied the mark inventory to Astro's evidence template.
  const template = document.getElementById('evidence-' + first.id);
  const facts = q('.studio-facts', template.content);
  repeat(facts, [facts.firstElementChild.textContent, ...firstTech], text);
  return update;
}

function heading(count, intro, description) {
  const number = count.toLocaleString(document.documentElement.lang);
  text(q('.hero-proof a[href="#projects"] strong'), number);
  const message = count === 4 ? intro.fourHighlighted : intro.highlightedCount;
  text(
    pick(q('#projects .section-heading > p'), 'order', 'section', 'projectIntro'),
    message.replace('{count}', number).replace('{introduction}', () => description),
  );
}

function activity(state) {
  const timeline = q('#recent-work .recent-timeline');
  if (!timeline) return;
  const rows = all('[data-recent-merge]', timeline);
  rows.forEach((row, i) => {
    const id = state.recent[i];
    const project = state.d.projects.find((p) => Number(p.repoId) === id);
    row.closest('li').hidden = project?.recentWork === false;
    if (project) text(q('.recent-meta strong', row), project.name);
  });
  timeline.hidden = rows.every((row) => row.closest('li').hidden);
  let empty = q('#draft-empty-activity');
  if (!empty) {
    empty = document.createElement('p');
    empty.id = 'draft-empty-activity';
    empty.className = 'recent-checked';
    timeline.after(empty);
  }
  empty.hidden = !timeline.hidden;
  text(empty, state.noRecent);
}

export function bindProjects(inventory) {
  const grid = q('.project-grid');
  const tech = technologyBank(inventory, grid.firstElementChild);
  const cards = new Map();
  for (const el of all('.project', grid)) {
    const id = el.id.slice('project-'.length);
    const template = document.getElementById('evidence-' + el.id);
    const benchmark = !!q('[data-studio-panel="lab"]', template.content);
    const labels = [
      ...all('[aria-label]', el),
      q('.studio-tabs', template.content),
    ].map((node) => [node, node.ariaLabel]);
    const name = q('h3', el).textContent;
    cards.set(id, { el, template, name, labels, benchmark });
    el.toggleAttribute('data-away', !inventory.visible.includes(id));
  }
  heading(inventory.visible.length, inventory.intro, inventory.intro.introduction);

  return (state, assets, active, lightbox) => {
    const { lang, d } = state;
    const visible = d.projects.filter((p) => p.shown);
    heading(visible.length, inventory.intro, d.projectIntro[lang]);
    for (const [id, { el }] of cards)
      el.toggleAttribute('data-away', !visible.some((p) => p.id === id));
    visible.forEach((p, i) => {
      const { el, template, name, labels, benchmark } = cards.get(p.id);
      const targets = state.targets[p.id];
      const select = (selector, key) => pick(q(selector, el), 'projects', p.id, key);
      position(grid, el, i);
      el.classList.toggle('project-featured', p.variant === 'featured');
      el.classList.toggle('project-mobile', p.variant === 'portrait');
      text(select('h3', 'name'), p.name);
      for (const key of ['description', 'role', 'kind', 'stage'])
        text(select('.project-' + key, key), p.copy[key][lang]);
      link(select('.project-actions a', 'slug'), targets.repo);
      select('.project-tech', 'tech');
      tech(el, p.tech);
      all('.project-facts dd', el).forEach((node, j) =>
        text(pick(node, 'projects', p.id, 'facts.' + j), p.facts[j][lang]),
      );
      repeat(q('.project-details ul', el), p.details, (node, detail, j) =>
        text(pick(node, 'projects', p.id, 'details.' + j), detail[lang]),
      );
      media(el, p, assets.get(p.shots[0]?.asset), lang, lightbox === p.id);
      for (const [node, label] of labels)
        if (label?.includes(name))
          attr(
            node,
            'aria-label',
            label.replace(name, () => p.name),
          );
      attr(template, 'data-title', p.name);
      details(template.content, p, targets, lang, benchmark);
      if (active === p.id && q('#work-dialog[open]')) {
        text(q('#work-title'), p.name);
        attr(
          q('#work-tabs'),
          'aria-label',
          q('#work-tabs', template.content).ariaLabel,
        );
        details(q('#work-content'), p, targets, lang, benchmark, template.content);
      }
    });
    activity(state);
  };
}
