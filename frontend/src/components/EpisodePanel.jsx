import React, { useEffect, useState } from 'react';
import { tmdbSeason } from '../utils/api';
import s from './EpisodePanel.module.css';

export default function EpisodePanel({ tvId, seasons, currentSeason, currentEpisode, onSelect }) {
  const [sel, setSel]   = useState(currentSeason || 1);
  const [eps, setEps]   = useState([]);
  const [loading, setL] = useState(false);

  useEffect(() => { setSel(currentSeason || 1); }, [currentSeason]);

  useEffect(() => {
    if (!tvId) return;
    setL(true);
    tmdbSeason(tvId, sel)
      .then(d => setEps(d.episodes || []))
      .catch(() => setEps([]))
      .finally(() => setL(false));
  }, [tvId, sel]);

  const seasonList = (seasons || []).filter(s => s.season_number > 0);

  return (
    <div className={s.panel}>
      <div className={s.header}>
        <span className={s.title}>EPISODES</span>
        {seasonList.length > 0 && (
          <select className={s.sel} value={sel} onChange={e => setSel(+e.target.value)}>
            {seasonList.map(s => (
              <option key={s.season_number} value={s.season_number}>
                S{String(s.season_number).padStart(2,'0')}
                {s.episode_count ? ` · ${s.episode_count} ep` : ''}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className={s.list}>
        {loading ? (
          <div className={s.loading}><span/><span/><span/></div>
        ) : eps.map(ep => (
          <button
            key={ep.episode_number}
            className={`${s.ep} ${currentSeason===sel && currentEpisode===ep.episode_number ? s.epActive : ''}`}
            onClick={() => onSelect(sel, ep.episode_number)}
          >
            <span className={s.epNum}>{String(ep.episode_number).padStart(2,'0')}</span>
            {ep.still_path
              ? <img className={s.epThumb} src={`https://image.tmdb.org/t/p/w185${ep.still_path}`} loading="lazy" alt="" />
              : <div className={s.epThumb} />}
            <div className={s.epInfo}>
              <div className={s.epName}>{ep.name || `Episode ${ep.episode_number}`}</div>
              {ep.air_date && <div className={s.epDate}>{ep.air_date}</div>}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
