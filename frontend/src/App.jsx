import React, { useState, useCallback, useEffect, useRef } from 'react';
import './index.css';
import s from './App.module.css';
import { tmdbSearch, tmdbTrending, tmdbList, IMG } from './utils/api';
import { useAddons } from './hooks/useAddons';
import { usePlayer } from './hooks/usePlayer';
import PlayerPage      from './pages/PlayerPage';
import AddonsManager   from './components/AddonsManager';

// ── Card ─────────────────────────────────────────────────────────────────────
function Card({ item, mediaType, onClick }) {
  const type  = mediaType || item.media_type || 'movie';
  const title = item.title || item.name || '';
  const year  = (item.release_date || item.first_air_date || '').substring(0,4);
  const poster = IMG(item.poster_path);
  return (
    <div className={s.card} onClick={() => onClick(item, type)}>
      <div className={s.cardImg}>
        {poster
          ? <img src={poster} alt={title} loading="lazy" />
          : <div className={s.cardFallback}>{title.substring(0,2).toUpperCase()}</div>}
        <div className={s.cardHover}><div className={s.playCircle}>▶</div></div>
        {type === 'tv' && <span className={s.badge}>TV</span>}
      </div>
      <div className={s.cardTitle}>{title}</div>
      {year && <div className={s.cardYear}>{year}</div>}
    </div>
  );
}

// ── Row ───────────────────────────────────────────────────────────────────────
function Row({ title, items, loading, onCard, mediaType }) {
  return (
    <section className={s.row}>
      <h2 className={s.rowTitle}>{title}</h2>
      <div className={s.rowScroll}>
        {loading
          ? Array.from({length:10}).map((_,i) => <div key={i} className={`${s.card} ${s.cardSkel}`}><div className={s.cardImg}/></div>)
          : items.map((item,i) => <Card key={item.id||i} item={item} mediaType={mediaType||item.media_type} onClick={onCard}/>)}
      </div>
    </section>
  );
}

