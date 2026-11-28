# Bhagavad Gita API – endpoints & response structures

Source: <https://vedicscriptures.github.io/> (official documentation page, read directly).
Base URL: `https://vedicscriptures.github.io` · No API key · JSON · MIT licence.

> **Verification status** – the three endpoints and the field names below come from the official
> documentation page's own examples. They were **not** confirmed by a live `fetch()` from the
> environment this project was built in (it could not resolve `vedicscriptures.github.io`).
> Run the check in "Verify it yourself" below once in your browser to confirm.

## Endpoints

| Method | Path | Returns |
|---|---|---|
| GET | `/chapters` | Array of all chapter objects |
| GET | `/chapter/:ch` | One chapter object (`:ch` = 1–18) |
| GET | `/slok/:ch/:sl` | One verse object (`:ch` = chapter, `:sl` = verse number) |

## Chapter object (`/chapters`, `/chapter/:ch`)

| Property | Type | Meaning | Used as |
|---|---|---|---|
| `chapter_number` | number | 1–18 | chapter number |
| `verses_count` | number | verses in the chapter | verse count, pagination, verse of the day |
| `name` | string | Sanskrit name (Devanagari), e.g. `मोक्षसंन्यासयोग` | Sanskrit chapter name |
| `translation` | string | English-lettered name, e.g. `Moksha Sanyaas Yoga` | English chapter title |
| `transliteration` | string | e.g. `Mokṣha Sanyās Yog` | title fallback |
| `meaning.en` / `meaning.hi` | string | short meaning | subtitle |
| `summary.en` / `summary.hi` | string | chapter summary | chapter description |

**Caveat seen in the official docs:** the example output for `/chapters` shows chapter 1 with only
`chapter_number`, `verses_count` and `name`, while chapter 18 has every field. The `/chapter/1`
example likewise shows only those three fields. `js/api.js` therefore treats `translation`,
`transliteration`, `meaning` and `summary` as optional and falls back gracefully
(title → transliteration → "Chapter N"; missing summary → a neutral message).

## Verse object (`/slok/:ch/:sl`)

| Property | Type | Meaning |
|---|---|---|
| `_id` | string | e.g. `BG1.1` |
| `chapter`, `verse` | number | position |
| `slok` | string | Sanskrit (Devanagari), lines separated by `\n`, ends with `\|\|१-१\|\|` |
| `transliteration` | string | Roman transliteration, lines separated by `\n` |
| `<author-key>` | object | one object per commentator/translator, each with `author` plus language fields |

Author keys seen in the documented example: `tej`, `siva`, `purohit`, `chinmay`, `san`, `adi`, `gambir`,
`madhav`, `anand`, `rams`, `raman`, `abhinav`, `sankar`, `jaya`, `vallabh`, `ms`, `srid`, `dhan`, `venkat`, `puru`, `neel`.

Language fields: `et` = English translation, `ec` = English commentary, `ht` = Hindi translation,
`hc` = Hindi commentary, `sc` = Sanskrit commentary.

**English translation used by GitaPath:** first non-empty `et` from `siva` (Swami Sivananda) →
`purohit` → `gambir` → `adi` → `san`. The leading verse number the API prepends (e.g. `1.1 `) is removed.
The author's name is shown under each translation.

Responses are large (full commentaries), so the chapter page loads **10 verses per page**
(`VERSES_PER_PAGE` in `js/config.js`) instead of up to 78 at once.

## Verify it yourself (30 seconds)

Open any page of the site (or any page), open DevTools → Console, and run:

```js
const base = 'https://vedicscriptures.github.io';
const [list, one, verse] = await Promise.all([
  fetch(`${base}/chapters`).then(r => r.json()),
  fetch(`${base}/chapter/2`).then(r => r.json()),
  fetch(`${base}/slok/2/47`).then(r => r.json()),
]);
console.log(list.length, list[1]);       // expect 18 chapters
console.log(one);                         // chapter object
console.log(Object.keys(verse), verse.siva?.et); // verse object + English text
```

If any property differs from this document, update the normalisers in `js/api.js`
(`normalizeChapter`, `normalizeVerse`, `ENGLISH_TRANSLATION_SOURCES`) – they are the only place
that knows the raw API field names.
