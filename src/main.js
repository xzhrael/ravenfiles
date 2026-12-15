import '@fontsource-variable/geist/wght.css';
import './styles.css';
import { categories, tools, featured, quick } from './catalog.js';
import { icon } from './icons.js';
import { openWorkspace } from './workspace.js';

const byId = new Map(tools.map(tool => [tool.id, tool]));
const categoryById = new Map(categories.map(category => [category.id, category]));
const app = document.querySelector('#app');
const pageSize = 12;
const translations = new Map(Object.entries({
  kompres: 'compress', konversi: 'convert', gambar: 'image', dokumen: 'document',
  potong: 'crop', putar: 'rotate', pindai: 'scan', hapus: 'remove', latar: 'background',
  gabung: 'merge', pisah: 'split', transkripsi: 'transcribe',
}));
const searchIndex = tools.map(tool => ({
  tool,
  name: tool.name.toLowerCase(),
  text: `${tool.name} ${tool.description} ${tool.id} ${categoryById.get(tool.category).label}`.toLowerCase(),
}));

function readHistory(key) {
  try {
    const values = JSON.parse(localStorage.getItem(`ravenfiles-${key}`));
    return Array.isArray(values) ? values.filter(id => byId.has(id)) : [];
  } catch { return []; }
}

function store(key, value) {
  try { localStorage.setItem(`ravenfiles-${key}`, typeof value === 'string' ? value : JSON.stringify(value)); } catch {}
}

let view = 'all';
let limit = pageSize;
let matches = [];
let favorites = readHistory('favorites');
let recent = readHistory('recent');
const navItem = (id, name, glyph) => `<button class="nav-item" data-view="${id}">${icon(glyph, 19)}<span>${name}</span></button>`;
const primaryViews = [['all', 'Overview', 'grid'], ['favorites', 'Favorites', 'heart'], ['recent', 'Recent tools', 'clock']];
const categoryButtons = categories.map(item => navItem(item.id, item.label, item.icon)).join('');

