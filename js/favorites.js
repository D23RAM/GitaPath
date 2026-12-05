import './main.js';
import { getVerse } from './api.js';
import { el, qs } from './utils.js';
import { getFavorites, getNotes, getRecent } from './storage.js';
import { verseCard, noteEditor, verseUrl } from './verses.js';

async function renderFavorites() {
  const box = qs('#fav-list');
  const favs = getFavorites().sort((a, b) => a.chapter - b.chapter || a.verse - b.verse);
  if (!favs.length) {
    return box.replaceChildren(el('p', { class: 'notice' }, 'No saved verses yet. Open a verse and press ☆ Save. ', el('a', { href: 'chapters.html', text: 'Browse chapters' })));
  }
  box.replaceChildren(...favs.map(() => el('div', { class: 'card skeleton', 'aria-busy': 'true' })));
  const results = await Promise.allSettled(favs.map((f) => getVerse(f.chapter, f.verse)));
  box.replaceChildren(...results.map((r, i) => {
    const f = favs[i];
    const wrap = el('div', {});
    if (r.status === 'fulfilled') {
      wrap.append(verseCard(r.value, { explanation: false, notes: false, onFavoriteChange: () => { renderFavorites(); } }));
      wrap.append(el('p', {}, el('a', { href: verseUrl(f.chapter, f.verse), text: `Open ${f.chapter}.${f.verse} in the reader` })));
    } else {
      wrap.append(el('p', { class: 'notice' }, `Verse ${f.chapter}.${f.verse} could not be loaded right now. `,
        el('a', { href: verseUrl(f.chapter, f.verse), text: 'Open it' })));
    }
    return wrap;
  }));
}

function renderNotes() {
  const box = qs('#note-list');
  const notes = getNotes().sort((a, b) => a.chapter - b.chapter || a.verse - b.verse);
  box.replaceChildren(...(notes.length ? notes.map((n) => el('div', { class: 'card' },
    el('p', {}, el('a', { href: verseUrl(n.chapter, n.verse), text: `Gita ${n.chapter}.${n.verse}` }),
      el('span', { class: 'muted', text: ` · updated ${new Date(n.updatedAt).toLocaleDateString()}` })),
    noteEditor(n.chapter, n.verse, renderNotes)))
    : [el('p', { class: 'notice', text: 'No notes yet. Add a personal note on any verse page.' })]));
}

function renderRecent() {
  const recent = getRecent();
  qs('#recent-list').replaceChildren(...(recent.length
    ? [el('ul', {}, recent.map((n) => el('li', {}, el('a', { href: `chapter.html?chapter=${n}`, text: `Chapter ${n}` }))))]
    : [el('p', { class: 'muted', text: 'Chapters you open will appear here.' })]));
}
renderFavorites(); renderNotes(); renderRecent();
