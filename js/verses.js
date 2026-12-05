/** Verse presentation: the verse card, note editor, verse-of-the-day selection. */
import { el, copyText, toast } from './utils.js';
import { isFavorite, toggleFavorite, getNote, saveNote } from './storage.js';
import { EXPLANATIONS } from './explanations.js';

/** Curated verses with written explanations; one is chosen per calendar day. */
export const VOTD_LIST = [[2, 14], [2, 20], [2, 47], [2, 48], [3, 35], [4, 7], [6, 5], [6, 35], [12, 13]];
export const verseOfTheDay = (day) => VOTD_LIST[day % VOTD_LIST.length];
export const verseUrl = (c, v) => `chapter.html?chapter=${c}&verse=${v}`;

export function verseAsText(verse) {
  const t = verse.translations[0];
  return [verse.sanskrit, verse.transliteration, t?.text,
    `— Bhagavad Gita ${verse.chapter}.${verse.verse}${t ? ` (translation: ${t.author})` : ''}`].filter(Boolean).join('\n\n');
}

/** Textarea + Save/Delete bound to one verse's note. */
export function noteEditor(c, v, onChange = () => {}) {
  const id = `note-${c}-${v}`;
  const area = el('textarea', { id, rows: 3, maxlength: 2000 });
  area.value = getNote(c, v)?.content ?? '';
  const save = () => { toast(saveNote(c, v, area.value) ? 'Note saved' : 'Empty note removed'); onChange(); };
  const del = () => { area.value = ''; saveNote(c, v, ''); toast('Note deleted'); onChange(); };
  return el('div', { class: 'note' }, el('label', { for: id, text: `Personal note on ${c}.${v}` }), area,
    el('div', { class: 'row' },
      el('button', { class: 'btn', type: 'button', text: 'Save note', on: { click: save } }),
      el('button', { class: 'btn ghost', type: 'button', text: 'Delete note', on: { click: del } })));
}

/** options: explanation (bool), notes (bool), onFavoriteChange(fn) */
export function verseCard(verse, { explanation = true, notes = true, onFavoriteChange } = {}) {
  const { chapter: c, verse: v } = verse;
  const fav = el('button', { class: 'btn ghost', type: 'button' });
  const paint = () => {
    const on = isFavorite(c, v);
    fav.setAttribute('aria-pressed', String(on));
    fav.textContent = on ? '★ Saved' : '☆ Save';
  };
  fav.addEventListener('click', () => {
    const on = toggleFavorite(c, v);
    paint();
    toast(on ? 'Added to favorites' : 'Removed from favorites');
    onFavoriteChange?.(on);
  });
  paint();

  const t = verse.translations[0];
  const ex = EXPLANATIONS[`${c}.${v}`];
  return el('article', { class: 'verse fade' },
    el('p', { class: 'ref', text: `Bhagavad Gita ${c}.${v}` }),
    el('p', { class: 'sa', lang: 'sa', text: verse.sanskrit }),
    el('p', { class: 'tr', text: verse.transliteration }),
    t ? el('blockquote', { style: 'margin:1rem 0' }, el('p', { text: t.text }),
        el('p', { class: 'src', text: `Translation: ${t.author} (via Vedic Scriptures API)` }))
      : el('p', { class: 'notice', text: 'An English translation for this verse is not available in GitaPath\'s data source.' }),
    explanation ? (ex
      ? el('section', { class: 'explain' }, el('h3', { text: 'GitaPath explanation' }), el('p', { text: ex.meaning }),
          el('h3', { text: 'In practice' }), el('p', { text: ex.practice }),
          el('p', { class: 'src', text: 'Written independently by GitaPath for education; not part of the translation. Interpretations vary between traditions.' }))
      : el('p', { class: 'muted', text: 'No GitaPath explanation has been written for this verse yet.' })) : null,
    el('div', { class: 'row', style: 'margin-top:1rem' }, fav,
      el('button', { class: 'btn ghost', type: 'button', text: 'Copy verse', on: { click: () => copyText(verseAsText(verse)) } })),
    notes ? noteEditor(c, v) : null);
}
