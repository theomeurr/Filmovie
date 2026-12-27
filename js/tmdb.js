// Recherche de films et d'affiches sur TMDB (clé personnelle, gardée sur l'appareil).
const API = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p/';

export const getKey = () => localStorage.getItem('tmdbKey') || '';
export const setKey = (k) => localStorage.setItem('tmdbKey', k.trim());
export const imageUrl = (path, size = 'w342') => IMG + size + path;

async function get(path, params = {}) {
  const key = getKey();
  if (!key) throw new Error('Ajoute ta clé TMDB dans les réglages (⚙).');
  const url = new URL(API + path);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const headers = {};
  // Jeton v4 (long, commence par "ey") ou clé v3.
  if (key.startsWith('ey')) headers.Authorization = `Bearer ${key}`;
  else url.searchParams.set('api_key', key);
  let res;
  try { res = await fetch(url, { headers }); }
  catch { throw new Error('Pas de connexion à TMDB.'); }
  if (res.status === 401) throw new Error('Clé TMDB refusée. Vérifie-la dans les réglages.');
  if (!res.ok) throw new Error(`TMDB a répondu ${res.status}.`);
  return res.json();
}

export async function search(query) {
  const data = await get('/search/movie', { query, language: 'fr-FR' });
  return data.results.slice(0, 12).map((m) => ({
    tmdbId: m.id, title: m.title, year: (m.release_date || '').slice(0, 4), posterPath: m.poster_path,
  }));
}

export async function details(tmdbId) {
  const m = await get(`/movie/${tmdbId}`, { language: 'fr-FR', append_to_response: 'credits' });
  return {
    tmdbId, title: m.title, originalTitle: m.original_title,
    year: (m.release_date || '').slice(0, 4), runtime: m.runtime || null,
    genres: (m.genres || []).map((g) => g.name),
    director: (m.credits?.crew || []).filter((c) => c.job === 'Director').map((c) => c.name).join(', '),
    posterPath: m.poster_path,
  };
}

export async function posters(tmdbId) {
  const data = await get(`/movie/${tmdbId}/images`, { include_image_language: 'fr,en,null' });
  return data.posters.slice(0, 18).map((p) => p.file_path);
}

// Réduit une image (URL ou fichier) en data URL JPEG et en tire la couleur de la tranche.
export async function prepareCover(source) {
  const blob = source instanceof Blob ? source : await (await fetch(source)).blob();
  const bmp = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = Math.min(342, bmp.width);
  canvas.height = Math.round(bmp.height * (canvas.width / bmp.width));
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return { cover: canvas.toDataURL('image/jpeg', 0.82), color: dominant(canvas) };
}

function dominant(source) {
  const c = document.createElement('canvas');
  c.width = c.height = 16;
  const ctx = c.getContext('2d');
  ctx.drawImage(source, 0, 0, 16, 16);
  const px = ctx.getImageData(0, 0, 16, 16).data;
  let r = 0, g = 0, b = 0, total = 0;
  for (let i = 0; i < px.length; i += 4) {
    const w = Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]) + 8;
    r += px[i] * w; g += px[i + 1] * w; b += px[i + 2] * w; total += w;
  }
  // Assombrie pour que le titre ivoire reste lisible.
  const f = Math.min(1, 95 / Math.max(r / total, g / total, b / total, 1));
  return '#' + [r, g, b].map((v) => Math.round((v / total) * f).toString(16).padStart(2, '0')).join('');
}