app.innerHTML = `
  <a class="skip" href="#main">Skip to content</a>
  <aside class="sidebar" id="sidebar">
    <div class="sidebar-heading">
      <a class="brand" href="${import.meta.env.BASE_URL}">Ravenfiles</a>
      <button class="sidebar-close icon-button" type="button" aria-label="Close menu">${icon('close', 18)}</button>
    </div>
    <nav aria-label="Workspace">
      ${primaryViews.map(([id, label, glyph]) => navItem(id, label, glyph)).join('')}
      <p class="nav-label">Categories</p>
      ${categoryButtons}
    </nav>
    <div class="sidebar-bottom">
      <button class="nav-item" type="button" data-privacy>${icon('lock', 17)} Privacy details</button>
    </div>
  </aside>
  <div class="page">
    <header class="topbar">
      <div class="breadcrumb"><a class="brand" href="${import.meta.env.BASE_URL}">Ravenfiles</a><span id="crumb">Overview</span></div>
      <nav class="desktop-nav" aria-label="Workspace">
        ${primaryViews.map(([id, label]) => `<button type="button" class="nav-item" data-view="${id}">${label}</button>`).join('')}
      </nav>
      <button type="button" class="theme-icon" data-theme-toggle></button>
      <button class="menu-button" type="button" aria-label="Menu" aria-controls="sidebar" aria-expanded="false">${icon('menu')}</button>
      <button type="button" class="search-box search-trigger" aria-haspopup="dialog" aria-controls="search-dialog">
        ${icon('search', 18)}<span>Search tools</span>
        <kbd id="key-hint" aria-hidden="true">Ctrl K</kbd>
      </button>
    </header>
    <main id="main" class="content" tabindex="-1">
      <div id="home">
        <section class="overview-heading" aria-labelledby="hero-title">
          <h1 id="hero-title">Local file tools</h1>
          <p>Edit PDFs, resize images, and convert media right in your browser.</p>
          <button class="primary" type="button" data-browse>Browse ${tools.length} tools</button>
        </section>
        <section class="featured" aria-labelledby="featured-title">
          <h2 id="featured-title">Common tasks</h2>
          <div class="featured-grid">
            ${featured.map(id => featuredCard(byId.get(id))).join('')}
          </div>
        </section>
      </div>
      <section id="catalog" class="catalog" aria-labelledby="catalog-title">
        <div class="section-heading">
          <div><h2 id="catalog-title" tabindex="-1">All tools</h2><p id="catalog-description">Find an operation or browse by file type.</p></div>
          <span id="count" class="count" role="status"></span>
        </div>
        <div id="category-filters" class="filters" role="group" aria-label="Filter by file type">
          <button class="filter" data-view="all" type="button">${icon('grid', 17)} All tools</button>
          ${categories.map(item => `<button class="filter" data-view="${item.id}" type="button">${icon(item.icon, 17)} ${item.label}</button>`).join('')}
        </div>
        <div id="tool-list" class="tool-grid"></div>
        <div class="catalog-more" hidden><button type="button" class="secondary" data-more>Show more tools ${icon('down', 16)}</button></div>
      </section>
      <aside class="privacy-strip" id="privacy-note" aria-label="Privacy information">
        <span class="privacy-mark">${icon('lock', 17)}</span>
        <div><strong>Your files stay in this browser.</strong><p>Background removal and transcription may download models on first use. Theme, favorites, and recent tool IDs are saved on this device.</p></div>
      </aside>
      <section id="privacy-page" class="privacy-page" aria-labelledby="privacy-title" hidden>
        <h1 id="privacy-title" tabindex="-1">Privacy</h1>
        <p class="privacy-lede">What Ravenfiles does with your files, and the small amount of data it keeps in your browser.</p>
        <section>
          <h2>Your files stay on your device</h2>
          <p>Every tool runs in your browser with JavaScript, WebAssembly, and Web Workers. Ravenfiles has no upload endpoint, so the contents of the files you open are never sent to a server.</p>
        </section>
        <section>
          <h2>Model downloads</h2>
          <p>Background removal and transcription download public model files from Hugging Face the first time you use them. Those requests carry no file content. Your file is processed locally after the model loads. OCR language data and PDF assets ship with the site.</p>
        </section>
        <section>
          <h2>What is stored in your browser</h2>
          <p>Ravenfiles saves these values in <code>localStorage</code>:</p>
          <ul>
            <li>Your theme choice.</li>
            <li>Favorite tool IDs.</li>
            <li>Recent tool IDs.</li>
          </ul>
          <p>File contents, file names, and results are never stored there. The site has no accounts or cookies, and it loads no analytics or tracking scripts.</p>
        </section>
        <section>
          <h2>Network metadata</h2>
          <p>GitHub Pages hosts this site, so GitHub receives standard connection data such as your IP address and browser version, as it would for any page it serves. Hugging Face receives the model download requests described above. Neither is connected to the files you process.</p>
        </section>
        <section>
          <h2>Deleting stored data</h2>
          <p>Clear site data for this site in your browser settings to remove the saved theme, favorites, and recent tools. Files you have already downloaded remain wherever you saved them.</p>
        </section>
        <button type="button" class="secondary" data-close-privacy>Back to tools</button>
      </section>
      <footer class="footer">
        <span>Ravenfiles</span>
        <div><button type="button" class="footer-privacy" data-privacy>Privacy details</button><span>Quick access</span>${quick.map(id => `<button type="button" data-tool="${id}">${byId.get(id).name}</button>`).join('')}</div>
      </footer>
    </main>
  </div>
  <div class="menu-scrim" aria-hidden="true"></div>
  <dialog id="search-dialog" class="workspace-dialog search-dialog" aria-labelledby="search-title">
    <header class="search-header">
      <h2 id="search-title"><label for="search">Search tools</label></h2>
      <button type="button" class="icon-button" data-close-search aria-label="Close search">${icon('close', 18)}</button>
    </header>
    <form class="search-box search-form" role="search">
      ${icon('search', 18)}
      <input id="search" type="search" placeholder="Try PDF, resize, or MP4" autocomplete="off" autofocus>
    </form>
    <p id="search-status" role="status"></p>
    <ul id="search-results" class="search-results" aria-label="Matching tools"></ul>
  </dialog>
  <dialog id="workspace" aria-labelledby="tool-title"></dialog>`;

function featuredCard(tool) {
  return `<button type="button" class="feature-card" data-tool="${tool.id}">
    ${icon(tool.icon, 20)}
    <span><strong>${tool.name}</strong><small>${tool.description}</small></span>
  </button>`;
}

