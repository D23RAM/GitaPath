<<<<<<< HEAD
# GitaPath

An interactive Bhagavad Gita reader built with HTML, CSS and vanilla JavaScript (ES modules, Fetch API, Local Storage). No frameworks, no build step.

## Run locally
    npm install     # only needed for ESLint
    npm start       # http://localhost:8080 (or use VS Code Live Server)
    npm run lint && npm test

## Implemented
Home (verse of the day, featured chapters), Chapters (dynamic cards, search), Chapter reader (`chapter.html?chapter=2&verse=47`, prev/next, favorites, notes, copy), Favorites & Notes (Local Storage), recently viewed chapters.

## Not yet implemented
Search page, Glossary UI (Wikimedia support exists in `js/api.js` and is unit-tested), Quiz, daily reflection.

## APIs
See `docs/api-notes.md`. English translation: Shri Purohit Swami via the Vedic Scriptures API. Explanations are written by GitaPath and labelled as such.

## Structure
`js/api.js` network + fallbacks · `storage.js` all Local Storage · `verses.js` verse card, notes, verse of the day · `chapters.js`, `chapter.js`, `home.js`, `favorites.js` page controllers · `main.js` header/footer · `css/base.css`, `css/components.css`.
=======
# BhagavadGita
>>>>>>> 66943931e354704f512b7994c5f71a006313c974
