/** Chapter reader: chapter.html?chapter=2&verse=47 */
import './main.js';
import { loadChapters, getVerse, getVerseCount, TOTAL_CHAPTERS } from './api.js';
import { el, qs, paramInt, showError } from './utils.js';
import { addRecent } from './storage.js';
import { verseCard, verseUrl } from './verses.js';
import { fallbackNotice } from './chapters.js';

const chapterNo = Math.min(Math.max(paramInt('chapter', 1), 1), TOTAL_CHAPTERS);
const verseNo = paramInt('verse', 0);
const count = getVerseCount(chapterNo);

/** Neighbouring verse, crossing chapter boundaries. */
function neighbour(step) {
  const v = verseNo + step;
  if (v >= 1 && v <= count) return [chapterNo, v];
  if (step < 0 && chapterNo > 1) return [chapterNo - 1, getVerseCount(chapterNo - 1)];
  if (step > 0 && chapterNo < TOTAL_CHAPTERS) return [chapterNo + 1, 1];
  return null;
}
const pagerLink = (target, label) => target
  ? el('a', { class: 'btn ghost', href: verseUrl(...target), text: label })
  : el('span', { class: 'btn ghost off', 'aria-disabled': 'true', text: label });

/** Link to another chapter's overview, or a disabled stand-in outside 1–18. */
const chapterLink = (n, label) => (n >= 1 && n <= TOTAL_CHAPTERS
  ? el('a', { class: 'btn ghost', href: `chapter.html?chapter=${n}`, text: label })
  : el('span', { class: 'btn ghost off', 'aria-disabled': 'true', text: label }));

async function renderVerse() {
  const reader = qs('#reader');
  reader.replaceChildren(el('div', { class: 'card skeleton', 'aria-busy': 'true' }));
  if (verseNo < 1 || verseNo > count) {
    return reader.replaceChildren(el('p', { class: 'notice' }, `Chapter ${chapterNo} has verses 1 to ${count}. `,
      el('a', { href: verseUrl(chapterNo, 1), text: 'Start at verse 1' })));
  }
  try {
    const verse = await getVerse(chapterNo, verseNo);
    document.title = `Gita ${chapterNo}.${verseNo} – GitaPath`;
    reader.replaceChildren(verseCard(verse),
      el('nav', { class: 'row', 'aria-label': 'Verse navigation', style: 'justify-content:space-between;margin-top:1rem' },
        pagerLink(neighbour(-1), '← Previous verse'),
        el('a', { class: 'btn ghost', href: `chapter.html?chapter=${chapterNo}`, text: 'Chapter overview' }),
        pagerLink(neighbour(1), 'Next verse →')));
  } catch (error) {
    showError(reader, error.kind === 'network' || error.kind === 'timeout'
      ? 'The verse service could not be reached. Check your connection.'
      : 'This verse could not be loaded.', renderVerse);
  }
}

async function init() {
  addRecent(chapterNo);
  const { chapters, source } = await loadChapters();
  const ch = chapters.find((c) => c.number === chapterNo);
  document.title = `Chapter ${chapterNo}: ${ch?.nameEnglish ?? ''} – GitaPath`;
  qs('#intro').replaceChildren(
    el('p', { class: 'num', text: `Chapter ${chapterNo} of ${TOTAL_CHAPTERS}` }),
    el('h1', { text: ch?.nameEnglish ?? `Chapter ${chapterNo}` }),
    el('p', { class: 'sa', lang: 'sa', text: ch?.nameSanskrit }),
    el('p', { class: 'muted', text: `${ch?.meaning ?? ''} · ${count} verses` }),
    source === 'fallback' ? fallbackNotice() : null,
    el('p', { text: ch?.summary || 'Chapter summary unavailable right now.' }),
    el('div', { class: 'row' },
      chapterLink(chapterNo - 1, '← Previous chapter'),
      chapterLink(chapterNo + 1, 'Next chapter →'),
      verseNo ? null : el('a', { class: 'btn', href: verseUrl(chapterNo, 1), text: 'Begin reading' })));
  qs('#verse-nav').replaceChildren(el('h2', { text: 'Verses' }),
    el('ul', { class: 'vgrid' }, Array.from({ length: count }, (_, i) => el('li', {},
      el('a', { href: verseUrl(chapterNo, i + 1), 'aria-current': i + 1 === verseNo ? 'true' : null, 'aria-label': `Verse ${i + 1}`, text: String(i + 1) })))));
  if (verseNo) await renderVerse();
}
init();