// ── Search overlay ─────────────────────────────────────────────────────────
function Search({ onClose, onCard }) {
  const [q,    setQ]   = useState('');
  const [res,  setRes] = useState([]);
  const [busy, setBusy]= useState(false);
  const [tab,  setTab] = useState('multi');
  const timer = useRef(null);
  const inp   = useRef(null);

  useEffect(() => { inp.current?.focus(); }, []);
  useEffect(() => {
    const fn = e => { if (e.key==='Escape') onClose(); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [onClose]);

  function doSearch(query, t) {
    clearTimeout(timer.current);
    if (!query.trim()) { setRes([]); return; }
    setBusy(true);
    timer.current = setTimeout(async () => {
      try { setRes(await tmdbSearch(query, t)); }
      finally { setBusy(false); }
    }, 300);
  }

  return (
    <div className={s.searchBg} onClick={e => e.target===e.currentTarget && onClose()}>
      <div className={s.searchBox}>
        <div className={s.searchRow}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input ref={inp} className={s.searchIn} type="text" value={q}
            placeholder="Search movies and shows…"
            onChange={e => { setQ(e.target.value); doSearch(e.target.value, tab); }} />
          <button className={s.closeX} onClick={onClose}>✕</button>
        </div>
        <div className={s.stabs}>
          {['multi','movie','tv'].map(t => (
            <button key={t} className={`${s.stab} ${tab===t?s.stabOn:''}`}
              onClick={() => { setTab(t); doSearch(q, t); }}>
              {t==='multi'?'All':t==='movie'?'Movies':'TV Shows'}
            </button>
          ))}
        </div>
        {busy ? (
          <div className={s.sbLoading}><span/><span/><span/></div>
        ) : !res.length && q ? (
          <p className={s.sbEmpty}>No results for "{q}"</p>
        ) : (
          <div className={s.sgrid}>
            {res.filter(i => i.media_type !== 'person' || tab !== 'multi').map((item,i) => (
              <Card key={item.id||i} item={item} mediaType={item.media_type||tab}
                onClick={(item,type) => { onCard(item,type); onClose(); }} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── App ───────────────────────────────────────────────────────────────────────
export default function App() {
  const [section,      setSection]      = useState('home');
  const [searchOpen,   setSearchOpen]   = useState(false);
  const [addonsOpen,   setAddonsOpen]   = useState(false);
  const [rows,         setRows]         = useState({});
  const [rowLoading,   setRowLoading]   = useState({});

  const { addons, enabledAddons, loading: addonL, error: addonErr, addAddon, removeAddon, toggleAddon } = useAddons();
  const player = usePlayer();

  async function loadRow(key, fn) {
    if (rows[key]) return;
    setRowLoading(p => ({...p, [key]: true}));
    try { setRows(p => ({...p, [key]: null})); const d = await fn(); setRows(p => ({...p, [key]: d})); }
    catch {}
    finally { setRowLoading(p => ({...p, [key]: false})); }
  }

  useEffect(() => {
    loadRow('trending',   () => tmdbTrending('all','week'));
    loadRow('popMovies',  () => tmdbList('/movie/popular'));
    loadRow('popShows',   () => tmdbList('/tv/popular'));
  }, []);

  useEffect(() => {
    if (section === 'movies') {
      loadRow('nowPlaying', () => tmdbList('/movie/now_playing'));
      loadRow('topMovies',  () => tmdbList('/movie/top_rated'));
    }
    if (section === 'shows') {
      loadRow('onAir',    () => tmdbList('/tv/on_the_air'));
      loadRow('topShows', () => tmdbList('/tv/top_rated'));
    }
  }, [section]);

  const onCard = useCallback((item, type) => {
    player.open(item, type, enabledAddons);
  }, [player, enabledAddons]);

  const activeAddons = addons.filter(a => a.enabled && a.supportsStreams).length;

  return (
    <>
      {/* ── Nav ── */}
      <nav className={s.nav}>
        <button className={s.logo} onClick={() => setSection('home')}>STREAM<span>VAULT</span></button>
        <div className={s.navLinks}>
          {['home','movies','shows'].map(sec => (
            <button key={sec} className={`${s.navBtn} ${section===sec?s.navBtnOn:''}`} onClick={() => setSection(sec)}>
              {sec==='home'?'Home':sec==='movies'?'Movies':'TV Shows'}
            </button>
          ))}
        </div>
        <div className={s.navRight}>
          <button className={`${s.addonsBtn} ${activeAddons>0?s.addonsBtnOn:''}`} onClick={() => setAddonsOpen(true)}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
              <polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>
            </svg>
            Addons
            {activeAddons > 0 && <span className={s.addonPip}>{activeAddons}</span>}
          </button>
          <button className={s.searchBtn} onClick={() => setSearchOpen(true)} aria-label="Search">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          </button>
        </div>
      </nav>

      {/* ── Content ── */}
      <main className={s.main}>
        {section === 'home' && <>
          <div className={s.hero}>
            <p className={s.heroEye}>Your personal cinema</p>
            <h1 className={s.heroH}>WATCH<br/><span>ANYTHING</span></h1>
            <p className={s.heroSub}>Search millions of titles. Stream via Stremio addons or VidSrc — all in-browser.</p>
            <div className={s.heroBtns}>
              <button className={s.btnPrimary} onClick={() => setSearchOpen(true)}>Search Now</button>
              <button className={s.btnGhost}   onClick={() => setAddonsOpen(true)}>Add Addon</button>
            </div>
          </div>
          <Row title="TRENDING"       items={rows.trending  ||[]} loading={rowLoading.trending}  onCard={onCard} />
          <Row title="POPULAR MOVIES" items={rows.popMovies ||[]} loading={rowLoading.popMovies} onCard={onCard} mediaType="movie" />
          <Row title="POPULAR SHOWS"  items={rows.popShows  ||[]} loading={rowLoading.popShows}  onCard={onCard} mediaType="tv" />
        </>}

        {section === 'movies' && <>
          <div className={s.sectionTop}><h1 className={s.sectionH}>MOVIES</h1></div>
          <Row title="NOW PLAYING" items={rows.nowPlaying||[]} loading={rowLoading.nowPlaying} onCard={onCard} mediaType="movie" />
          <Row title="TOP RATED"   items={rows.topMovies ||[]} loading={rowLoading.topMovies}  onCard={onCard} mediaType="movie" />
          <Row title="POPULAR"     items={rows.popMovies ||[]} loading={rowLoading.popMovies}  onCard={onCard} mediaType="movie" />
        </>}

        {section === 'shows' && <>
          <div className={s.sectionTop}><h1 className={s.sectionH}>TV SHOWS</h1></div>
          <Row title="ON THE AIR" items={rows.onAir   ||[]} loading={rowLoading.onAir}    onCard={onCard} mediaType="tv" />
          <Row title="TOP RATED"  items={rows.topShows||[]} loading={rowLoading.topShows} onCard={onCard} mediaType="tv" />
          <Row title="POPULAR"    items={rows.popShows||[]} loading={rowLoading.popShows} onCard={onCard} mediaType="tv" />
        </>}

        <footer className={s.footer}>
          <span>StreamVault</span>
          <span>TMDB · VidSrc · Stremio Protocol</span>
        </footer>
      </main>

      {/* ── Overlays ── */}
      {searchOpen  && <Search onClose={() => setSearchOpen(false)} onCard={onCard} />}
      {addonsOpen  && <AddonsManager addons={addons} onAdd={addAddon} onRemove={removeAddon} onToggle={toggleAddon} loading={addonL} error={addonErr} onClose={() => setAddonsOpen(false)} />}
      {player.isOpen && <PlayerPage playerState={player} enabledAddons={enabledAddons} onClose={player.close} />}
    </>
  );
}
