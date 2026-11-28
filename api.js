/**
 * api.js
 * Data layer for GitaPath. Wraps the Bhagavad Gita API (https://vedicscriptures.github.io/)
 * and exposes small, reusable async functions to the rest of the app.
 *
 * Endpoints (see docs/API.md):
 *   GET /chapters          -> array of chapter objects
 *   GET /chapter/:ch       -> one chapter object
 *   GET /slok/:ch/:sl      -> one verse object
 *
 * Design notes
 *  - Every request has a timeout and is cached in memory (including in-flight requests),
 *    so several modules can ask for the same data without duplicate network calls.
 *  - Failed requests are NOT cached, so "Try again" buttons really retry.
 *  - Raw API objects are normalised into small predictable shapes. The API does not
 *    guarantee every field on every record, so each field has a safe fallback.
 */

import { API_BASE_URL, TOTAL_CHAPTERS, REQUEST_TIMEOUT_MS } from './config.js';

/** Error type thrown by this module. `message` is always safe to show to a user. */
export class ApiError extends Error {
  constructor(message, { status = null, cause = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.cause = cause;
  }
}

/* ------------------------------------------------------------------ */
/* Low-level request helper                                            */
/* ------------------------------------------------------------------ */

const cache = new Map(); // path -> Promise<json>

/**
 * GET `${API_BASE_URL}${path}` and return parsed JSON.
 * @param {string} path e.g. "/chapters"
 */
function request(path) {
  if (cache.has(path)) return cache.get(path);

  const promise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(`${API_BASE_URL}${path}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new ApiError(
          response.status === 404
            ? 'That item could not be found.'
            : `The Bhagavad Gita API responded with an error (status ${response.status}).`,
          { status: response.status }
        );
      }

      try {
        return await response.json();
      } catch (cause) {
        throw new ApiError('The Bhagavad Gita API returned data in an unexpected format.', { cause });
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error.name === 'AbortError') {
        throw new ApiError('The request took too long. Please check your connection and try again.', { cause: error });
      }
      throw new ApiError(
        'Could not reach the Bhagavad Gita API. Please check your internet connection and try again.',
        { cause: error }
      );
    } finally {
      clearTimeout(timer);
    }
  })();

  cache.set(path, promise);
  promise.catch(() => cache.delete(path)); // never cache failures
  return promise;
}

/* ------------------------------------------------------------------ */
/* Normalisers                                                         */
/* ------------------------------------------------------------------ */

/**
 * @typedef {Object} Chapter
 * @property {number} number
 * @property {number} versesCount
 * @property {string} sanskritName     Devanagari name ('' if missing)
 * @property {string} title            English/transliterated title, e.g. "Sankhya Yoga"
 * @property {string} meaning          Short English meaning ('' if missing)
 * @property {string} summary          English summary ('' if missing)
 */

/** @returns {Chapter} */
function normalizeChapter(raw) {
  const number = Number(raw.chapter_number);
  return {
    number,
    versesCount: Number(raw.verses_count) || 0,
    sanskritName: raw.name || '',
    title: raw.translation || raw.transliteration || `Chapter ${number}`,
    meaning: raw.meaning?.en || '',
    summary: raw.summary?.en || '',
  };
}

/**
 * English translations in the API response, in order of preference.
 * Each entry is [property on the verse object, field holding the English text].
 * (Verified against the documented example for verse 1.1.)
 */
const ENGLISH_TRANSLATION_SOURCES = [
  ['siva', 'et'],    // Swami Sivananda
  ['purohit', 'et'], // Shri Purohit Swami
  ['gambir', 'et'],  // Swami Gambirananda
  ['adi', 'et'],     // Swami Adidevananda
  ['san', 'et'],     // Dr. S. Sankaranarayan
];

/** Remove a leading verse number such as "2.47 " or "1.4-1.6 " from a translation. */
const LEADING_VERSE_NUMBER = /^\s*\d+\.\d+(?:\s*[-–]\s*\d+(?:\.\d+)?)?\.?\s*/;

/**
 * Pick the first available English translation.
 * @returns {{text: string, author: string} | null}
 */
export function getEnglishTranslation(rawVerse) {
  for (const [key, field] of ENGLISH_TRANSLATION_SOURCES) {
    const text = rawVerse?.[key]?.[field];
    if (typeof text === 'string' && text.trim()) {
      return {
        text: text.replace(LEADING_VERSE_NUMBER, '').replace(/\s+/g, ' ').trim(),
        author: rawVerse[key].author || '',
      };
    }
  }
  return null;
}

/**
 * @typedef {Object} Verse
 * @property {string} id
 * @property {number} chapter
 * @property {number} verse
 * @property {string} sanskrit          Devanagari text, lines separated by "\n"
 * @property {string} transliteration   Roman transliteration, lines separated by "\n"
 * @property {{text: string, author: string} | null} translation
 */

/** @returns {Verse} */
function normalizeVerse(raw) {
  return {
    id: raw._id || `BG${raw.chapter}.${raw.verse}`,
    chapter: Number(raw.chapter),
    verse: Number(raw.verse),
    sanskrit: (raw.slok || '').trim(),
    transliteration: (raw.transliteration || '').trim(),
    translation: getEnglishTranslation(raw),
  };
}

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

function assertChapterNumber(n) {
  if (!Number.isInteger(n) || n < 1 || n > TOTAL_CHAPTERS) {
    throw new ApiError(`Chapter must be a number from 1 to ${TOTAL_CHAPTERS}.`);
  }
}

function assertVerseNumber(v) {
  if (!Number.isInteger(v) || v < 1) throw new ApiError('Verse must be a positive whole number.');
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

/**
 * Fetch all chapters (GET /chapters).
 * @returns {Promise<Chapter[]>} sorted by chapter number
 */
export async function getChapters() {
  const data = await request('/chapters');
  if (!Array.isArray(data) || data.length === 0) {
    throw new ApiError('The Bhagavad Gita API returned an unexpected list of chapters.');
  }
  return data.map(normalizeChapter).sort((a, b) => a.number - b.number);
}

/**
 * Fetch one chapter.
 * Prefers the (cached, richer) /chapters list; falls back to GET /chapter/:ch.
 * @param {number} chapterNumber 1-18
 * @returns {Promise<Chapter>}
 */
export async function getChapter(chapterNumber) {
  assertChapterNumber(chapterNumber);

  try {
    const chapters = await getChapters();
    const match = chapters.find((c) => c.number === chapterNumber);
    if (match) return match;
  } catch {
    /* fall through to the single-chapter endpoint */
  }

  const raw = await request(`/chapter/${chapterNumber}`);
  if (!raw || typeof raw !== 'object' || !raw.chapter_number) {
    throw new ApiError('The Bhagavad Gita API returned an unexpected chapter.');
  }
  return normalizeChapter(raw);
}

/**
 * Fetch one verse (GET /slok/:ch/:sl).
 * @returns {Promise<Verse>}
 */
export async function getVerse(chapterNumber, verseNumber) {
  assertChapterNumber(chapterNumber);
  assertVerseNumber(verseNumber);

  const raw = await request(`/slok/${chapterNumber}/${verseNumber}`);
  if (!raw || typeof raw !== 'object' || !raw.slok) {
    throw new ApiError('The Bhagavad Gita API returned an unexpected verse.');
  }
  return normalizeVerse(raw);
}

/**
 * Fetch a range of verses in parallel. One failing verse does not fail the whole range.
 * @returns {Promise<Array<{verseNumber: number, verse?: Verse, error?: ApiError}>>}
 */
export async function getVerseRange(chapterNumber, firstVerse, lastVerse) {
  const numbers = [];
  for (let v = firstVerse; v <= lastVerse; v += 1) numbers.push(v);

  const settled = await Promise.allSettled(numbers.map((v) => getVerse(chapterNumber, v)));
  return settled.map((result, i) =>
    result.status === 'fulfilled'
      ? { verseNumber: numbers[i], verse: result.value }
      : { verseNumber: numbers[i], error: result.reason }
  );
}

/**
 * Deterministically choose a verse for a given day, using chapter verse counts from the API.
 * Everyone sees the same verse on the same (local) calendar day; it cycles through every verse.
 * @param {Chapter[]} chapters
 * @param {Date} [date]
 * @returns {{chapter: number, verse: number}}
 */
export function pickVerseOfTheDay(chapters, date = new Date()) {
  const total = chapters.reduce((sum, c) => sum + c.versesCount, 0);
  if (!total) throw new ApiError('Verse counts are unavailable, so a verse of the day cannot be chosen.');

  const dayNumber = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
  let index = dayNumber % total;

  for (const chapter of chapters) {
    if (index < chapter.versesCount) return { chapter: chapter.number, verse: index + 1 };
    index -= chapter.versesCount;
  }
  throw new ApiError('Could not choose a verse of the day.');
}

/**
 * Fetch today's verse.
 * @returns {Promise<{verse: Verse, chapter: Chapter}>}
 */
export async function getVerseOfTheDay(date = new Date()) {
  const chapters = await getChapters();
  const ref = pickVerseOfTheDay(chapters, date);
  const verse = await getVerse(ref.chapter, ref.verse);
  return { verse, chapter: chapters.find((c) => c.number === ref.chapter) };
}
