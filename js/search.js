/** Search over the bundled verse index (data/verse-index.json, built from the Gita API data). */
import './main.js';
import { el, qs } from './utils.js';
import { verseUrl } from './verses.js';
import { FALLBACK_CHAPTERS } from './fallback-data.js';

const MAX_RESULTS = 40;
let indexPromise;
const loadIndex = () => (indexPromise ??= fetch('data/verse-index.json').then((r) => {
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}).catch((e) => { indexPromise = undefined; throw e; }));

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Wrap matches of the search terms in <mark>. */
function highlight(text, terms) {
  if (!terms.length) return [text];
  const re = new RegExp(`(${terms.map(escapeRe).join('|')})`, 'gi');
  return text.split(re).map((part, i) => (i % 2 ? el('mark', { text: part }) : part));
}

/** Returns {verses:[row], chapters:[chapter], note} for a query. */
export function runSearch(index, query) {
  const q = query.trim().toLowerCase();
  const ref = q.match(/^(\d{1,2})\s*[.:\s]\s*(\d{1,3})$/);
  if (ref) {
    const hit = index.filter((r) => r[0] === +ref[1] && r[1] === +ref[2]);
    return { verses: hit, chapters: [], terms: [], note: hit.length ? '' : `There is no verse ${ref[1]}.${ref[2]}.` };
  }
  const num = q.match(/^(?:chapter|ch\.?)?\s*(\d{1,2})$/);
  if (num && +num[1] >= 1 && +num[1] <= 18) {
    return { verses: index.filter((r) => r[0] === +num[1]), chapters: FALLBACK_CHAPTERS.filter((c) => c.number === +num[1]), terms: [], note: '' };
  }
  const terms = q.split(/\s+/).filter((t) => t.length > 1);
  if (!terms.length) return { verses: [], chapters: [], terms, note: '' };
  const chapters = FALLBACK_CHAPTERS.filter((c) => terms.every((t) => `${c.nameEnglish} ${c.nameTransliterated} ${c.meaning}`.toLowerCase().includes(t)));
  const scored = [];
  for (const r of index) {
    const hay = `${r[2]} ${r[3]}`.toLowerCase();
    if (!terms.every((t) => hay.includes(t))) continue;
    scored.push([terms.reduce((n, t) => n + hay.split(t).length - 1, 0), r]);
  }
  scored.sort((a, b) => b[0] - a[0] || a[1][0] - b[1][0] || a[1][1] - b[1][1]);
  return { verses: scored.map((s) => s[1]), chapters, terms, note: '' };
}

function render(result, query) {
  const out = qs('#results');
  const status = qs('#search-status');
  const total = result.verses.length;
  if (!total && !result.chapters.length) {
    status.textContent = '';
    return out.replaceChildren(el('p', { class: 'notice', text: result.note || `No results for "${query}". Try a single word (e.g. "duty", "mind", "devotion"), a reference like 2.47, or a chapter number.` }));
  }
  status.textContent = `${total} verse${total === 1 ? '' : 's'} found${total > MAX_RESULTS ? ` – showing the first ${MAX_RESULTS}` : ''}.`;
  out.replaceChildren(
    ...result.chapters.map((c) => el('p', {}, '📖 ', el('a', { href: `chapter.html?chapter=${c.number}`, text: `Chapter ${c.number}: ${c.nameEnglish}` }))),
    el('ul', { class: 'results' }, result.verses.slice(0, MAX_RESULTS).map(([c, v, text, tr]) => el('li', { class: 'card' },
      el('a', { class: 'ref', href: verseUrl(c, v), text: `Gita ${c}.${v}` }),
      el('p', {}, text ? highlight(text.length > 260 ? `${text.slice(0, 260)}…` : text, result.terms) : el('em', { text: 'English translation unavailable for this verse.' })),
      el('p', { class: 'tr muted', text: tr.length > 140 ? `${tr.slice(0, 140)}…` : tr })))));
}

async function init() {
  const form = qs('#search-form');
  const input = qs('#q');
  let index;
  try { index = await loadIndex(); } catch {
    return qs('#results').replaceChildren(el('p', { class: 'notice', role: 'alert', text: 'The search index could not be loaded. Serve the site over http (not file://) and reload.' }));
  }
  const go = () => {
    const query = input.value.trim();
    history.replaceState(null, '', query ? `?q=${encodeURIComponent(query)}` : location.pathname);
    if (!query) { qs('#search-status').textContent = ''; return qs('#results').replaceChildren(el('p', { class: 'muted', text: 'Type a word, a reference such as 2.47, or a chapter number.' })); }
    render(runSearch(index, query), query);
  };
  form.addEventListener('submit', (e) => { e.preventDefault(); go(); });
  qs('#clear').addEventListener('click', () => { input.value = ''; go(); input.focus(); });
  input.value = new URLSearchParams(location.search).get('q') ?? '';
  go();
}
init();
