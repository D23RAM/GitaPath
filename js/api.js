/**
 * api.js — every network request in GitaPath goes through this module.
 *
 * Two independent third-party APIs are used:
 *
 *  1. Vedic Scriptures API  (https://vedicscriptures.github.io/)
 *     Static JSON served from GitHub Pages. Endpoints (verified against the
 *     source repository, see README → "APIs used"):
 *       GET /chapters          → array of 18 chapter objects
 *       GET /chapter/:ch       → one chapter object
 *       GET /slok/:ch/:sl      → one verse object
 *
 *  2. Wikimedia (English Wikipedia)
 *       REST   GET /api/rest_v1/page/summary/{title}
 *       Action GET /w/api.php?action=query&prop=extracts…&origin=*   (fallback)
 *
 * Design rules:
 *  - No function here touches the DOM.
 *  - Every failure is thrown as an `ApiError` with a `kind`, so the UI can show
 *    a meaningful message instead of crashing.
 *  - Raw API shapes never leak out: responses are normalised to the objects
 *    documented on each function.
 *  - Requests use only CORS-safelisted headers, so browsers send no preflight.
 */

import { FALLBACK_CHAPTERS } from './fallback-data.js';

/* -------------------------------------------------------------------------- */
/* Configuration                                                              */
/* -------------------------------------------------------------------------- */

export const API = Object.freeze({
  VEDIC_BASE: 'https://vedicscriptures.github.io',
  WIKI_REST: 'https://en.wikipedia.org/api/rest_v1',
  WIKI_ACTION: 'https://en.wikipedia.org/w/api.php',
  WIKI_ARTICLE: 'https://en.wikipedia.org/wiki/',
});

export const TOTAL_CHAPTERS = 18;
const DEFAULT_TIMEOUT_MS = 10000;

/**
 * English translations GitaPath is willing to display.
 *
 * Verified against all 701 verses of the live data (see README → "Data quality"):
 *  - `purohit` is intact.
 *  - `siva`, `gambir`, `adi`, `san` have every "qu" stripped from the text
 *    ("equal" → "eal", "conquered" → "conered"), so they are disabled.
 *  - `prabhu` is intact but is a modern, rights-managed translation; it is not
 *    used unless the project owner decides otherwise.
 */
export const ENGLISH_TRANSLATORS = Object.freeze([
  { id: 'purohit', field: 'et', enabled: true },
  { id: 'siva', field: 'et', enabled: false, reason: 'text corruption: "qu" removed' },
  { id: 'gambir', field: 'et', enabled: false, reason: 'text corruption: "qu" removed' },
  { id: 'adi', field: 'et', enabled: false, reason: 'text corruption: "qu" removed' },
  { id: 'san', field: 'et', enabled: false, reason: 'text corruption: "qu" removed' },
]);

/* -------------------------------------------------------------------------- */
/* Errors                                                                     */
/* -------------------------------------------------------------------------- */

/**
 * @typedef {'network'|'timeout'|'http'|'not-found'|'parse'|'empty'|'invalid'} ApiErrorKind
 */

export class ApiError extends Error {
  /**
   * @param {string} message Human-readable description.
   * @param {{kind?: ApiErrorKind, status?: number|null, url?: string, cause?: unknown}} [details]
   */
  constructor(message, { kind = 'network', status = null, url = '', cause } = {}) {
    super(message, { cause });
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.url = url;
  }
}

/* -------------------------------------------------------------------------- */
/* Low-level helpers                                                          */
/* -------------------------------------------------------------------------- */

/**
 * GET a URL and parse JSON, with a timeout and typed errors.
 * @param {string} url
 * @param {{timeoutMs?: number}} [options]
 * @returns {Promise<any>}
 */
async function fetchJson(url, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      throw new ApiError(`Request failed with HTTP ${response.status}`, {
        kind: response.status === 404 ? 'not-found' : 'http',
        status: response.status,
        url,
      });
    }

    const text = await response.text();
    try {
      return JSON.parse(text);
    } catch (cause) {
      throw new ApiError('Response was not valid JSON', { kind: 'parse', url, cause });
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error?.name === 'AbortError') {
      throw new ApiError('Request timed out', { kind: 'timeout', url, cause: error });
    }
    throw new ApiError('Network request failed', { kind: 'network', url, cause: error });
  } finally {
    clearTimeout(timer);
  }
}

/** Promise cache: identical in-flight/finished requests are shared; failures are not cached. */
const cache = new Map();

