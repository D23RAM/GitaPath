/** Chapter cards (shared) and the chapters-page controller. */
import './main.js';
import { loadChapters } from './api.js';
import { el, qs, showError } from './utils.js';

export function chapterCard(ch) {
  const blurb = ch.summary ? `${ch.summary.slice(0, 170).trim()}…` : 'Summary unavailable right now.';
  return el('article', { class: 'card fade' },
    el('p', { class: 'num', text: `Chapter ${ch.number}` }),
    el('h3', { text: ch.nameEnglish || `Chapter ${ch.number}` }),
    el('p', { class: 'sa', lang: 'sa', text: ch.nameSanskrit }),
    el('p', { class: 'muted', text: `${ch.meaning ? `${ch.meaning} · ` : ''}${ch.verseCount} verses` }),
    el('p', { text: blurb }),
    el('a', { class: 'btn', href: `chapter.html?chapter=${ch.number}`, 'aria-label': `Explore chapter ${ch.number}: ${ch.nameEnglish}`, text: 'Explore chapter' }));
}

export const skeletons = (n) => Array.from({ length: n }, () => el('div', { class: 'card skeleton', 'aria-hidden': 'true' }));
export const fallbackNotice = () => el('p', { class: 'notice', role: 'status', text: 'The chapter service could not be reached, so basic offline chapter data is shown (summaries unavailable).' });

async function initChaptersPage() {
  const grid = qs('#chapter-grid');
  const status = qs('#status');
  const input = qs('#chapter-search');
  grid.replaceChildren(...skeletons(6));
  const { chapters, source } = await loadChapters();
  if (!chapters.length) return showError(grid, 'No chapters could be loaded.', initChaptersPage);
  status.replaceChildren(source === 'fallback' ? fallbackNotice() : '');

  const draw = () => {
    const q = input.value.trim().toLowerCase();
    const hits = chapters.filter((c) => !q || String(c.number) === q ||
      [c.nameEnglish, c.nameTransliterated, c.nameSanskrit, c.meaning, c.summary].join(' ').toLowerCase().includes(q));
    grid.replaceChildren(...(hits.length ? hits.map(chapterCard) : [el('p', { text: `No chapters match "${input.value}". Try a number (1–18) or a word such as "karma" or "devotion".` })]));
    qs('#count').textContent = `${hits.length} of ${chapters.length} chapters`;
  };
  input.addEventListener('input', draw);
  draw();
}
if (qs('#chapter-grid') && qs('#chapter-search')) initChaptersPage();
