// Set VITE_BACKEND_URL in your .env.local or GitHub secrets
export const BACKEND = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';

const TMDB_KEY = import.meta.env.VITE_TMDB_KEY || '4ef0d1c84e3b4cde5e17c4b7d99fc3bc';
const TMDB = 'https://api.themoviedb.org/3';

export const IMG   = (p) => p ? `https://image.tmdb.org/t/p/w300${p}` : null;
export const IMG_W500 = (p) => p ? `https://image.tmdb.org/t/p/w500${p}` : null;
export const BACKDROP = (p) => p ? `https://image.tmdb.org/t/p/w1280${p}` : null;

// ── TMDB ──────────────────────────────────────────────────────────────────────
async function tmdb(path, params = {}) {
  const q = new URLSearchParams({ api_key: TMDB_KEY, language: 'en-US', ...params });
  const r = await fetch(`${TMDB}${path}?${q}`);
  return r.json();
}

export const tmdbSearch   = (q, type='multi') => tmdb(`/search/${type}`, { query: q }).then(d => d.results || []);
export const tmdbTrending = (type='all', win='week') => tmdb(`/trending/${type}/${win}`).then(d => d.results || []);
export const tmdbList     = (path) => tmdb(path).then(d => d.results || []);
export const tmdbDetails  = (id, type) => tmdb(`/${type === 'tv' ? 'tv' : 'movie'}/${id}`);
export const tmdbSeason   = (id, s) => tmdb(`/tv/${id}/season/${s}`);

// ── Backend ───────────────────────────────────────────────────────────────────
export async function getImdbId(tmdbId, type) {
  const r = await fetch(`${BACKEND}/api/imdb?tmdb_id=${tmdbId}&type=${type}`);
  const d = await r.json();
  if (!d.imdb_id) throw new Error(d.error || 'No IMDB ID found');
  return d.imdb_id;
}

export async function validateAddon(url) {
  const r = await fetch(`${BACKEND}/api/addon/validate?url=${encodeURIComponent(url)}`);
  return r.json();
}

export async function fetchStreams({ addons, imdbId, type, season, episode }) {
  const r = await fetch(`${BACKEND}/api/streams`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      addons,
      imdb_id: imdbId,
      type: type === 'tv' ? 'series' : 'movie',
      season,
      episode,
    }),
  });
  return r.json();
}

// Build a streamable URL for a given stream object
// Returns { url, type: 'hls'|'mp4'|'torrent'|'iframe' }
export function resolveStreamUrl(stream) {
  if (stream._playable && stream.url) {
    const u = stream.url;
    if (u.includes('.m3u8')) return { url: `${BACKEND}/api/proxy?url=${encodeURIComponent(u)}`, type: 'hls' };
    if (u.includes('.mp4'))  return { url: `${BACKEND}/api/proxy?url=${encodeURIComponent(u)}`, type: 'mp4' };
    // Generic direct URL - proxy it
    return { url: `${BACKEND}/api/proxy?url=${encodeURIComponent(u)}`, type: 'mp4' };
  }
  if (stream._isMagnet && stream._magnetUri) {
    const streamUrl = `${BACKEND}/api/torrent/stream?magnet=${encodeURIComponent(stream._magnetUri)}`;
    return { url: streamUrl, type: 'torrent' };
  }
  return null;
}
