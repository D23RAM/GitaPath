/**
 * Developer diagnostics for the two external APIs. Not used by the app itself.
 */
import { API, getChapters, getChapter, getVerse, getWikiSummary, loadChapters } from '../js/api.js';

const GLOSSARY_TITLES = [
  'Dharma', 'Karma', 'Moksha', 'Atman_(Hinduism)', 'Brahman', 'Bhakti_yoga', 'Karma_yoga', 'Jnana_yoga',
];

/** Append a result row to a table body. */
function addRow(tableId, label, status, details) {
  const row = document.querySelector(`#${tableId} tbody`).insertRow();
  row.insertCell().textContent = label;
  const statusCell = row.insertCell();
  statusCell.textContent = status;
  statusCell.className = status.startsWith('OK') ? 'ok' : status.startsWith('WARN') ? 'warn' : 'fail';
  row.insertCell().textContent = details;
}

/** Fetch without api.js so headers/status/CORS are reported exactly as the browser sees them. */
async function probe(label, url) {
  try {
    const response = await fetch(url, { headers: { Accept: 'application/json' } });
    const type = response.headers.get('content-type') ?? '(none)';
    let parsed = 'JSON parse failed';
    try {
      const data = JSON.parse(await response.text());
      parsed = Array.isArray(data) ? `JSON array (${data.length})` : `JSON object (${Object.keys(data).length} keys)`;
    } catch { /* keep default message */ }
    const good = response.ok && parsed.startsWith('JSON');
    addRow('raw', label, good ? 'OK' : `FAIL (HTTP ${response.status})`, `${type} · ${parsed} · final URL ${response.url}`);
  } catch (error) {
    addRow('raw', label, 'FAIL (blocked or offline)', String(error.message));
  }
}

async function check(label, fn) {
  try {
    addRow('mod', label, 'OK', await fn());
  } catch (error) {
    addRow('mod', label, `FAIL (${error.kind ?? 'error'})`, error.message);
  }
}

async function run() {
  for (const tbody of document.querySelectorAll('tbody')) tbody.replaceChildren();

  const v = API.VEDIC_BASE;
  await probe('Vedic: GET /chapters', `${v}/chapters`);
  await probe('Vedic: GET /chapter/2', `${v}/chapter/2`);
  await probe('Vedic: GET /slok/2/47', `${v}/slok/2/47`);
  await probe('Vedic: GET /slok/2/47/index.json', `${v}/slok/2/47/index.json`);
  await probe('Wikimedia REST: summary/Karma_yoga', `${API.WIKI_REST}/page/summary/Karma_yoga`);
  await probe('Wikimedia Action: extracts (origin=*)',
    `${API.WIKI_ACTION}?action=query&format=json&formatversion=2&origin=*&prop=extracts&exintro=1&explaintext=1&titles=Karma%20yoga`);

  await check('getChapters()', async () => {
    const chapters = await getChapters();
    return `${chapters.length} chapters, ${chapters.reduce((s, c) => s + c.verseCount, 0)} verses`;
  });
  await check('loadChapters() source', async () => (await loadChapters()).source);
  await check('getChapter(2)', async () => (await getChapter(2)).nameEnglish);
  await check('getVerse(2, 47)', async () => {
    const verse = await getVerse(2, 47);
    return `${verse.translations.length} translation(s): ${verse.translations[0]?.text.slice(0, 70)}…`;
  });
  await check('getVerse(4, 33) — expect 0 translations', async () => `${(await getVerse(4, 33)).translations.length} translation(s)`);

  for (const title of GLOSSARY_TITLES) {
    try {
      const s = await getWikiSummary(title);
      const status = s.extract.length < 80 ? 'WARN (very short)' : 'OK';
      addRow('wiki', title, status, `${s.title} · via ${s.source} · ${s.extract.length} chars · ${s.url}`);
    } catch (error) {
      addRow('wiki', title, `FAIL (${error.kind ?? 'error'})`, error.message);
    }
  }
}

document.getElementById('run').addEventListener('click', run);
