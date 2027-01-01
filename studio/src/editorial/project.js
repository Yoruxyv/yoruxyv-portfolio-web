// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
import { storyFields, profileFields, same } from '../client/model.js';
import { uidForStory } from '../client/identity.js';
import { folder } from './data.js';

// Workbench groups hidden cards at the bottom. Keep their real catalog slots
// and all non-card records intact when projecting the visible order.
function projectCatalog(source, draft, translate) {
  const projects = source.projects;
  translate(projects.introduction, draft.projectIntro);
  const rows = new Map(draft.projects.map((p) => [p.id, p]));
  const visible = draft.projects.filter((p) => p.shown);
  const records = new Map(projects.projects.map((record) => [record.id, record]));
  projects.projects = projects.projects.map((record) => {
    const own = rows.get(record.id);
    if (!own) return record;
    const row = own.shown ? visible.shift() : own;
    const next = structuredClone(records.get(row.id));
    next.id = row.editorialId;
    next.name = row.name;
    next.highlighted = row.shown;
    next.recentWork = row.recentWork;
    next.repository = {
      id: /^[1-9]\d*$/.test(row.repoId) ? Number(row.repoId) : row.repoId,
      slug: row.slug,
    };
    const card = next.card;
    card.tech = row.tech;
    card.variant = row.variant;
    for (const [key, values] of Object.entries(row.copy)) translate(card[key], values);
    for (const key of ['headline', 'scope']) translate(card[key], row[key]);
    for (const [i, values] of row.facts.entries()) translate(card.facts[i], values);
    const shot = row.shots[0];
    if (shot) {
      translate(card.caption, shot.alt);
      if (source.screenshots.some((s) => s.name === shot.asset))
        card.screenshot = shot.asset;
    } else card.screenshot = '';
    for (const group of ['details', 'notes', 'sources']) {
      const existing = card[group];
      card[group] = row[group].map((item, index) => {
        const id = row.rowKeys[group][index];
        const ref = existing[id];
        const field = (key, values) => {
          const original = key ? ref?.[key] : ref;
          const name =
            original ??
            '@i18n:projects.' +
              [row.id, group, id, key].filter((k) => k !== '').join('.');
          translate(name, values);
          return name;
        };
        if (group === 'details') return field('', item);
        if (group === 'notes')
          return {
            heading: field('heading', item.heading),
            text: field('text', item.text),
          };
        return {
          label: field('label', item.label),
          detail: field('detail', item.detail),
          target: item.target,
        };
      });
    }
    return next;
  });
}

function projectStories(source, draft, model, translate, issues) {
  const catalog = source.stories;
  translate(catalog.subtitle, draft.subtitle);
  const original = new Map(
    [...source.retired, ...catalog.stories].map((s) => [
      uidForStory(s),
      structuredClone(s),
    ]),
  );
  for (const [uid, story] of Object.entries(draft.stories)) {
    if (!draft.highlights.includes(uid) && !same(model.initial.stories[uid], story))
      issues.push(
        'Unselected story #' +
          model.pulls[uid].number +
          ' stays in this draft only. The source collection contains selected stories.',
      );
  }
  catalog.stories = draft.highlights.map((uid) => {
    const pull = model.pulls[uid];
    const draftStory = draft.stories[uid];
    const generated =
      'pull-' + pull.slug.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + pull.number;
    const record = original.get(uid) ?? {
      id: generated,
      repository: pull.slug,
      number: pull.number,
      date: pull.day,
    };
    record.code = draftStory.code;
    for (const [key, value] of Object.entries(draftStory.sources)) {
      if (key === 'testSource' && !value && !Object.hasOwn(record, key)) continue;
      record[key] = key === 'testSource' && !value ? null : value;
    }
    for (const key of Object.keys(storyFields)) {
      // The bilingual localization example uses literal source excerpts.
      if (record[key] !== undefined && !record[key].startsWith('@i18n:')) {
        if (!same(model.initial.stories[uid][key], draftStory[key]))
          issues.push('Literal evidence must be reviewed at its source.');
        continue;
      }
      record[key] ??= '@i18n:contributions.stories.' + record.id + '.' + key;
      translate(record[key], draftStory[key]);
    }
    return record;
  });
}

export function projectDraft(source, draft, model) {
  const proposed = structuredClone(source);
  const issues = [];
  function translate(ref, values) {
    if (!ref.startsWith('@i18n:')) throw Error('Unsupported editorial field.');
    const [domain, ...keys] = ref.substring(6).split('.');
    for (const [locale, translations] of Object.entries(proposed.translations))
      translations[domain][keys.join('.')] = values[folder(locale)];
  }
  for (const key of Object.keys(profileFields)) {
    const profile = proposed.profile;
    translate(
      key.startsWith('bio') ? profile.biography[Number(key.at(-1)) - 1] : profile[key],
      draft.profile[key],
    );
  }
  projectCatalog(proposed, draft, translate);
  projectStories(proposed, draft, model, translate, issues);
  return { proposed, issues };
}
