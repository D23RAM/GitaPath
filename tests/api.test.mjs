/**
 * Unit tests for js/api.js.
 * Vedic Scriptures fixtures in tests/fixtures/vedic are REAL API files (copied
 * from the service's source repository). Wikimedia payloads are small hand-written
 * objects that follow the documented REST summary / Action API shapes.
 * `fetch` is stubbed, so no test touches the network.
 */
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ApiError,
  clearApiCache,
  getChapters,
  getVerse,
  getVerseCount,
  getWikiSummary,
  loadChapters,
  normalizeVerse,
} from '../js/api.js';

const fixture = (name) => readFileSync(new URL(`./fixtures/vedic/${name}`, import.meta.url), 'utf8');
const json = (body, status = 200) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });

/** Install a fetch stub; `routes` maps URL → Response (or function returning one). */
function stubFetch(routes) {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    const route = routes[String(url)];
    if (route === undefined) return new Response('Not Found', { status: 404 });
    if (route instanceof Error) throw route;
    return typeof route === 'function' ? route() : route.clone();
  };
  return calls;
}

const VEDIC = 'https://vedicscriptures.github.io';
const REST = 'https://en.wikipedia.org/api/rest_v1/page/summary';

beforeEach(() => clearApiCache());

/* ------------------------------- chapters -------------------------------- */

test('getChapters normalises all 18 real chapters', async () => {
  stubFetch({ [`${VEDIC}/chapters`]: json(fixture('chapters.json')) });
  const chapters = await getChapters();
  assert.equal(chapters.length, 18);
  assert.equal(chapters.reduce((sum, c) => sum + c.verseCount, 0), 701);
  const two = chapters[1];
  assert.equal(two.number, 2);
  assert.equal(two.nameEnglish, 'Sankhya Yoga');
  assert.equal(two.nameSanskrit, 'सांख्ययोग');
  assert.match(two.summary, /Sankhya Yoga can be categorized/);
});

test('loadChapters falls back to bundled data on network failure', async () => {
  stubFetch({ [`${VEDIC}/chapters`]: new TypeError('Failed to fetch') });
  const result = await loadChapters();
  assert.equal(result.source, 'fallback');
  assert.equal(result.chapters.length, 18);
  assert.equal(result.error.kind, 'network');
});

test('loadChapters falls back when the API returns an empty list', async () => {
  stubFetch({ [`${VEDIC}/chapters`]: json('[]') });
  const result = await loadChapters();
  assert.equal(result.source, 'fallback');
  assert.equal(result.error.kind, 'empty');
});

test('documented URL 404 is retried at <path>/index.json', async () => {
  const calls = stubFetch({ [`${VEDIC}/chapters/index.json`]: json(fixture('chapters.json')) });
  const chapters = await getChapters();
  assert.equal(chapters.length, 18);
  assert.deepEqual(calls, [`${VEDIC}/chapters`, `${VEDIC}/chapters/index.json`]);
});

test('failed requests are not cached', async () => {
  stubFetch({ [`${VEDIC}/chapters`]: new TypeError('offline') });
  await assert.rejects(getChapters(), { kind: 'network' });
  stubFetch({ [`${VEDIC}/chapters`]: json(fixture('chapters.json')) });
  assert.equal((await getChapters()).length, 18);
});

/* -------------------------------- verses --------------------------------- */

test('getVerse 2.47 returns Purohit translation without the "2.47" marker', async () => {
  stubFetch({ [`${VEDIC}/slok/2/47`]: json(fixture('verse-2-47.json')) });
  const verse = await getVerse(2, 47);
  assert.equal(verse.id, 'BG2.47');
  assert.equal(verse.chapter, 2);
  assert.equal(verse.verse, 47);
  assert.match(verse.sanskrit, /कर्मण्येवाधिकारस्ते/);
  assert.match(verse.transliteration, /karmaṇyevādhikāraste/);
  assert.equal(verse.translations.length, 1);
  assert.equal(verse.translations[0].author, 'Shri Purohit Swami');
  assert.match(verse.translations[0].text, /^But thou hast only the right to work/);
});

test('placeholder "did not comment" translations are dropped (verse 4.33)', async () => {
  stubFetch({ [`${VEDIC}/slok/4/33`]: json(fixture('verse-4-33.json')) });
  const verse = await getVerse(4, 33);
  assert.deepEqual(verse.translations, []);
  assert.ok(verse.sanskrit.length > 0, 'Sanskrit must still be present');
});

