# API notes (verified in Phase 1)

## 1. Vedic Scriptures API — https://vedicscriptures.github.io/

Static JSON on GitHub Pages (MIT licence). No key, no documented rate limit.

| Endpoint | Returns | Notes |
|---|---|---|
| `GET /chapters` | array of 18 chapters | **Fully populated.** The docs page shows a truncated sample; the real data has every field for every chapter. |
| `GET /chapter/:ch` | one chapter | same shape as an array item |
| `GET /slok/:ch/:sl` | one verse | ~52 KB average per verse (≈13 KB gzipped), max ≈ 443 KB |

Chapter: `chapter_number, verses_count, name (Devanagari), translation (English name), transliteration, meaning.{en,hi}, summary.{en,hi}`

Verse: `_id ("BG2.47"), chapter, verse (integers), slok, transliteration`, plus one object per
translator/commentator (`siva, purohit, gambir, adi, san, prabhu, tej, rams, chinmay, …`), each with
`author` and one or more of `et` (English translation), `ec` (English commentary), `ht`/`hc` (Hindi), `sc` (Sanskrit commentary).

### Findings from auditing all 701 verses

1. **Verse total is 701.** Chapter 2 has 72 verses, chapter 13 has 35, chapter 18 has 78.
2. **Colophon files.** `/slok/2/73` (and the equivalent `count + 1` for other chapters) exists but is the chapter-end formula, not a verse. `api.js` refuses to request it.
3. **Placeholders.** Missing commentary is the string "`<Author> did not comment on this sloka`". Filtered out by `api.js`.
4. **Verse-number prefix.** 695 of 701 English translations start with "2.47 " or "1.1. " — stripped by `api.js`.
5. **Text corruption — "qu" is deleted** from the Sivananda (`siva`), Gambirananda (`gambir`), Adidevananda (`adi`) and Sankaranarayan (`san`) English text and from Sivananda's commentary: "equal" → "eal", "conquered" → "conered". Gambirananda has no letter "q" anywhere in 701 verses. Purohit (`purohit`) and Prabhupada (`prabhu`) are intact. Chapter summaries are intact.
6. **Six verses have no English translation** except Prabhupada's: 4.33, 6.38, 8.1, 10.15, 12.3, 12.18.
7. Live HTTP behaviour (CORS headers, redirect from `/chapters` to `/chapters/`) could not be tested from the build sandbox. `api.js` retries a missing/non-JSON response at `<path>/index.json`. Run `dev/api-check.html` in a browser to confirm.

## 2. Wikimedia (English Wikipedia)

| API | Endpoint | Used for |
|---|---|---|
| REST | `GET https://en.wikipedia.org/api/rest_v1/page/summary/{title}` | primary: glossary summaries |
| Action | `GET https://en.wikipedia.org/w/api.php?action=query&prop=extracts|info|pageimages&exintro&explaintext&origin=*…` | fallback if REST fails for transport reasons |

REST fields used: `type, title, titles.normalized, description, extract, thumbnail.source, content_urls.desktop.page`.
(The older RESTBase 1.3.0 spec lists `thumbnail.uri`; the service's own contract test uses `thumbnail.source`, which is what we read.)
`type` can be `standard`, `disambiguation`, `no-extract`, `mainpage`; the latter three are treated as "no usable summary".

CORS: MediaWiki's Action API needs `origin=*` for anonymous browser requests (documented on mediawiki.org, *Manual:CORS*).
Requests carry no custom headers, so no preflight is triggered.

Licence: Wikipedia text is CC BY-SA 4.0 — the glossary must show attribution and link to the article.

Glossary titles to confirm in `dev/api-check.html` before Phase 4: `Dharma, Karma, Moksha, Atman_(Hinduism), Brahman, Bhakti_yoga, Karma_yoga, Jnana_yoga`.
