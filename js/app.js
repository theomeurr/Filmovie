import { allDiscs, saveDisc, deleteDisc, saveMany } from './db.js';
import * as tmdb from './tmdb.js';
import { startScan, scanPhoto } from './scanner.js';

const FORMATS = { dvd: 'DVD', bd: 'Blu-ray', uhd: '4K UHD' };
const CONDITIONS = ['Neuf sous blister', 'Comme neuf', 'Bon', 'Usé'];
const view = document.getElementById('view');
const sheet = document.getElementById('sheet');
let discs = [];
let tab = 'shelf';
const filters = { q: '', format: '', type: '', sort: 'title' };
let stopCamera = null;

// Petit constructeur de DOM : tout texte passe par des nœuds texte (pas d'innerHTML).
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') el.style.cssText = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false && c !== ''));
  return el;
}

function toast(message) {
  const t = document.getElementById('toast');
  // Une modale recouvre la page : le message doit vivre dans la modale pour rester visible.
  (sheet.open ? sheet : document.body).append(t);
  t.textContent = message;
  t.classList.add('on');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('on'), 3200);
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const owned = () => discs.filter((d) => d.status === 'owned');
const sortTitle = (t) => t.replace(/^(le |la |les |l'|l’|un |une |the |a )/i, '');
const directors = (d) => [...new Set(d.films.map((f) => f.director).filter(Boolean))].join(', ');
const coverOf = (d) => d.cover || d.films.find((f) => f.cover)?.cover || '';
const coverEl = (src, title) => src ? h('img', { src, alt: title, loading: 'lazy' }) : h('div', { className: 'noposter' }, title);
const badges = (d) => h('p', { className: 'badges' },
  d.formats.map((f) => h('span', { className: `badge ${f}` }, FORMATS[f])),
  d.type === 'coffret' && h('span', { className: 'badge' }, `Coffret · ${d.films.length} films`),
  d.steelbook && h('span', { className: 'badge' }, 'Steelbook'),
  d.collector && h('span', { className: 'badge' }, 'Collector'));

async function reload() {
  discs = await allDiscs();
  render();
}

function render() {
  stopCamera?.(); stopCamera = null;
  const films = owned().reduce((n, d) => n + d.films.length, 0);
  document.getElementById('tagline').textContent = `${films} film${films > 1 ? 's' : ''} · ${owned().length} boîtier${owned().length > 1 ? 's' : ''}`;
  document.querySelectorAll('nav [data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  view.replaceChildren(...({ shelf: collectionView, wish: wishView, stats: statsView, scan: scanView })[tab]());
}

/* ---------- Collection ---------- */

function visible(status) {
  const q = filters.q.toLowerCase();
  const num = (v) => Number(v) || 0;
  const sorters = {
    title: (a, b) => sortTitle(a.title).localeCompare(sortTitle(b.title), 'fr'),
    director: (a, b) => directors(a).localeCompare(directors(b), 'fr') || num(a.films[0]?.year) - num(b.films[0]?.year),
    year: (a, b) => num(a.films[0]?.year) - num(b.films[0]?.year),
    added: (a, b) => b.addedAt - a.addedAt,
  };
  return discs.filter((d) => d.status === status
    && (!filters.format || d.formats.includes(filters.format))
    && (!filters.type || d.type === filters.type)
    && (!q || [d.title, d.publisher, ...d.films.flatMap((f) => [f.title, f.originalTitle, f.director])]
      .some((s) => s?.toLowerCase().includes(q))))
    .sort(sorters[filters.sort]);
}

function select(key, options) {
  return h('select', { 'aria-label': key, onchange: (e) => { filters[key] = e.target.value; renderList(); } },
    options.map(([v, label]) => h('option', { value: v, selected: filters[key] === v }, label)));
}

function collectionView() {
  if (!owned().length) {
    return [h('div', { className: 'empty' },
      h('p', { className: 'quote' }, 'Ta collection est vide pour l’instant.'),
      h('button', { className: 'primary', onclick: () => addFlow('owned') }, 'Ajouter mon premier disque'))];
  }
  return [
    h('div', { className: 'filters' },
      h('input', { type: 'search', placeholder: 'Titre, réalisateur, éditeur…', value: filters.q, oninput: (e) => { filters.q = e.target.value; renderList(); } }),
      select('format', [['', 'Tous formats'], ...Object.entries(FORMATS)]),
      select('type', [['', 'Tout'], ['unique', 'Uniques'], ['coffret', 'Coffrets']]),
      select('sort', [['title', 'Par titre'], ['director', 'Par réalisateur'], ['year', 'Par année'], ['added', 'Récents']])),
    h('div', { id: 'list' }, listContent()),
  ];
}

function renderList() {
  document.getElementById('list')?.replaceChildren(...listContent());
}

function listContent() {
  const list = visible('owned');
  if (!list.length) return [h('p', { className: 'empty' }, 'Aucun disque ne correspond.')];
  return [ficheList(list)];
}

// Une fiche par boîtier : affiche, titre, puis les informations utiles en clair.
const ficheList = (list) => h('ul', { className: 'fiches' }, list.map((d) => {
  const [first] = d.films;
  const coffret = d.type === 'coffret';
  const seen = d.films.filter((f) => f.seen).length;
  const status = d.status === 'owned' && [
    seen && (coffret ? `${seen}/${d.films.length} vus` : 'Vu'),
    !coffret && first?.rating && '★'.repeat(first.rating),
  ].filter(Boolean).join(' · ');
  return h('li', {}, h('button', { className: 'fiche', onclick: () => discSheet(d) },
    coverEl(coverOf(d), ''),
    h('span', { className: 'infos' },
      h('strong', {}, d.title),
      h('span', {}, [directors(d), !coffret && first?.year].filter(Boolean).join(' · ')),
      coffret && h('span', { className: 'contenu' }, d.films.map((f) => f.title).join(', ')),
      h('span', { className: 'badges' },
        d.formats.map((f) => h('span', { className: 'badge' }, FORMATS[f])),
        coffret && h('span', { className: 'badge alt' }, `Coffret · ${d.films.length} films`),
        d.steelbook && h('span', { className: 'badge alt' }, 'Steelbook'),
        d.collector && h('span', { className: 'badge alt' }, 'Collector')),
      status && h('span', { className: 'status' }, status))));
}));

function wishView() {
  const list = visible('wish');
  return [h('h2', {}, 'La liste d’envies'),
    list.length ? ficheList(list) : h('p', { className: 'empty' }, 'Les éditions que tu guettes apparaîtront ici.'),
    h('p', { className: 'center' }, h('button', { className: 'primary', onclick: () => addFlow('wish') }, 'Ajouter une envie'))];
}

/* ---------- Fiche ---------- */

function openSheet(...children) {
  stopCamera?.(); stopCamera = null;
  sheet.replaceChildren(h('button', { className: 'close', 'aria-label': 'Fermer', onclick: () => sheet.close() }, '×'), ...children.flat().filter(Boolean));
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
sheet.addEventListener('close', () => { stopCamera?.(); stopCamera = null; document.body.append(document.getElementById('toast')); });

function discSheet(d) {
  const update = async () => { await saveDisc(d); await reload(); discSheet(d); };
  const info = [d.publisher && `Éditeur : ${d.publisher}`, d.zone && `Zone : ${d.zone}`, d.condition && `État : ${d.condition}`, d.barcode && `Code-barres : ${d.barcode}`].filter(Boolean);
  openSheet(
    h('div', { className: 'hero' }, coverEl(coverOf(d), d.title)),
    h('h2', {}, d.title),
    badges(d),
    info.length > 0 && h('p', { className: 'meta' }, info.join(' · ')),
    d.notes && h('p', { className: 'notes' }, d.notes),
    d.films.map((f) => h('article', { className: 'film' },
      d.type === 'coffret' && coverEl(f.cover, f.title),
      h('div', {},
        h('h3', {}, f.title, f.year && h('em', {}, ` ${f.year}`)),
        h('p', { className: 'meta' }, [f.director, f.runtime && `${f.runtime} min`, f.genres?.join(', ')].filter(Boolean).join(' · ')),
        d.status === 'owned' && h('div', { className: 'rating' },
          h('label', {}, h('input', { type: 'checkbox', checked: !!f.seen, onchange: (e) => { f.seen = e.target.checked; update(); } }), ' Vu'),
          [1, 2, 3, 4, 5].map((n) => h('button', { className: n <= (f.rating || 0) ? 'star on' : 'star', 'aria-label': `${n} sur 5`, onclick: () => { f.rating = f.rating === n ? 0 : n; update(); } }, '★')))))),
    h('div', { className: 'actions' },
      d.status === 'wish' && h('button', { className: 'primary', onclick: () => { d.status = 'owned'; d.addedAt = Date.now(); update(); toast('Ajouté à ta collection.'); } }, 'Je l’ai acheté'),
      h('button', { onclick: () => editForm(structuredClone(d)) }, 'Modifier'),
      h('button', { className: 'danger', onclick: async () => {
        if (!confirm(`Retirer « ${d.title} » de la collection ?`)) return;
        await deleteDisc(d.id); sheet.close(); await reload();
      } }, 'Retirer')));
}

/* ---------- Ajout et édition ---------- */

function addFlow(status, barcode = '') {
  editForm({ id: uid(), type: 'unique', status, title: '', formats: ['bd'], films: [], barcode, addedAt: Date.now() });
}

// Ajout rapide après un scan : on passe directement à la recherche du film.
function quickAdd(barcode) {
  const d = { id: uid(), type: 'unique', status: 'owned', title: '', formats: [localStorage.getItem('lastFormat') || 'bd'], films: [], barcode, addedAt: Date.now(), quick: true };
  filmPicker(d);
}

async function persist(d) {
  delete d.quick;
  if (d.type === 'unique') d.title = d.films[0].title;
  d.title = d.title.trim() || d.films[0].title;
  await saveDisc(d);
  navigator.storage?.persist?.();
  sheet.close(); await reload();
  toast(d.status === 'wish' ? 'Ajouté à tes envies.' : 'Ajouté à ta collection.');
}

function field(label, input) { return h('label', { className: 'field' }, h('span', {}, label), input); }

const formatChips = (d) => h('fieldset', {}, h('legend', {}, 'Format'), Object.entries(FORMATS).map(([v, l]) =>
  h('label', { className: 'chip' }, h('input', { type: 'checkbox', checked: d.formats.includes(v), onchange: (e) => {
    d.formats = Object.keys(FORMATS).filter((k) => (k === v ? e.target.checked : d.formats.includes(k)));
  } }), l)));

function editForm(d) {
  const isNew = !discs.some((x) => x.id === d.id);
  const bind = (key, props = {}) => h('input', { ...props, value: d[key] || '', oninput: (e) => { d[key] = e.target.value; } });
  const toggle = (key, label) => h('label', { className: 'chip' }, h('input', { type: 'checkbox', checked: !!d[key], onchange: (e) => { d[key] = e.target.checked; } }), label);
  const redraw = () => { const y = sheet.scrollTop; editForm(d); sheet.scrollTop = y; };

  openSheet(
    h('h2', {}, isNew ? (d.status === 'wish' ? 'Nouvelle envie' : 'Nouveau disque') : 'Modifier'),
    h('div', { className: 'segmented' }, [['unique', 'Film unique'], ['coffret', 'Coffret']].map(([v, l]) =>
      h('button', { className: d.type === v ? 'on' : '', onclick: () => {
        if (v === 'unique' && d.films.length > 1) return toast('Retire d’abord des films du coffret.');
        d.type = v; redraw();
      } }, l))),
    d.type === 'coffret' && field('Nom du coffret', bind('title', { placeholder: 'Trilogie, intégrale…' })),
    d.films.map((f, i) => h('div', { className: 'picked' }, coverEl(f.cover, f.title),
      h('div', {}, h('strong', {}, f.title), h('small', {}, [f.year, f.director].filter(Boolean).join(' · '))),
      h('button', { 'aria-label': `Retirer ${f.title}`, onclick: () => { d.films.splice(i, 1); redraw(); } }, '×'))),
    (d.type === 'coffret' || !d.films.length) && h('button', { className: 'primary wide', onclick: () => filmPicker(d) },
      d.films.length ? 'Ajouter un autre film' : 'Chercher le film'),
    formatChips(d),
    h('details', { open: !!(d.publisher || d.zone || d.condition || d.notes || d.steelbook || d.collector || d.barcode) },
      h('summary', {}, 'Détails de l’édition'),
      h('div', {}, toggle('steelbook', 'Steelbook'), toggle('collector', 'Collector')),
      field('Éditeur', bind('publisher', { placeholder: 'Carlotta, Criterion, Potemkine…' })),
      field('Zone', bind('zone', { placeholder: 'B, 2, toutes zones…' })),
      field('État', h('select', { onchange: (e) => { d.condition = e.target.value; } },
        ['', ...CONDITIONS].map((c) => h('option', { value: c, selected: (d.condition || '') === c }, c || '—')))),
      field('Code-barres', bind('barcode', { inputMode: 'numeric' })),
      field('Bonus, remarques', h('textarea', { rows: 3, value: d.notes || '', oninput: (e) => { d.notes = e.target.value; } }))),
    h('div', { className: 'actions' }, h('button', { className: 'primary', onclick: async () => {
      if (!d.films.length) return toast('Ajoute au moins un film.');
      if (!d.formats.length) return toast('Choisis un format.');
      await persist(d);
    } }, 'Enregistrer')));
}

function filmPicker(d) {
  const results = h('div', { className: 'grid pick' });
  const input = h('input', { type: 'search', placeholder: 'Titre du film', enterKeyHint: 'search' });
  let request = 0;

  async function lookup(e) {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    const mine = ++request;
    input.blur();
    results.replaceChildren(h('p', {}, 'Recherche…'));
    try {
      const found = await tmdb.search(q);
      if (mine !== request) return;
      results.replaceChildren(...(found.length ? found.map((m) => h('button', { className: 'card', onclick: () => confirmFilm(d, m) },
        coverEl(m.posterPath && tmdb.imageUrl(m.posterPath, 'w185'), m.title), h('strong', {}, m.title), h('small', {}, m.year)))
        : [h('p', {}, 'Rien trouvé. Essaie un autre titre ou saisis-le à la main.')]));
    } catch (err) { results.replaceChildren(h('p', { className: 'error' }, err.message)); }
  }

  openSheet(
    h('h2', {}, 'Quel film ?'),
    h('form', { className: 'search', onsubmit: lookup }, input, h('button', { className: 'primary' }, 'Chercher')),
    results,
    h('div', { className: 'actions' },
      h('button', { onclick: () => manualFilm(d, input.value) }, 'Saisir à la main'),
      h('button', { onclick: () => (d.quick ? sheet.close() : editForm(d)) }, d.quick ? 'Annuler' : 'Retour')));
  input.focus();
}

// Étape de validation : on montre l'affiche trouvée, l'utilisateur confirme ou en choisit une autre.
async function confirmFilm(d, found) {
  openSheet(h('p', { className: 'empty' }, 'Un instant…'));
  let film;
  try { film = await tmdb.details(found.tmdbId); }
  catch (err) { toast(err.message); return filmPicker(d); }
  let path = film.posterPath;

  const hero = h('div', { className: 'hero' });
  const show = () => hero.replaceChildren(coverEl(path && tmdb.imageUrl(path, 'w500'), film.title));
  const others = h('div', { className: 'strip' });
  show();

  async function accept(button, status) {
    if (d.quick && !d.formats.length) return toast('Choisis un format.');
    button.disabled = true;
    const { posterPath, ...data } = film;
    try { if (path) Object.assign(data, await tmdb.prepareCover(tmdb.imageUrl(path))); }
    catch { toast('Affiche non téléchargée, film ajouté sans image.'); }
    d.films.push(data);
    if (!d.quick) return editForm(d);
    localStorage.setItem('lastFormat', d.formats.at(-1));
    if (status === 'coffret') { d.type = 'coffret'; delete d.quick; return editForm(d); }
    d.status = status;
    await persist(d);
  }
  const action = (label, status, props = {}) => h('button', { ...props, onclick: (e) => accept(e.target, status) }, label);

  openSheet(
    h('h2', {}, film.title, film.year && h('em', {}, ` ${film.year}`)),
    h('p', { className: 'meta' }, film.director),
    hero, others,
    d.quick && formatChips(d),
    h('div', { className: 'actions' },
      d.quick
        ? [action('Ajouter à ma collection', 'owned', { className: 'primary' }), action('En envie', 'wish'), action('C’est un coffret', 'coffret')]
        : action('C’est la bonne', 'owned', { className: 'primary' }),
      h('button', { onclick: async (e) => {
        e.target.disabled = true;
        try {
          const list = await tmdb.posters(film.tmdbId);
          others.replaceChildren(...list.map((p) => h('button', { onclick: () => { path = p; show(); } }, h('img', { src: tmdb.imageUrl(p, 'w154'), alt: 'Autre affiche' }))));
          if (!list.length) toast('Pas d’autre affiche.');
        } catch (err) { toast(err.message); e.target.disabled = false; }
      } }, 'Autres affiches'),
      h('button', { onclick: () => manualFilm(d, film.title, film) }, 'Ma propre photo'),
      h('button', { onclick: () => filmPicker(d) }, 'Ce n’est pas ce film')));
}

function manualFilm(d, title = '', base = {}) {
  const { posterPath, ...film } = { genres: [], ...base };
  film.title = title;
  const input = (key, props = {}) => h('input', { ...props, value: film[key] || '', oninput: (e) => { film[key] = e.target.value; } });
  const preview = h('div', { className: 'hero' });
  openSheet(
    h('h2', {}, 'Fiche à la main'),
    field('Titre', input('title')),
    field('Année', input('year', { inputMode: 'numeric', maxLength: 4 })),
    field('Réalisation', input('director')),
    field('Jaquette (photo ou image)', h('input', { type: 'file', accept: 'image/*', onchange: async (e) => {
      try {
        Object.assign(film, await tmdb.prepareCover(e.target.files[0]));
        preview.replaceChildren(h('img', { src: film.cover, alt: 'Aperçu' }));
      } catch { toast('Image illisible.'); }
    } })),
    preview,
    h('div', { className: 'actions' },
      h('button', { className: 'primary', onclick: () => {
        if (!film.title.trim()) return toast('Il faut au moins un titre.');
        d.films.push(film); editForm(d);
      } }, 'Valider'),
      h('button', { onclick: () => filmPicker(d) }, 'Retour')));
}

/* ---------- Scanner ---------- */

function scanView() {
  const video = h('video', { muted: true, playsInline: true });
  const result = h('div', { className: 'center' });
  const manual = h('input', { inputMode: 'numeric', placeholder: 'ou tape le code' });

  function handle(code) {
    code = code.replace(/\D/g, '');
    if (!code) return;
    // Un UPC-A (12 chiffres) est parfois lu comme un EAN-13 préfixé d'un zéro.
    const norm = (c) => (c || '').replace(/^0+/, '');
    const match = discs.find((d) => norm(d.barcode) === norm(code));
    const again = h('button', { onclick: () => { render(); view.querySelector('.viewfinder + p button').click(); } }, 'Scanner le suivant');
    result.replaceChildren(...[h('p', { className: 'meta' }, code), ...(match
      ? [h('p', { className: 'quote' }, match.status === 'owned' ? `Tu l’as déjà : ${match.title}` : `Dans tes envies : ${match.title}`),
        h('button', { className: 'primary', onclick: () => discSheet(match) }, 'Voir la fiche'),
        h('button', { onclick: () => quickAdd(code) }, 'Ajouter un autre exemplaire')]
      : [h('p', { className: 'quote' }, 'Nouveau code.'),
        h('button', { className: 'primary', onclick: () => quickAdd(code) }, 'Ajouter ce disque')]),
    again]);
    if (!match) quickAdd(code);
  }

  const start = h('button', { className: 'primary', onclick: async () => {
    start.disabled = true;
    try {
      const stop = await startScan(video, handle);
      if (!video.isConnected) return stop();
      stopCamera = stop;
      result.replaceChildren(h('p', { className: 'meta' }, 'Recherche du code… à plat, bien éclairé, à 15 cm environ.'));
    } catch (err) {
      start.disabled = false;
      toast(err.name === 'NotAllowedError' ? 'Accès à la caméra refusé.' : err.message);
    }
  } }, 'Ouvrir la caméra');

  const photo = h('input', { type: 'file', accept: 'image/*', capture: 'environment', onchange: async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    stopCamera?.(); stopCamera = null; start.disabled = false;
    result.replaceChildren(h('p', { className: 'meta' }, 'Lecture de la photo…'));
    const code = await scanPhoto(file).catch(() => null);
    if (code) return handle(code);
    result.replaceChildren(h('p', { className: 'meta' }, 'Aucun code lu. Reprends la photo plus près et sans reflet, ou tape les chiffres.'));
  } });

  return [h('h2', {}, 'Scanne un boîtier'),
    h('div', { className: 'viewfinder' }, video),
    h('p', { className: 'center' }, start),
    field('Ou photographie le code', photo),
    h('form', { className: 'search', onsubmit: (e) => { e.preventDefault(); stopCamera?.(); handle(manual.value); } }, manual, h('button', {}, 'Vérifier')),
    result];
}

/* ---------- Carnet (statistiques) ---------- */

function statsView() {
  const list = owned();
  const films = list.flatMap((d) => d.films);
  const tally = (values) => Object.entries(values.reduce((m, v) => (v ? { ...m, [v]: (m[v] || 0) + 1 } : m), {}));
  const top = (e) => e.sort((a, b) => b[1] - a[1]).slice(0, 6);
  const bars = (title, entries) => entries.length > 0 && h('section', {}, h('h3', {}, title),
    entries.map(([label, n]) => h('div', { className: 'bar' }, h('span', {}, label),
      h('i', { style: `width:${(n / Math.max(...entries.map((e) => e[1]))) * 100}%` }), h('b', {}, n))));
  const seen = films.filter((f) => f.seen).length;
  const rated = films.filter((f) => f.rating);
  const figure = (n, label) => h('div', {}, h('b', {}, n), h('span', {}, label));

  return [h('h2', {}, 'Le carnet'),
    h('div', { className: 'figures' },
      figure(films.length, 'films'), figure(list.length, 'boîtiers'),
      figure(list.filter((d) => d.type === 'coffret').length, 'coffrets'),
      figure(films.length ? `${Math.round((seen / films.length) * 100)} %` : '—', 'vus'),
      figure(rated.length ? (rated.reduce((s, f) => s + f.rating, 0) / rated.length).toFixed(1) : '—', 'note moyenne')),
    bars('Formats', tally(list.flatMap((d) => d.formats.map((f) => FORMATS[f])))),
    bars('Cinéastes', top(tally(films.flatMap((f) => f.director?.split(', '))))),
    bars('Décennies', tally(films.map((f) => f.year && `${String(f.year).slice(0, 3)}0`)).sort()),
    bars('Genres', top(tally(films.flatMap((f) => f.genres || []))))].filter(Boolean);
}

/* ---------- Réglages et sauvegarde ---------- */

async function exportData() {
  const file = new File([JSON.stringify({ app: 'filmovie', version: 1, discs })], `filmovie-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }); }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = h('a', { href: URL.createObjectURL(file), download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

// Un fichier importé n'est pas fiable : on ne garde que les fiches bien formées.
function isDisc(d) {
  const img = (c) => !c || (typeof c === 'string' && c.startsWith('data:image/'));
  return d && typeof d.id === 'string' && typeof d.title === 'string'
    && ['unique', 'coffret'].includes(d.type) && ['owned', 'wish'].includes(d.status)
    && Array.isArray(d.formats) && d.formats.length > 0 && d.formats.every((f) => Object.hasOwn(FORMATS, f))
    && Array.isArray(d.films) && d.films.every((f) => f && typeof f.title === 'string' && img(f.cover))
    && img(d.cover);
}

async function importData(file) {
  try {
    const data = JSON.parse(await file.text());
    const valid = data.discs.filter(isDisc);
    await saveMany(valid);
    sheet.close(); await reload();
    toast(`${valid.length} disque(s) restauré(s).`);
  } catch { toast('Ce fichier n’est pas une sauvegarde Filmovie.'); }
}

document.getElementById('btn-settings').onclick = () => {
  const key = h('input', { type: 'password', value: tmdb.getKey(), autocomplete: 'off', placeholder: 'Clé API ou jeton' });
  openSheet(
    h('h2', {}, 'Réglages'),
    field('Clé TMDB (pour les affiches)', key),
    h('p', { className: 'meta' }, 'Gratuite : crée un compte sur ',
      h('a', { href: 'https://www.themoviedb.org/settings/api', target: '_blank', rel: 'noopener' }, 'themoviedb.org'),
      ', puis copie la clé API. Elle reste sur cet appareil.'),
    h('div', { className: 'actions' }, h('button', { className: 'primary', onclick: () => { tmdb.setKey(key.value); sheet.close(); toast('Clé enregistrée.'); } }, 'Enregistrer')),
    h('h3', {}, 'Sauvegarde'),
    h('p', { className: 'meta' }, 'Ta collection vit uniquement sur cet appareil. Exporte-la de temps en temps.'),
    h('div', { className: 'actions' }, h('button', { onclick: exportData }, 'Exporter')),
    field('Restaurer un fichier', h('input', { type: 'file', accept: '.json,application/json', onchange: (e) => importData(e.target.files[0]) })),
    h('p', { className: 'meta credit' }, 'This product uses the TMDB API but is not endorsed or certified by TMDB.'));
};

document.getElementById('btn-add').onclick = () => addFlow(tab === 'wish' ? 'wish' : 'owned');
document.querySelectorAll('nav [data-tab]').forEach((b) => { b.onclick = () => { tab = b.dataset.tab; render(); window.scrollTo(0, 0); }; });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
reload().catch(() => toast('Impossible d’ouvrir la base locale (navigation privée ?).'));
