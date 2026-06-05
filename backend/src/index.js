require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fetch = require('node-fetch');
const WebTorrent = require('webtorrent');
const rangeParser = require('range-parser');
const http = require('http');
const https = require('https');

const app = express();
const PORT = process.env.PORT || 3001;
const TMDB_KEY = process.env.TMDB_KEY || '4ef0d1c84e3b4cde5e17c4b7d99fc3bc';

app.use(cors({
  origin: '*',
  exposedHeaders: ['Content-Range', 'Accept-Ranges', 'Content-Length', 'Content-Type']
}));
app.use(express.json());

// ── WebTorrent client (singleton) ─────────────────────────────────────────────
const client = new WebTorrent();
const torrentCache = new Map(); // magnetUri → torrent

function getTorrent(magnetOrHash) {
  return new Promise((resolve, reject) => {
    // Already loaded
    if (torrentCache.has(magnetOrHash)) {
      const t = torrentCache.get(magnetOrHash);
      if (t.ready) return resolve(t);
      t.on('ready', () => resolve(t));
      t.on('error', reject);
      return;
    }

    // Limit concurrent torrents
    if (client.torrents.length >= 5) {
      const oldest = client.torrents[0];
      torrentCache.delete(oldest.magnetURI);
      client.remove(oldest.infoHash);
    }

    const t = client.add(magnetOrHash, { path: '/tmp/streamvault' });
    torrentCache.set(magnetOrHash, t);

    const timeout = setTimeout(() => {
      reject(new Error('Torrent metadata timeout (30s)'));
    }, 30000);

    t.on('ready', () => {
      clearTimeout(timeout);
      resolve(t);
    });
    t.on('error', (e) => {
      clearTimeout(timeout);
      torrentCache.delete(magnetOrHash);
      reject(e);
    });
  });
}

// Pick the best video file from a torrent
function pickVideoFile(torrent) {
  const VIDEO_EXTS = /\.(mp4|mkv|avi|mov|wmv|flv|webm|m4v|ts|mpeg|mpg)$/i;
  const videos = torrent.files.filter(f => VIDEO_EXTS.test(f.name));
  if (!videos.length) throw new Error('No video files in torrent');
  // Pick largest
  return videos.sort((a, b) => b.length - a.length)[0];
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function fetchJson(url, opts = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(url, { ...opts, signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
    return await res.json();
  } catch (e) {
    clearTimeout(timer);
    throw e;
  }
}

function normalizeAddonUrl(url) {
  return url.replace(/\/manifest\.json$/, '').replace(/\/$/, '');
}

function isPlayableUrl(url) {
  if (!url) return false;
  if (url.startsWith('magnet:') || url.endsWith('.torrent')) return false;
  return url.startsWith('http://') || url.startsWith('https://');
}

function isMagnet(url) {
  return typeof url === 'string' && url.startsWith('magnet:');
}

function mimeForFile(filename) {
  if (/\.mp4$/i.test(filename)) return 'video/mp4';
  if (/\.webm$/i.test(filename)) return 'video/webm';
  if (/\.mkv$/i.test(filename)) return 'video/x-matroska';
  if (/\.ts$/i.test(filename)) return 'video/mp2t';
  return 'video/mp4';
}

// ── Health ────────────────────────────────────────────────────────────────────
app.get('/health', (req, res) => res.json({ ok: true, torrents: client.torrents.length }));

// ── TMDB: get IMDB ID ─────────────────────────────────────────────────────────
app.get('/api/imdb', async (req, res) => {
  const { tmdb_id, type } = req.query;
  if (!tmdb_id || !type) return res.status(400).json({ error: 'tmdb_id and type required' });
  try {
    const ep = type === 'tv' ? 'tv' : 'movie';
    const data = await fetchJson(
      `https://api.themoviedb.org/3/${ep}/${tmdb_id}/external_ids?api_key=${TMDB_KEY}`
    );
    if (!data.imdb_id) return res.status(404).json({ error: 'No IMDB ID' });
    res.json({ imdb_id: data.imdb_id });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── Addon: validate manifest ──────────────────────────────────────────────────
app.get('/api/addon/validate', async (req, res) => {
  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'url required' });
  try {
    const base = normalizeAddonUrl(url);
    const manifest = await fetchJson(`${base}/manifest.json`);
    const supportsStreams = (manifest.resources || []).some(r =>
      r === 'stream' || r?.name === 'stream'
    );
    res.json({
      valid: true,
      name: manifest.name,
      version: manifest.version,
      description: manifest.description,
      types: manifest.types || [],
      supportsStreams,
      _base: base,
    });
  } catch (e) {
    res.status(400).json({ valid: false, error: e.message });
  }
});

// ── Streams: query addons ─────────────────────────────────────────────────────
app.post('/api/streams', async (req, res) => {
  const { addons, imdb_id, type, season, episode } = req.body;
  if (!imdb_id || !type || !addons?.length)
    return res.status(400).json({ error: 'addons, imdb_id, type required' });

  let videoId = imdb_id;
  if (type === 'series' && season && episode) videoId = `${imdb_id}:${season}:${episode}`;

  const results = await Promise.allSettled(
    addons.map(async (addon) => {
      const base = normalizeAddonUrl(addon.url);
      const url = `${base}/stream/${type}/${encodeURIComponent(videoId)}.json`;
      const data = await fetchJson(url);
      return (data.streams || []).map(s => ({
        ...s,
        _addon: addon.name || base,
        _playable: isPlayableUrl(s.url),
        _isMagnet: isMagnet(s.url) || (!!s.infoHash),
        _magnetUri: isMagnet(s.url) ? s.url : s.infoHash ? `magnet:?xt=urn:btih:${s.infoHash}${s.sources ? '&' + s.sources.map(t => `tr=${encodeURIComponent(t)}`).join('&') : ''}` : null,
      }));
    })
  );

  const allStreams = [];
  const errors = [];
  results.forEach(r => {
    if (r.status === 'fulfilled') allStreams.push(...r.value);
    else errors.push(r.reason?.message || 'Unknown error');
  });

  // Sort: direct HTTP first, then magnets
  allStreams.sort((a, b) => {
    if (a._playable && !b._playable) return -1;
    if (!a._playable && b._playable) return 1;
    return 0;
  });

  res.json({ streams: allStreams, errors, videoId });
});

// ── Torrent stream endpoint ───────────────────────────────────────────────────
// GET /api/torrent/stream?magnet=<uri>&fileIndex=0
// Streams the video file from the torrent with range support
app.get('/api/torrent/stream', async (req, res) => {
  const { magnet, fileIndex } = req.query;
  if (!magnet) return res.status(400).json({ error: 'magnet required' });

  try {
    const torrent = await getTorrent(decodeURIComponent(magnet));
    const VIDEO_EXTS = /\.(mp4|mkv|avi|mov|wmv|flv|webm|m4v|ts|mpeg|mpg)$/i;
    const videos = torrent.files
      .map((f, i) => ({ f, i }))
      .filter(({ f }) => VIDEO_EXTS.test(f.name))
      .sort((a, b) => b.f.length - a.f.length);

    if (!videos.length) return res.status(404).json({ error: 'No video file in torrent' });

    const idx = fileIndex !== undefined ? parseInt(fileIndex) : videos[0].i;
    const file = torrent.files[idx] || videos[0].f;

    const fileLen = file.length;
    const mime = mimeForFile(file.name);
    const rangeHeader = req.headers.range;

    if (!rangeHeader) {
      res.writeHead(200, {
        'Content-Type': mime,
        'Content-Length': fileLen,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-cache',
      });
      file.createReadStream().pipe(res);
      return;
    }

    const ranges = rangeParser(fileLen, rangeHeader);
    if (ranges === -1 || ranges === -2 || !ranges.length) {
      return res.status(416).end();
    }

    const { start, end } = ranges[0];
    const chunkSize = end - start + 1;

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileLen}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': mime,
      'Cache-Control': 'no-cache',
    });

    file.createReadStream({ start, end }).pipe(res);

  } catch (e) {
    console.error('Torrent stream error:', e.message);
    if (!res.headersSent) res.status(500).json({ error: e.message });
  }
});