/**
 * @template T
 * @param {string} key
 * @param {() => Promise<T>} loader
 * @returns {Promise<T>}
 */
function cached(key, loader) {
  if (!cache.has(key)) {
    const promise = loader().catch((error) => {
      cache.delete(key);
      throw error;
    });
    cache.set(key, promise);
  }
  return cache.get(key);
}

/** Clears the request cache (used by tests and by "Try again" buttons). */
export function clearApiCache() {
  cache.clear();
}

/**
 * Fetch from the Vedic Scriptures API.
 * The documented URL (`/slok/2/47`) is tried first. Because the service is a
 * static GitHub Pages site whose files live at `<path>/index.json`, a missing
 * or non-JSON response is retried once at that explicit file path.
 * @param {string} path Path beginning with "/".
 */
async function fetchVedic(path) {
  const url = `${API.VEDIC_BASE}${path}`;
  try {
    return await fetchJson(url);
  } catch (error) {
    if (error.kind === 'not-found' || error.kind === 'parse') {
      return fetchJson(`${url}/index.json`);
    }
    throw error;
  }
}

/** @param {unknown} value @returns {number|null} */
function toInt(value) {
  const n = Number.parseInt(String(value), 10);
  return Number.isInteger(n) ? n : null;
}

/** @param {unknown} value @returns {string} */
function toText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/* -------------------------------------------------------------------------- */
/* Vedic Scriptures API — chapters                                            */
/* -------------------------------------------------------------------------- */

/**
 * @typedef {Object} Chapter
 * @property {number} number            1–18
 * @property {number} verseCount
 * @property {string} nameSanskrit      Devanagari, e.g. "सांख्ययोग"
 * @property {string} nameEnglish       e.g. "Sankhya Yoga"
 * @property {string} nameTransliterated
 * @property {string} meaning           e.g. "Transcendental Knowledge"
 * @property {string} summary           English summary ("" when unavailable)
 */

/**
 * Convert one raw chapter object to a {@link Chapter}. Returns null if unusable.
 * @param {any} raw
 * @returns {Chapter|null}
 */
export function normalizeChapter(raw) {
  const number = toInt(raw?.chapter_number);
  const verseCount = toInt(raw?.verses_count);
  if (number === null || number < 1 || number > TOTAL_CHAPTERS || verseCount === null || verseCount < 1) {
    return null;
  }
  return {
    number,
    verseCount,
    nameSanskrit: toText(raw.name),
    nameEnglish: toText(raw.translation),
    nameTransliterated: toText(raw.transliteration),
    meaning: toText(raw.meaning?.en),
    summary: toText(raw.summary?.en),
  };
}

/**
 * All 18 chapters from the API. Rejects with an ApiError on any failure.
 * @returns {Promise<Chapter[]>}
 */
export function getChapters() {
  return cached('chapters', async () => {
    const url = `${API.VEDIC_BASE}/chapters`;
    const raw = await fetchVedic('/chapters');
    if (!Array.isArray(raw)) {
      throw new ApiError('Chapter list had an unexpected shape', { kind: 'invalid', url });
    }
    const chapters = raw
      .map(normalizeChapter)
      .filter(Boolean)
      .sort((a, b) => a.number - b.number);
    if (chapters.length === 0) {
      throw new ApiError('Chapter list was empty', { kind: 'empty', url });
    }
    return chapters;
  });
}

/**
 * Like {@link getChapters} but never rejects: on failure it returns bundled
 * static metadata so navigation keeps working.
 * @returns {Promise<{chapters: Chapter[], source: 'api'|'fallback', error?: ApiError}>}
 */
export async function loadChapters() {
  try {
    return { chapters: await getChapters(), source: 'api' };
  } catch (error) {
    return {
      chapters: FALLBACK_CHAPTERS.map((chapter) => ({ ...chapter })),
      source: 'fallback',
      error,
    };
  }
}

/**
 * One chapter from the API.
 * @param {number|string} chapterNumber 1–18
 * @returns {Promise<Chapter>}
 */
export function getChapter(chapterNumber) {
  const number = assertChapterNumber(chapterNumber);
  return cached(`chapter:${number}`, async () => {
    const url = `${API.VEDIC_BASE}/chapter/${number}`;
    const chapter = normalizeChapter(await fetchVedic(`/chapter/${number}`));
    if (!chapter) {
      throw new ApiError('Chapter response had an unexpected shape', { kind: 'invalid', url });
    }
    return chapter;
  });
}