test('string chapter/verse values are accepted and normalised to numbers', () => {
  const verse = normalizeVerse(
    { _id: 'BG1.1', chapter: '1', verse: '1', slok: 'x', transliteration: 'y' },
    { chapter: 1, verse: 1 },
  );
  assert.equal(verse.chapter, 1);
  assert.equal(verse.verse, 1);
});

test('normalizeVerse returns null for unusable payloads', () => {
  assert.equal(normalizeVerse(null, { chapter: 1, verse: 1 }), null);
  assert.equal(normalizeVerse({}, { chapter: 1, verse: 1 }), null);
});

test('getVerse rejects the colophon file (verse = count + 1) without a request', () => {
  const calls = stubFetch({});
  assert.equal(getVerseCount(2), 72);
  assert.throws(() => getVerse(2, 73), (e) => e instanceof ApiError && e.kind === 'invalid');
  assert.equal(calls.length, 0);
});

test('getVerse rejects out-of-range and non-numeric input', () => {
  for (const [c, v] of [[0, 1], [19, 1], [2, 0], ['x', 1], [2, 'y'], [18, 79]]) {
    assert.throws(() => getVerse(c, v), { name: 'ApiError', kind: 'invalid' }, `${c}.${v}`);
  }
});

test('HTTP 500 surfaces as an http ApiError with status', async () => {
  stubFetch({ [`${VEDIC}/slok/2/47`]: new Response('boom', { status: 500 }) });
  await assert.rejects(getVerse(2, 47), { kind: 'http', status: 500 });
});

/* ------------------------------- Wikimedia ------------------------------- */

const restPayload = {
  type: 'standard',
  title: 'Karma yoga',
  titles: { normalized: 'Karma yoga' },
  description: 'one of the four main paths in Hinduism',
  extract: 'Karma yoga is one of the paths in Hindu philosophy.',
  thumbnail: { source: 'https://upload.wikimedia.org/example.jpg', width: 320, height: 240 },
  content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Karma_yoga' } },
};

test('getWikiSummary maps a REST summary and attaches attribution', async () => {
  stubFetch({ [`${REST}/Karma_yoga`]: json(restPayload) });
  const summary = await getWikiSummary('Karma yoga');
  assert.equal(summary.source, 'rest');
  assert.equal(summary.url, 'https://en.wikipedia.org/wiki/Karma_yoga');
  assert.equal(summary.thumbnail, 'https://upload.wikimedia.org/example.jpg');
  assert.equal(summary.attribution.license, 'CC BY-SA 4.0');
});

test('REST 404 is definitive (no Action API retry)', async () => {
  const calls = stubFetch({ [`${REST}/Nope`]: new Response('{}', { status: 404 }) });
  await assert.rejects(getWikiSummary('Nope'), { kind: 'not-found' });
  assert.equal(calls.length, 1);
});

test('disambiguation pages are rejected as empty', async () => {
  stubFetch({ [`${REST}/Dharma`]: json({ type: 'disambiguation', title: 'Dharma', extract: 'Dharma may refer to:' }) });
  await assert.rejects(getWikiSummary('Dharma'), { kind: 'empty' });
});

test('REST failure falls back to the Action API', async () => {
  const calls = stubFetch({ [`${REST}/Karma_yoga`]: new Response('down', { status: 503 }) });
  globalThis.fetch = (() => {
    const original = globalThis.fetch;
    return async (url) => {
      if (String(url).startsWith('https://en.wikipedia.org/w/api.php')) {
        calls.push(String(url));
        return json({
          query: { pages: [{ title: 'Karma yoga', extract: 'Karma yoga is a path.', fullurl: 'https://en.wikipedia.org/wiki/Karma_yoga' }] },
        });
      }
      return original(url);
    };
  })();
  const summary = await getWikiSummary('Karma yoga');
  assert.equal(summary.source, 'action');
  const actionUrl = new URL(calls.find((u) => u.includes('api.php')));
  assert.equal(actionUrl.searchParams.get('origin'), '*');
  assert.equal(actionUrl.searchParams.get('titles'), 'Karma yoga');
});

test('missing page in the Action API is reported as not-found', async () => {
  stubFetch({
    [`${REST}/Karma_yoga`]: new TypeError('offline'),
  });
  const original = globalThis.fetch;
  globalThis.fetch = async (url) =>
    String(url).includes('api.php') ? json({ query: { pages: [{ title: 'Karma yoga', missing: true }] } }) : original(url);
  await assert.rejects(getWikiSummary('Karma yoga'), { kind: 'not-found' });
});

test('getWikiSummary validates its input', async () => {
  await assert.rejects(getWikiSummary('   '), { kind: 'invalid' });
});