// GET /api/torrent/info?magnet=<uri>
// Returns file list from a torrent (wait for metadata)
app.get('/api/torrent/info', async (req, res) => {
  const { magnet } = req.query;
  if (!magnet) return res.status(400).json({ error: 'magnet required' });

  try {
    const torrent = await getTorrent(decodeURIComponent(magnet));
    const VIDEO_EXTS = /\.(mp4|mkv|avi|mov|wmv|flv|webm|m4v|ts|mpeg|mpg)$/i;
    const files = torrent.files.map((f, i) => ({
      index: i,
      name: f.name,
      length: f.length,
      isVideo: VIDEO_EXTS.test(f.name),
    }));
    res.json({ name: torrent.name, files, infoHash: torrent.infoHash });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ── HTTP stream proxy ─────────────────────────────────────────────────────────
// GET /api/proxy?url=<encoded-url>
// Proxies a direct HTTP(S) stream with range support and CORS headers
// (handles streams that have CORS restrictions or wrong headers)
app.get('/api/proxy', (req, res) => {
  const { url } = req.query;
  if (!url) return res.status(400).json({ error: 'url required' });

  let targetUrl;
  try {
    targetUrl = new URL(decodeURIComponent(url));
  } catch {
    return res.status(400).json({ error: 'Invalid URL' });
  }

  const lib = targetUrl.protocol === 'https:' ? https : http;
  const options = {
    hostname: targetUrl.hostname,
    port: targetUrl.port || (targetUrl.protocol === 'https:' ? 443 : 80),
    path: targetUrl.pathname + targetUrl.search,
    method: req.method,
    headers: {
      ...req.headers,
      host: targetUrl.hostname,
    },
  };
  delete options.headers['origin'];

  const proxyReq = lib.request(options, (proxyRes) => {
    const headers = { ...proxyRes.headers };
    headers['access-control-allow-origin'] = '*';
    headers['access-control-expose-headers'] = 'Content-Range, Accept-Ranges, Content-Length';
    res.writeHead(proxyRes.statusCode, headers);
    proxyRes.pipe(res);
  });

  proxyReq.on('error', (e) => {
    if (!res.headersSent) res.status(502).json({ error: e.message });
  });

  req.pipe(proxyReq);
});

// ── Start ─────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`StreamVault backend on :${PORT}`);
});

process.on('SIGTERM', () => {
  client.destroy(() => process.exit(0));
});