/**
 * Number of verses in a chapter, from bundled data (no network needed).
 * The API also serves a colophon file at `verse = verseCount + 1`; this lets us
 * refuse that request instead of showing it as a real verse.
 * @param {number|string} chapterNumber
 * @returns {number|null} null if the chapter number is invalid.
 */
export function getVerseCount(chapterNumber) {
  const number = toInt(chapterNumber);
  const chapter = FALLBACK_CHAPTERS.find((c) => c.number === number);
  return chapter ? chapter.verseCount : null;
}

/* -------------------------------------------------------------------------- */
/* Vedic Scriptures API — verses                                              */
/* -------------------------------------------------------------------------- */

/**
 * @typedef {Object} Translation
 * @property {string} id      Translator key in the API, e.g. "purohit".
 * @property {string} author  e.g. "Shri Purohit Swami".
 * @property {string} text    English text with the leading "2.47" marker removed.
 */

/**
 * @typedef {Object} Verse
 * @property {string} id              e.g. "BG2.47"
 * @property {number} chapter
 * @property {number} verse
 * @property {string} sanskrit        Devanagari, lines separated by "\n".
 * @property {string} transliteration IAST-style, lines separated by "\n".
 * @property {Translation[]} translations  Possibly empty (6 of 701 verses, see README).
 */

/** The API fills missing commentary with "<Author> did not comment on this sloka". */
const PLACEHOLDER_PATTERN = /did not comment on this sloka/i;

/** Leading verse marker such as "2.47 ", "1.1. " (present on 695 of 701 verses). */
const VERSE_MARKER_PATTERN = /^\s*\d+\.\d+(?:\s*[-–]\s*\d+(?:\.\d+)?)?\.?\s*/;

/**
 * @param {unknown} value
 * @returns {string} cleaned text, or "" if missing / a placeholder.
 */
function cleanVerseText(value) {
  const text = toText(value);
  if (!text || PLACEHOLDER_PATTERN.test(text)) return '';
  return text.replace(VERSE_MARKER_PATTERN, '').trim();
}

/**
 * Convert one raw verse object to a {@link Verse}. Returns null if unusable.
 * @param {any} raw
 * @param {{chapter: number, verse: number}} requested Used if the payload omits its own numbers.
 * @returns {Verse|null}
 */
export function normalizeVerse(raw, requested) {
  if (!raw || typeof raw !== 'object') return null;

  const chapter = toInt(raw.chapter) ?? requested.chapter;
  const verse = toInt(raw.verse) ?? requested.verse;
  const sanskrit = toText(raw.slok);
  const transliteration = toText(raw.transliteration);
  if (!sanskrit && !transliteration) return null;

  const translations = ENGLISH_TRANSLATORS.filter((t) => t.enabled)
    .map((t) => ({
      id: t.id,
      author: toText(raw[t.id]?.author),
      text: cleanVerseText(raw[t.id]?.[t.field]),
    }))
    .filter((t) => t.text);

  return {
    id: toText(raw._id) || `BG${chapter}.${verse}`,
    chapter,
    verse,
    sanskrit,
    transliteration,
    translations,
  };
}

/**
 * @param {number|string} value
 * @returns {number}
 */
function assertChapterNumber(value) {
  const number = toInt(value);
  if (number === null || number < 1 || number > TOTAL_CHAPTERS) {
    throw new ApiError(`Chapter must be between 1 and ${TOTAL_CHAPTERS}`, { kind: 'invalid' });
  }
  return number;
}

/**
 * One verse from the API.
 * @param {number|string} chapterNumber 1–18
 * @param {number|string} verseNumber   1…verse count of that chapter
 * @returns {Promise<Verse>}
 */
export function getVerse(chapterNumber, verseNumber) {
  const chapter = assertChapterNumber(chapterNumber);
  const verse = toInt(verseNumber);
  const max = getVerseCount(chapter);
  if (verse === null || verse < 1 || verse > max) {
    throw new ApiError(`Chapter ${chapter} has verses 1 to ${max}`, { kind: 'invalid' });
  }

  return cached(`verse:${chapter}.${verse}`, async () => {
    const url = `${API.VEDIC_BASE}/slok/${chapter}/${verse}`;
    const normalized = normalizeVerse(await fetchVedic(`/slok/${chapter}/${verse}`), { chapter, verse });
    if (!normalized) {
      throw new ApiError('Verse response had an unexpected shape', { kind: 'invalid', url });
    }
    return normalized;
  });
}

