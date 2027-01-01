// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { btn, join, icon, e } from './ui.js';
import { locale, storyFields, proofKeys, pinned, same, stale } from './model.js';
export function contributionViews({
  filters,
  m,
  d,
  data,
  lang,
  story,
  star,
  refreshing,
  progress,
  tab,
  field,
  title,
  tabs,
  translation,
  movers,
}) {
  function listResults() {
    const q = filters.q.trim().toLowerCase().replace(/^#/, '');
    const list = m.all.filter(
      (p) =>
        (p.slug + ' ' + p.title + ' #' + p.number).toLowerCase().includes(q) &&
        (!filters.slug || filters.slug === p.slug) &&
        (!filters.date || p.day >= filters.date) &&
        (!filters.tag || p.categories.includes(filters.tag)) &&
        (!filters.language ||
          /\bindonesi(a|an)\b/i.test(p.title) === (filters.language === 'Indonesian')),
    );
    const by = {
      'Oldest merged': (a, b) => a.mergedAt.localeCompare(b.mergedAt),
      Repository: (a, b) => a.slug.localeCompare(b.slug),
      'Most stars': (a, b) => (b.stars ?? -1) - (a.stars ?? -1),
    };
    if (Object.hasOwn(by, filters.sort)) list.sort(by[filters.sort]);
    return `<p class="kicker">${list.length} of ${m.all.length} merged PRs</p>${
      join(
        list,
        (p) => `<article class="pull">
 <div class="row"><a href="${e(p.href)}" target="_blank" rel="noopener noreferrer">${e(p.slug)} #${p.number} ${icon('external')}</a>${star(p.uid, d.highlights.includes(p.uid), 'PR ' + p.number)}</div>
 <b>${e(p.title)}</b><div class="row between"><small>${p.day} · ${countStars(p)}</small>${btn('story:' + p.uid, d.stories[p.uid] ? 'Edit story' : 'Create story', '', 'link')}</div><small>${e(p.categories.join(', '))}</small></article>`,
      ) || '<p>No matches. Clear the search or filters.</p>'
    }`;
  }
  function filterBy(key, label, items) {
    return `<label>${label}<select data-filter="${key}"><option value="">${key === 'sort' ? 'Newest merged' : 'All'}</option>${join(items, (x) => `<option ${x === filters[key] ? 'selected' : ''}>${e(x)}</option>`)}</select></label>`;
  }
  const countStars = (p) =>
    Number.isFinite(p.stars)
      ? '★ ' + new Intl.NumberFormat(locale(lang)).format(p.stars)
      : 'Stars unavailable';
  const progressMarkup =
    () => `<div class="syncblock"><div class="row between"><b>GitHub archive</b>${btn('refresh', refreshing ? 'Refreshing…' : 'Refresh from GitHub', 'redo', 'link', refreshing ? 'disabled' : '')}</div>
<p>${m.all.length} merged · ${data.live.repositories.length} repositories · ${stale(data) ? (data.live.source === 'github' ? 'Stale observation' : 'Offline history') : 'Verified cache'}</p>
<small>Observed ${e(data.live.observedAt.slice(0, 16).replace('T', ' '))} UTC${data.syncedAt ? '<br>Last sync ' + e(data.syncedAt.slice(0, 19).replace('T', ' ')) + ' UTC' : ''}</small>
<div id="progress" role="status">${e(progress)}</div></div>`;
  function storyState(id) {
    const p = m.pulls[id],
      r = d.stories[id];
    if (p.unavailable) return ['Source unavailable', ''];
    if (stale(data)) return ['Sync required', ''];
    if (!r) return ['Create story', 'title'];
    for (const k in storyFields)
      if (!r[k].en.trim()) return ['Story incomplete', k, 'en'];
    for (const k in proofKeys)
      if ((k !== 'testSource' || r.sources[k]) && !pinned(r.sources[k]))
        return ['Evidence required', k];
    for (const k in storyFields)
      for (const l of ['id', 'zh'])
        if (!r[k][l].trim()) return ['Translation missing', k, l];
    return [same(m.initial.stories[id], r) ? 'Current' : 'Draft', 'title'];
  }
  function storyPane() {
    const p = m.pulls[story],
      r = d.stories[story],
      on = d.highlights.includes(story);
    const fields = Object.fromEntries(
      Object.entries(storyFields).filter(
        ([k]) => !r.locked || !['before', 'after'].includes(k),
      ),
    );
    return (
      btn('back', 'Contributions', 'back', 'link') +
      title('#' + p.number, p.slug) +
      `<p class="muted">${p.day} · ${countStars(p)} · ${btn('correct:' + story, storyState(story)[0], '', 'link')}</p>
 <div class="row wrap"><a href="${e(p.href)}" class="link" target="_blank" rel="noreferrer">Pull request ↗</a>
 <a href="https://github.com/${e(p.slug)}" class="link" target="_blank" rel="noreferrer">Repository ↗</a>
 ${btn('star:' + story, on ? 'Remove highlight' : 'Highlight', 'star', on ? 'secondary' : 'primary')}</div>
 ${on ? '' : '<p class="note">In the temporary story library. Highlight this story to see it on the page.</p>'}
 ${tabs()}${tab === 'parallel' ? translation(fields) : '<div class="form">' + join(['kind', 'title', 'teaser'], (k) => field(k)) + '</div><h2>Expanded story</h2>' + join(['headline', 'problem', 'change', 'validation'], (k) => field(k)) + '<h2>Comparison</h2>' + (r.locked ? '<p class="note">The original language examples, exact counts and engineering sources stay attached to this verified localization.</p>' : field('before') + field('after')) + field('excerptNote')}
 ${r.locked ? '' : btn('code', r.code ? 'Code excerpts' : 'Text excerpts', '', 'secondary', 'aria-pressed="' + r.code + '"')}
 <h2>Supporting evidence</h2>
 <p class="muted">Use GitHub file links pinned to a full commit. Check the file and line range. Changing a link requires editorial verification.</p>
 ${join(Object.keys(proofKeys), (k) => (r.locked ? `<p>${pinned(r.sources[k]) ? `<a class="link" target="_blank" rel="noreferrer" href="${e(r.sources[k])}">${proofKeys[k]} ↗</a>` : ''}</p>` : field(k) + `<a class="link proofLink" data-proof="${k}" target="_blank" rel="noreferrer" ${pinned(r.sources[k]) ? 'href="' + e(r.sources[k]) + '"' : 'hidden'}>Inspect file ↗</a>`))}
 <details><summary>Story diagnostics</summary><p>PR identity and date come from the observation. The GitHub PR and Files changed links are derived. Review checks proposed records against portfolio contracts. Confirm the upstream evidence separately.</p></details>`
    );
  }
  function contributions() {
    if (story) return storyPane();
    const library = Object.keys(d.stories).filter((id) => !d.highlights.includes(id));
    return (
      title('Contributions', 'Editorial selection') +
      `<div class="row between"><b>Highlights · ${d.highlights.length} / ${m.initial.highlights.length}</b>${btn('proposal', 'Restore selection', '', 'link')}</div>
 <div class="pinned">${join(d.highlights, (id, i) => {
   const p = m.pulls[id];
   return `<div class="pin" draggable="true" data-drag="highlights:${i}">${icon('grip')}${btn('story:' + id, `<span>${e(p.slug.split('/')[1])} #${p.number}<small>${countStars(p)} · ${storyState(id)[0]}</small></span>`, '', 'storybtn')}${movers('highlights', i, d.highlights.length)}${star(id, true, 'PR ' + p.number)}</div>`;
 })}</div>
 <details><summary>Subtitle & story library (${library.length})</summary>${field('subtitle')}${join(library, (id) => `<div class="row between">${btn('story:' + id, e(m.pulls[id].slug) + ' #' + m.pulls[id].number, '', 'link')}${star(id, false, 'PR ' + m.pulls[id].number)}</div>`)}</details>
 <div class="lookup">${progressMarkup()}
 <div class="search-field">${icon('search')}<input data-filter="q" type="search" placeholder="Repository, title or #PR" aria-label="Find merged pull requests" value="${e(filters.q)}"></div>
 <details ${Object.entries(filters).some(([k, v]) => k !== 'q' && v) ? 'open' : ''}><summary>Filters</summary><div class="filtergrid">
 ${filterBy('slug', 'Repository', [...new Set(m.all.map((x) => x.slug))].sort())}${filterBy('tag', 'Category', ['code', 'documentation', 'localization'])}
 ${filterBy('sort', 'Sort by', ['Oldest merged', 'Repository', 'Most stars'])}
 ${filterBy('language', 'Language in title', ['Indonesian', 'Other or unknown'])}
 <label>Merged since<input type="date" data-filter="date" value="${filters.date}"></label></div><p class="hint">Language matches title text. The snapshot contains no programming-language field.</p>${btn('clear', 'Clear filters', '', 'link')}</details>
 <div id="results">${listResults()}</div></div>`
    );
  }

  return { listResults, storyState, contributions };
}
