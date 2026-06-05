# StreamVault

A full-featured streaming site. Search via TMDB, play via Stremio addons (embedded in the page) with automatic fallback to VidSrc embeds.

## How it works

```
User clicks title
  │
  ├─ Backend: TMDB ID → IMDB ID
  ├─ Backend: queries each Stremio addon → /stream/movie/tt1234567.json
  │
  └─ Frontend picks first playable source:
       ┌─ Direct HTTP URL (mp4/m3u8)  → proxied through backend → <video> + HLS.js
       ├─ Magnet/torrent               → backend WebTorrent → streamed as HTTP → <video>
       └─ VidSrc (always available)    → iframe embed (auto-fallback)
```

Streams are shown in a **Sources panel** — click any green-dot source to switch. If a stream fails, "Try next →" moves to the next one automatically.

## Project layout

```
streamvault/
├── frontend/    React + Vite  →  GitHub Pages
│   └── src/
│       ├── App.jsx                     Nav, home rows, search overlay
│       ├── utils/api.js                TMDB + backend calls + resolveStreamUrl()
│       ├── hooks/usePlayer.js          Source list management + VidSrc fallbacks
│       ├── hooks/useAddons.js          localStorage addon list
│       ├── components/
│       │   ├── VideoPlayer.jsx         HLS.js + native <video> player
│       │   ├── SourceSelector.jsx      Clickable source list (the main UX)
│       │   ├── EpisodePanel.jsx        TV season/episode browser
│       │   └── AddonsManager.jsx       Add/remove/toggle addons modal
│       └── pages/PlayerPage.jsx        Full-screen player layout
│
└── backend/     Node.js + Express  →  Railway / Render
    └── src/index.js
        ├── GET  /api/imdb                  TMDB ID → IMDB ID
        ├── GET  /api/addon/validate        Verify addon manifest
        ├── POST /api/streams               Query all addons, return streams
        ├── GET  /api/torrent/stream        WebTorrent → HTTP range stream
        ├── GET  /api/torrent/info          List files in a torrent
        └── GET  /api/proxy                 Proxy HTTP streams (CORS fix)
```

---

## Deploy

### 1. Backend → Railway (free)

1. [railway.app](https://railway.app) → New Project → Deploy from GitHub
2. Set **Root Directory** to `backend`
3. Add env var: `TMDB_KEY=your_key` (optional — has default)
4. Copy the public URL (e.g. `https://streamvault-prod.up.railway.app`)

**Alternative: Render**
New Web Service → Root: `backend` → Start: `node src/index.js` → Free tier

### 2. Frontend → GitHub Pages

**Set GitHub Secrets** (repo → Settings → Secrets → Actions):

| Secret | Value |
|---|---|
| `VITE_BACKEND_URL` | Your Railway/Render URL, no trailing slash |
| `VITE_TMDB_KEY` | TMDB API key (optional) |

**Enable Pages**: Settings → Pages → Source: **GitHub Actions**

Push to `main` → auto-deploys via `.github/workflows/deploy.yml`.

---

## Local dev

```bash
# Terminal 1
cd backend
cp .env.example .env     # set PORT=3001
npm install
npm run dev

# Terminal 2
cd frontend
echo "VITE_BACKEND_URL=http://localhost:3001" > .env.local
npm install
npm run dev
```

---

## Adding Stremio addons

Click **Addons** in nav → paste manifest URL:

| Addon | URL | Streams |
|---|---|---|
| Torrentio (free) | `https://torrentio.strem.fun/manifest.json` | Magnets → WebTorrent |
| Torrentio + Real-Debrid | `https://torrentio.strem.fun/realdebrid=KEY/manifest.json` | Direct HTTPS ✓ |
| Torrentio + TorBox | `https://torrentio.strem.fun/torbox=KEY/manifest.json` | Direct HTTPS ✓ |
| Torrentio + AllDebrid | `https://torrentio.strem.fun/alldebrid=KEY/manifest.json` | Direct HTTPS ✓ |

More at [stremio-addons.net](https://stremio-addons.net)

> **Note on free addons:** Torrentio without debrid returns magnet links. These go through the backend's WebTorrent engine — they work but are slower (need to connect to peers and download metadata first, ~10-30s). With a debrid key the addon returns a direct HTTPS URL that starts instantly.

---

## Stack

- **Frontend:** React 18, Vite, CSS Modules, HLS.js
- **Backend:** Node.js, Express, WebTorrent, node-fetch
- **Deploy:** GitHub Pages + Railway/Render
