/** All Local Storage access. Every read tolerates missing or corrupt data. */
const PREFIX = 'gitapath:';

export function read(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw === null) return fallback;
    return JSON.parse(raw) ?? fallback;
  } catch {
    return fallback; // invalid JSON or storage unavailable
  }
}
export function write(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch {
    return false; // quota exceeded or storage blocked
  }
}
export function remove(key) {
  try { localStorage.removeItem(PREFIX + key); } catch { /* storage unavailable */ }
}

const list = (key) => (Array.isArray(read(key, [])) ? read(key, []) : []);
const isRef = (x) => Number.isInteger(x?.chapter) && Number.isInteger(x?.verse);

/* Favorites: [{chapter, verse, savedAt}] */
export const getFavorites = () => list('favorites').filter(isRef);
export const isFavorite = (c, v) => getFavorites().some((f) => f.chapter === c && f.verse === v);
/** Adds or removes; returns true if the verse is now a favorite. Duplicates are impossible. */
export function toggleFavorite(c, v) {
  const favs = getFavorites();
  const i = favs.findIndex((f) => f.chapter === c && f.verse === v);
  if (i >= 0) favs.splice(i, 1);
  else favs.push({ chapter: c, verse: v, savedAt: new Date().toISOString() });
  write('favorites', favs);
  return i < 0;
}

/* Notes: [{id, chapter, verse, content, updatedAt}] – one note per verse */
export const getNotes = () => list('notes').filter((n) => isRef(n) && typeof n.content === 'string');
export const getNote = (c, v) => getNotes().find((n) => n.chapter === c && n.verse === v) ?? null;
/** Creates or updates the verse's note; empty text deletes it. */
export function saveNote(c, v, content) {
  const text = content.trim();
  const others = getNotes().filter((n) => !(n.chapter === c && n.verse === v));
  if (!text) { write('notes', others); return null; }
  const note = {
    id: getNote(c, v)?.id ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    chapter: c, verse: v, content: text, updatedAt: new Date().toISOString(),
  };
  write('notes', [...others, note]);
  return note;
}
export const deleteNote = (c, v) => saveNote(c, v, '');

/* Recently viewed chapters: [numbers], newest first, max 5 */
export const getRecent = () => list('recent').filter((n) => Number.isInteger(n));
export function addRecent(chapter) {
  write('recent', [chapter, ...getRecent().filter((n) => n !== chapter)].slice(0, 5));
}
