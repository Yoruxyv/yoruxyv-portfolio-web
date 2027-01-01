// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
import { storyFields, profileFields, same } from '../client/model.js';
import { uidForStory } from '../client/identity.js';
import { folder } from './data.js';

function projectRow(group, item, ref, prefix, translate) {
  const field = (key, values) => {
    const original = key ? ref?.[key] : ref;
    const name = original ?? (key ? prefix + '.' + key : prefix);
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
}

function projectRows(row, group, existing, translate) {
  return row[group].map((item, index) => {
    const id = row.rowKeys[group][index];
    const prefix = '@i18n:projects.' + [row.id, group, id].join('.');
    return projectRow(group, item, existing[id], prefix, translate);
  });
}

function projectCover(card, shot, screenshots, translate) {
  if (!shot) {
    card.screenshot = '';
    return;
  }
  translate(card.caption, shot.alt);
  if (screenshots.some((s) => s.name === shot.asset)) card.screenshot = shot.asset;
}

function projectCard(record, row, screenshots, translate) {
  const next = structuredClone(record);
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
  projectCover(card, row.shots[0], screenshots, translate);
  for (const group of ['details', 'notes', 'sources'])
    card[group] = projectRows(row, group, card[group], translate);
  return next;
}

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
    return projectCard(records.get(row.id), row, source.screenshots, translate);
  });
}

function checkUnselectedStories(draft, model, issues) {
  for (const [uid, story] of Object.entries(draft.stories)) {
    if (!draft.highlights.includes(uid) && !same(model.initial.stories[uid], story))
      issues.push(
        'Unselected story #' +
          model.pulls[uid].number +
          ' stays in this draft only. The source collection contains selected stories.',
      );
  }
}

function newStory(pull) {
  return {
    id:
      'pull-' + pull.slug.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + pull.number,
    repository: pull.slug,
    number: pull.number,
    date: pull.day,
  };
}

function projectEvidence(record, sources) {
  for (const [key, value] of Object.entries(sources)) {
    const absentTest = key === 'testSource' && !value;
    if (absentTest && !Object.hasOwn(record, key)) continue;
    record[key] = absentTest ? null : value;
  }
}

function projectStoryText(record, story, initial, translate, issues) {
  for (const key of Object.keys(storyFields)) {
    if (record[key] === undefined || record[key].startsWith('@i18n:')) {
      record[key] ??= '@i18n:contributions.stories.' + record.id + '.' + key;
      translate(record[key], story[key]);
      continue;
    }
    // The bilingual localization example uses literal source excerpts.
    if (!same(initial[key], story[key]))
      issues.push('Literal evidence must be reviewed at its source.');
  }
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
  checkUnselectedStories(draft, model, issues);
  catalog.stories = draft.highlights.map((uid) => {
    const story = draft.stories[uid];
    const record = original.get(uid) ?? newStory(model.pulls[uid]);
    record.code = story.code;
    projectEvidence(record, story.sources);
    projectStoryText(record, story, model.initial.stories[uid], translate, issues);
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