function toolCard(tool) {
  const saved = favorites.includes(tool.id);
  return `<article class="tool-card">
    <button type="button" class="tool-link" data-tool="${tool.id}">
      <span class="tool-icon">${icon(tool.icon, 19)}</span><span class="tool-label"><strong>${tool.name}</strong><small>${tool.description}</small></span>
    </button>
    <button class="favorite icon-button" type="button" data-favorite="${tool.id}" aria-label="Favorite: ${tool.name}" aria-pressed="${saved}">${icon('heart', 17)}</button>
  </article>`;
}

const search = document.querySelector('#search');
const searchTrigger = document.querySelector('.search-trigger');
const searchDialog = document.querySelector('#search-dialog');
const searchResults = document.querySelector('#search-results');
const searchStatus = document.querySelector('#search-status');
const visibleSearchRows = 5;
const searchSizeObserver = new ResizeObserver(fitSearchResults);
const workspace = document.querySelector('#workspace');
const catalog = document.querySelector('#catalog');
let title = document.querySelector('#catalog-title');
const list = document.querySelector('#tool-list');
const more = document.querySelector('.catalog-more');
const home = document.querySelector('#home');
const privacy = document.querySelector('#privacy-note');
const privacyPage = document.querySelector('#privacy-page');
const privacyTitle = document.querySelector('#privacy-title');
let privacyTrigger;
const filters = document.querySelector('#category-filters');
const sidebar = document.querySelector('#sidebar');
const menu = document.querySelector('.menu-button');
const scrim = document.querySelector('.menu-scrim');
const mobile = matchMedia('(max-width: 860px)');
const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const reveals = new WeakMap();

function reveal(element) {
  if (!motion.matches || !element.animate) return;
  reveals.get(element)?.cancel();
  reveals.set(element, element.animate(
    [{ opacity: .82, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }],
    { duration: 280, easing: 'cubic-bezier(.22, 1, .36, 1)' }
  ));
}

