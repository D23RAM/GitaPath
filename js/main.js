/** Shared site chrome: header, mobile nav, footer. Imported by every page script. */
const LINKS = [['index.html', 'Home'], ['chapters.html', 'Explore Chapters'], ['index.html#teachings', 'Teachings'], ['search.html', 'Search'], ['quiz.html', 'Daily Quiz'], ['favorites.html', 'My Favorites']];
const file = location.pathname.split('/').pop() || 'index.html';
const current = file === 'chapter.html' ? 'chapters.html' : file;

const header = document.getElementById('site-header');
if (header) {
  header.className = 'site-header';
  header.innerHTML = `<div class="container bar">
    <a class="brand" href="index.html"><img src="images/logo.svg" alt="" width="36" height="36">GitaPath</a>
    <button class="btn ghost nav-toggle" type="button" aria-expanded="false" aria-controls="nav">Menu</button>
    <nav id="nav" class="nav" aria-label="Main">${LINKS.map(([href, label]) =>
      `<a href="${href}"${href === current && !href.includes('#') ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav></div>`;
  const toggle = header.querySelector('.nav-toggle');
  toggle.addEventListener('click', () => {
    const open = header.querySelector('#nav').classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
  });
}

const footer = document.getElementById('site-footer');
if (footer) {
  footer.innerHTML = `<div class="container"><p><strong>GitaPath</strong> – an independent educational project; not affiliated with any religious organisation.</p>
    <p>Verse data: <a href="https://vedicscriptures.github.io/">Vedic Scriptures API</a>. English translation: Shri Purohit Swami, via that API.</p></div>`;
}