/* -------------------------------------------------------------------------- */
/* Wikimedia                                                                  */
/* -------------------------------------------------------------------------- */

/**
 * @typedef {Object} WikiSummary
 * @property {string} title         Article title (plain text).
 * @property {string} description   Short description, may be "".
 * @property {string} extract       Plain-text lead summary.
 * @property {string|null} thumbnail  Image URL or null.
 * @property {string} url           Link to the full Wikipedia article.
 * @property {'rest'|'action'} source  Which Wikimedia API produced this.
 * @property {{name: string, license: string, licenseUrl: string}} attribution
 */

const WIKI_ATTRIBUTION = Object.freeze({
  name: 'Wikipedia contributors',
  license: 'CC BY-SA 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
});

/** @param {string} title @returns {string} */
function wikiArticleUrl(title) {
  return `${API.WIKI_ARTICLE}${encodeURIComponent(title.replace(/ /g, '_'))}`;
}

/**
 * Normalise a REST `page/summary` payload.
 * Fields used (documented in the Wikimedia summary spec): type, title,
 * description, extract, thumbnail.source, content_urls.desktop.page.
 * @param {any} raw
 * @param {string} requestedTitle
 * @returns {WikiSummary}
 */
export function normalizeRestSummary(raw, requestedTitle) {
  const extract = toText(raw?.extract);
  if (raw?.type === 'disambiguation' || raw?.type === 'no-extract' || !extract) {
    throw new ApiError(`No usable summary for "${requestedTitle}"`, { kind: 'empty' });
  }
  const title = toText(raw.titles?.normalized) || toText(raw.title) || requestedTitle;
  return {
    title,
    description: toText(raw.description),
    extract,
    thumbnail: toText(raw.thumbnail?.source) || null,
    url: toText(raw.content_urls?.desktop?.page) || wikiArticleUrl(title),
    source: 'rest',
    attribution: WIKI_ATTRIBUTION,
  };
}

/**
 * Normalise an Action API `query.pages` payload (formatversion=2).
 * @param {any} raw
 * @param {string} requestedTitle
 * @returns {WikiSummary}
 */
export function normalizeActionSummary(raw, requestedTitle) {
  const page = Array.isArray(raw?.query?.pages) ? raw.query.pages[0] : null;
  if (!page || page.missing) {
    throw new ApiError(`Wikipedia has no page "${requestedTitle}"`, { kind: 'not-found' });
  }
  const extract = toText(page.extract);
  if (!extract) {
    throw new ApiError(`No usable summary for "${requestedTitle}"`, { kind: 'empty' });
  }
  const title = toText(page.title) || requestedTitle;
  return {
    title,
    description: '',
    extract,
    thumbnail: toText(page.thumbnail?.source) || null,
    url: toText(page.fullurl) || wikiArticleUrl(title),
    source: 'action',
    attribution: WIKI_ATTRIBUTION,
  };
}

/**
 * Summary of an English Wikipedia article.
 * Tries the REST API first; if that fails for a *transport* reason (network,
 * timeout, HTTP error, bad JSON) it retries once via the Action API, which is
 * CORS-enabled for anonymous requests via `origin=*`. "Not found" and "empty"
 * are definitive and are not retried.
 * @param {string} title Article title, e.g. "Karma_yoga" or "Karma yoga".
 * @returns {Promise<WikiSummary>}
 */
export function getWikiSummary(title) {
  const articleTitle = toText(title).replace(/ /g, '_');
  if (!articleTitle) {
    return Promise.reject(new ApiError('A Wikipedia article title is required', { kind: 'invalid' }));
  }

  return cached(`wiki:${articleTitle}`, async () => {
    const restUrl = `${API.WIKI_REST}/page/summary/${encodeURIComponent(articleTitle)}`;
    try {
      return normalizeRestSummary(await fetchJson(restUrl), articleTitle);
    } catch (error) {
      if (error.kind === 'not-found' || error.kind === 'empty' || error.kind === 'invalid') throw error;
    }

    const params = new URLSearchParams({
      action: 'query',
      format: 'json',
      formatversion: '2',
      origin: '*',
      redirects: '1',
      prop: 'extracts|info|pageimages',
      exintro: '1',
      explaintext: '1',
      inprop: 'url',
      piprop: 'thumbnail',
      pithumbsize: '400',
      titles: articleTitle.replace(/_/g, ' '),
    });
    return normalizeActionSummary(await fetchJson(`${API.WIKI_ACTION}?${params}`), articleTitle);
  });
}