function renderCatalog() {
  const category = categoryById.get(view);
  const folder = view === 'favorites' ? 'Favorites' : view === 'recent' ? 'Recent tools' : category?.label;
  const dedicated = Boolean(folder);
  home.hidden = dedicated;
  privacy.hidden = dedicated;
  document.querySelector('#crumb').textContent = folder || 'Overview';
  const headingTag = dedicated ? 'h1' : 'h2';
  if (title.localName !== headingTag) {
    const next = document.createElement(headingTag);
    next.id = title.id;
    next.tabIndex = -1;
    title.replaceWith(next);
    title = next;
  }
  title.textContent = folder || 'All tools';
  document.querySelector('#catalog-description').textContent = folder === 'Favorites' ? 'Tools you have saved for quick access.'
    : folder === 'Recent tools' ? 'Tools you opened on this device.'
    : category?.detail || 'Find an operation or browse by file type.';
  filters.hidden = view === 'favorites' || view === 'recent';

  const source = view === 'favorites' ? favorites.map(id => byId.get(id)) : view === 'recent' ? recent.map(id => byId.get(id)) : tools;
  matches = category ? source.filter(tool => tool.category === view) : source;
  document.querySelector('#count').textContent = `${matches.length} ${matches.length === 1 ? 'tool' : 'tools'}`;
  list.innerHTML = matches.length ? matches.slice(0, limit).map(toolCard).join('') : `
    <div class="empty-list">${icon(view === 'favorites' ? 'heart' : 'clock', 27)}
      <strong>${view === 'favorites' ? 'No saved tools yet' : 'No recent tools yet'}</strong>
      <p>${view === 'favorites' ? 'Use the heart beside a tool to save it here.' : 'Open a tool and it will appear here.'}</p>
      <button type="button" class="secondary" data-view="all">Back to all tools</button>
    </div>`;
  more.hidden = matches.length <= limit;

  document.querySelectorAll('.nav-item').forEach(button => {
    if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  filters.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
}

function syncTheme() {
  const light = document.documentElement.dataset.theme === 'light';
  const button = document.querySelector('[data-theme-toggle]');
  button.setAttribute('aria-label', `Switch to ${light ? 'dark' : 'light'} mode`);
  button.innerHTML = icon(light ? 'moon' : 'sun', 18);
}

function syncMenu(open = false, restore = false) {
  open = Boolean(open && mobile.matches);
  menu.setAttribute('aria-expanded', String(open));
  sidebar.classList.toggle('menu-open', open);
  sidebar.inert = !open;
  sidebar.setAttribute('aria-hidden', String(!open));
  document.querySelector('.page').inert = open;
  document.documentElement.classList.toggle('drawer-open', open);
  if (restore && mobile.matches) menu.focus();
}

mobile.addEventListener('change', () => syncMenu());
syncMenu();
syncTheme();
renderCatalog();
if (location.hash === '#privacy') openPrivacy({ push: false, focus: false });
if (/Mac/i.test(navigator.platform)) document.querySelector('#key-hint').textContent = '⌘ K';

function openPrivacy({ push = true, focus = true } = {}) {
  if (!privacyPage.hidden) return;
  privacyTrigger = document.activeElement === document.body ? null : document.activeElement;
  home.hidden = true;
  catalog.hidden = true;
  privacy.hidden = true;
  privacyPage.hidden = false;
  document.querySelector('#crumb').textContent = 'Privacy';
  if (push) history.pushState({ privacy: true }, '', '#privacy');
  if (focus) privacyTitle.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function closePrivacy({ useHistory = true, restoreFocus = true } = {}) {
  if (privacyPage.hidden) return;
  privacyPage.hidden = true;
  catalog.hidden = false;
  renderCatalog();
  if (useHistory) {
    if (history.state?.privacy) history.back();
    else history.replaceState(null, '', location.pathname + location.search);
  }
  if (restoreFocus) {
    const target = privacyTrigger?.isConnected ? privacyTrigger : document.querySelector('.footer-privacy');
    target?.focus({ preventScroll: true });
  }
}

window.addEventListener('popstate', () => {
  if (location.hash === '#privacy') openPrivacy({ push: false });
  else closePrivacy({ useHistory: false });
});

function setView(next, { fromFilter = false, scroll = true } = {}) {
  if (!privacyPage.hidden) closePrivacy({ restoreFocus: false });
  const changed = next !== view;
  const wasOverview = !home.hidden;
  view = next;
  limit = pageSize;
  renderCatalog();
  if (changed) {
    if (fromFilter) reveal(list);
    else reveal(home.hidden ? catalog : home);
  }
  if (!scroll) return;
  if (fromFilter && (wasOverview || !home.hidden)) {
    catalog.scrollIntoView({ block: 'start' });
  } else if (!fromFilter) {
    if (home.hidden) title.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

function findTools(terms) {
  if (!terms.length) return featured.map(id => byId.get(id));
  const nameMatches = [];
  const otherMatches = [];
  for (const { tool, name, text } of searchIndex) {
    if (terms.every(term => name.includes(term))) nameMatches.push(tool);
    else if (terms.every(term => text.includes(term))) otherMatches.push(tool);
  }
  return [...nameMatches, ...otherMatches];
}

function fitSearchResults() {
  const rows = Array.from(searchResults.children).slice(0, visibleSearchRows);
  const height = rows.reduce((total, row) => total + row.getBoundingClientRect().height, 0);
  searchResults.style.maxHeight = `${height}px`;
}

function renderSearch() {
  const terms = (search.value.toLowerCase().match(/[a-z0-9]+/g) || []).map(term => translations.get(term) || term);
  const results = findTools(terms);
  searchStatus.textContent = !terms.length ? 'Common tasks'
    : results.length ? `${results.length} ${results.length === 1 ? 'tool' : 'tools'} found`
    : 'No matching tools. Try a file type or a shorter search.';
  searchResults.innerHTML = results.map(tool => `
    <li><button type="button" class="search-result" data-tool="${tool.id}">
      ${icon(tool.icon, 19)}
      <span><strong>${tool.name}</strong><small>${tool.description}</small></span>
    </button></li>`).join('');
  searchSizeObserver.disconnect();
  const capped = results.length > visibleSearchRows;
  searchResults.classList.toggle('has-more-results', capped);
  if (capped) {
    fitSearchResults();
    Array.from(searchResults.children).slice(0, visibleSearchRows).forEach(row => searchSizeObserver.observe(row));
  } else {
    searchResults.style.removeProperty('max-height');
  }
  searchResults.scrollTop = 0;
}

function openSearch() {
  if (workspace.open) return;
  if (!searchDialog.open) {
    syncMenu(false);
    searchDialog.showModal();
    renderSearch();
  }
  search.focus();
  search.select();
}

searchTrigger.addEventListener('click', openSearch);
searchDialog.querySelector('[data-close-search]').addEventListener('click', () => searchDialog.close());
searchDialog.addEventListener('close', () => {
  if (searchDialog.open) return;
  searchSizeObserver.disconnect();
  if (!workspace.open) searchTrigger.focus({ preventScroll: true });
});
search.addEventListener('input', renderSearch);
search.form.addEventListener('submit', event => {
  event.preventDefault();
  searchResults.querySelector('button')?.click();
});
searchDialog.addEventListener('keydown', event => {
  if (event.isComposing || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
  const buttons = [...searchResults.querySelectorAll('button')];
  const current = buttons.indexOf(document.activeElement);
  if (!buttons.length || (event.target !== search && current < 0)) return;
  event.preventDefault();
  if (event.key === 'ArrowDown') buttons[Math.min(current + 1, buttons.length - 1)].focus();
  else if (current > 0) buttons[current - 1].focus();
  else search.focus();
});
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !workspace.open) {
    event.preventDefault();
    openSearch();
  }
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') syncMenu(false, true);
  if (event.key === 'Tab' && menu.getAttribute('aria-expanded') === 'true') {
    const focusable = [...sidebar.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled)')]
      .filter(control => control.offsetParent !== null);
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!first || !last) return;
    if (!sidebar.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});

scrim.addEventListener('click', () => syncMenu(false, true));

app.addEventListener('click', event => {
  const target = event.target.closest('button, .brand');
  if (!target) return;
  if (target.matches('.brand')) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const fromDrawer = sidebar.contains(target);
    syncMenu(false);
    setView('all');
    if (fromDrawer) menu.focus();
  } else if (target.matches('.menu-button')) {
    const open = target.getAttribute('aria-expanded') === 'false';
    syncMenu(open);
    if (open) sidebar.querySelector('.sidebar-close').focus();
  } else if (target.matches('.sidebar-close')) syncMenu(false, true);
  else if (target.hasAttribute('data-theme-toggle')) {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    store('theme', next);
    syncTheme();
  } else if (target.hasAttribute('data-view')) {
    syncMenu(false, target.dataset.view === 'all' && sidebar.contains(target));
    const filter = target.classList.contains('filter');
    setView(target.dataset.view, { fromFilter: filter });
    if (!target.isConnected) home.querySelector('[data-browse]').focus({ preventScroll: true });
  } else if (target.hasAttribute('data-browse')) {
    title.focus({ preventScroll: true });
    catalog.scrollIntoView({ block: 'start', behavior: motion.matches ? 'smooth' : 'instant' });
  } else if (target.hasAttribute('data-privacy')) {
    syncMenu(false, mobile.matches);
    openPrivacy();
  } else if (target.hasAttribute('data-close-privacy')) {
    closePrivacy();
  } else if (target.hasAttribute('data-more')) {
    const firstNewIndex = limit;
    const nextTools = matches.slice(firstNewIndex, firstNewIndex + pageSize);
    limit += nextTools.length;
    list.insertAdjacentHTML('beforeend', nextTools.map(toolCard).join(''));
    more.hidden = matches.length <= limit;
    for (const card of Array.from(list.children).slice(firstNewIndex)) reveal(card);
    const firstNewTool = list.children[firstNewIndex]?.querySelector('.tool-link');
    firstNewTool?.focus({ preventScroll: true });
    firstNewTool?.scrollIntoView({ block: 'nearest', behavior: motion.matches ? 'smooth' : 'instant' });
  } else if (target.hasAttribute('data-favorite')) {
    const id = target.dataset.favorite;
    favorites = favorites.includes(id) ? favorites.filter(value => value !== id) : [...favorites, id];
    store('favorites', favorites);
    if (view === 'favorites' && !favorites.includes(id)) {
      renderCatalog();
      (list.querySelector('.favorite') || title).focus();
    } else target.setAttribute('aria-pressed', String(favorites.includes(id)));
  } else if (target.hasAttribute('data-tool')) {
    const id = target.dataset.tool;
    const fromSearch = searchResults.contains(target);
    if (fromSearch) searchDialog.close();
    recent = [id, ...recent.filter(value => value !== id)].slice(0, 30);
    store('recent', recent);
    const tool = byId.get(id);
    openWorkspace(workspace, tool, categoryById.get(tool.category), fromSearch ? searchTrigger : target, () => {
      if (view === 'recent') renderCatalog();
      const returnFocus = fromSearch ? searchTrigger
        : view === 'recent' ? list.querySelector(`[data-tool="${id}"]`) : target;
      returnFocus?.focus();
    });
  }
});
