import './main.js';
import { loadChapters, getVerse } from './api.js';
import { el, qs, dayNumber, showError } from './utils.js';
import { verseCard, verseOfTheDay, verseUrl } from './verses.js';
import { chapterCard, skeletons, fallbackNotice } from './chapters.js';

async function renderVotd() {
  const box = qs('#votd-body');
  const [c, v] = verseOfTheDay(dayNumber());
  box.replaceChildren(el('div', { class: 'card skeleton', 'aria-busy': 'true' }));
  try {
    const verse = await getVerse(c, v);
    box.replaceChildren(verseCard(verse), el('p', {}, el('a', { class: 'btn', href: verseUrl(c, v), text: 'Read full verse & chapter' })));
  } catch {
    showError(box, 'Today\'s verse could not be loaded.', renderVotd);
  }
}

async function renderFeatured() {
  const grid = qs('#featured-grid');
  grid.replaceChildren(...skeletons(4));
  const { chapters, source } = await loadChapters();
  grid.replaceChildren(...[2, 3, 12, 18].map((n) => chapters.find((c) => c.number === n)).filter(Boolean).map(chapterCard));
  if (source === 'fallback') grid.before(fallbackNotice());
}
renderVotd();
renderFeatured();
