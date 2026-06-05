import React, { useEffect, useState, useCallback } from 'react';
import VideoPlayer from '../components/VideoPlayer';
import SourceSelector from '../components/SourceSelector';
import EpisodePanel from '../components/EpisodePanel';
import { tmdbDetails } from '../utils/api';
import s from './PlayerPage.module.css';

export default function PlayerPage({ playerState, enabledAddons, onClose }) {
  const {
    item, imdbId, sources, sourceIdx, activeSource,
    loading, loadingMsg, error,
    season, episode, mediaType,
    selectSource, nextSource, changeEpisode,
  } = playerState;

  const [details, setDetails]   = useState(null);
  const [sideTab, setSideTab]   = useState('sources');

  useEffect(() => {
    if (!item) return;
    tmdbDetails(item.id, mediaType).then(setDetails).catch(() => {});
  }, [item?.id, mediaType]);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  useEffect(() => {
    const fn = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [onClose]);

  const handleEpSelect = useCallback((s, e) => {
    changeEpisode(s, e, enabledAddons);
  }, [changeEpisode, enabledAddons]);

  if (!item) return null;
  const isTV   = mediaType === 'tv';
  const title  = item.title || item.name || '';
  const year   = (item.release_date || item.first_air_date || '').substring(0, 4);
  const rating = item.vote_average ? item.vote_average.toFixed(1) : null;
  const addonStreamCount = sources.filter(s => !s._isVidsrc && s._canPlay).length;

  return (
    <div className={s.overlay}>
      {/* ── Header ── */}
      <div className={s.header}>
        <button className={s.back} onClick={onClose}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polyline points="15 18 9 12 15 6"/>
          </svg>
        </button>
        <div className={s.titleWrap}>
          <h1 className={s.title}>{title}</h1>
          <div className={s.meta}>
            {year   && <span>{year}</span>}
            {rating && <span>★ {rating}</span>}
            {imdbId && <span className={s.imdb}>{imdbId}</span>}
            {isTV && season && episode && (
              <span className={s.epTag}>S{String(season).padStart(2,'0')} E{String(episode).padStart(2,'0')}</span>
            )}
            {loading && loadingMsg && (
              <span className={s.loadLabel}>{loadingMsg}</span>
            )}
          </div>
        </div>
        <div className={s.headerRight}>
          {addonStreamCount > 0 && (
            <div className={s.streamBadge}>
              <div className={s.streamBadgeDot} />
              {addonStreamCount} live stream{addonStreamCount > 1 ? 's' : ''}
            </div>
          )}
        </div>
      </div>

      {/* ── Body ── */}
      <div className={s.body}>
        {/* Video column */}
        <div className={s.videoCol}>
          <div className={s.videoWrap}>
            {/* Native player OR VidSrc iframe */}
            {activeSource?._isVidsrc ? (
              <div className={s.iframeWrap}>
                <iframe
                  key={activeSource._vidsrcUrl}
                  src={activeSource._vidsrcUrl}
                  className={s.iframe}
                  allowFullScreen
                  allow="autoplay; fullscreen; picture-in-picture"
                  referrerPolicy="origin"
                />
              </div>
            ) : activeSource?._resolved ? (
              <VideoPlayer
                key={activeSource._resolved.url}
                source={activeSource}
                onFailed={nextSource}
              />
            ) : (
              /* Loading/no source placeholder */
              <div className={s.placeholder}>
                {loading ? (
                  <>
                    <div className={s.bigSpinner} />
                    <p>{loadingMsg || 'Loading…'}</p>
                  </>
                ) : error ? (
                  <>
                    <div className={s.errIcon}>!</div>
                    <p>{error}</p>
                    <p className={s.errSub}>VidSrc sources available below ↓</p>
                  </>
                ) : (
                  <p>Select a source →</p>
                )}
              </div>
            )}
          </div>

          {/* Active source bar */}
          {activeSource && (
            <div className={s.nowPlaying}>
              <div className={s.npLeft}>
                {activeSource._isVidsrc ? (
                  <span className={s.npTag} style={{background:'rgba(139,92,246,.2)',color:'#a78bfa'}}>EMBED</span>
                ) : activeSource._resolved?.type === 'torrent' ? (
                  <span className={s.npTag} style={{background:'rgba(251,191,36,.15)',color:'#fbbf24'}}>TORRENT</span>
                ) : activeSource._resolved?.type === 'hls' ? (
                  <span className={s.npTag} style={{background:'rgba(74,222,128,.1)',color:'#4ade80'}}>HLS</span>
                ) : (
                  <span className={s.npTag} style={{background:'rgba(96,165,250,.1)',color:'#60a5fa'}}>MP4</span>
                )}
                <span className={s.npName}>
                  {activeSource.label || activeSource.name || activeSource._vidsrcUrl || 'Stream'}
                </span>
                {activeSource._addon && <span className={s.npAddon}>{activeSource._addon}</span>}
              </div>
              <button className={s.nextBtn} onClick={nextSource}>Try next →</button>
            </div>
          )}
        </div>

        {/* Side column */}
        <div className={s.sideCol}>
          {isTV && (
            <div className={s.tabs}>
              <button className={`${s.tab} ${sideTab==='sources'   ? s.tabOn : ''}`} onClick={() => setSideTab('sources')}>Sources</button>
              <button className={`${s.tab} ${sideTab==='episodes'  ? s.tabOn : ''}`} onClick={() => setSideTab('episodes')}>Episodes</button>
            </div>
          )}

          {(!isTV || sideTab === 'sources') && (
            <SourceSelector
              sources={sources}
              activeIdx={sourceIdx}
              onSelect={selectSource}
              loading={loading}
            />
          )}

          {isTV && sideTab === 'episodes' && (
            <EpisodePanel
              tvId={item.id}
              seasons={details?.seasons}
              currentSeason={season}
              currentEpisode={episode}
              onSelect={handleEpSelect}
            />
          )}
        </div>
      </div>
    </div>
  );
}
