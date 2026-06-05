import React from 'react';
import s from './SourceSelector.module.css';

function qualityTag(stream) {
  const t = (stream.name || stream.title || '').toLowerCase();
  if (t.includes('2160') || t.includes('4k'))  return '4K';
  if (t.includes('1080'))                       return '1080p';
  if (t.includes('720'))                        return '720p';
  if (t.includes('480'))                        return '480p';
  return null;
}

function typeTag(src) {
  if (src._isVidsrc) return { label: 'EMBED', cls: 'embed' };
  if (src._resolved?.type === 'hls')     return { label: 'HLS',    cls: 'hls' };
  if (src._resolved?.type === 'torrent') return { label: 'TORRENT', cls: 'torrent' };
  if (src._resolved?.type === 'mp4')     return { label: 'MP4',    cls: 'mp4' };
  if (src._isMagnet)                     return { label: 'MAGNET', cls: 'magnet' };
  return { label: 'STREAM', cls: 'stream' };
}

export default function SourceSelector({ sources, activeIdx, onSelect, loading }) {
  const addonSrcs  = sources.filter(s => !s._isVidsrc);
  const vidsrcSrcs = sources.filter(s =>  s._isVidsrc);

  return (
    <div className={s.panel}>
      <div className={s.header}>
        <span className={s.title}>SOURCES</span>
        {loading && <div className={s.miniSpinner} />}
      </div>

      <div className={s.body}>
        {/* Addon streams */}
        {addonSrcs.length > 0 && (
          <div className={s.group}>
            <div className={s.groupLabel}>ADDON STREAMS</div>
            {addonSrcs.map((src, i) => {
              const realIdx = sources.indexOf(src);
              const tt = typeTag(src);
              const q  = qualityTag(src);
              const active = realIdx === activeIdx;
              const playable = src._canPlay;
              return (
                <button
                  key={i}
                  className={`${s.srcRow} ${active ? s.active : ''} ${!playable ? s.dimmed : ''}`}
                  onClick={() => playable && onSelect(realIdx)}
                  title={playable ? src.label : 'Cannot play in browser (no playable URL)'}
                >
                  <div className={s.srcLeft}>
                    <div className={`${s.dot} ${playable ? s.dotLive : s.dotDead}`} />
                    <div className={s.srcInfo}>
                      <div className={s.srcName}>{src.label || src.name || 'Stream'}</div>
                      <div className={s.srcMeta}>
                        <span className={s.addonName}>{src._addon}</span>
                      </div>
                    </div>
                  </div>
                  <div className={s.srcRight}>
                    {q && <span className={s.quality}>{q}</span>}
                    <span className={`${s.tag} ${s['tag_'+tt.cls]}`}>{tt.label}</span>
                    {active && <span className={s.playing}>▶</span>}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {addonSrcs.length === 0 && !loading && (
          <div className={s.empty}>
            <p>No addon streams.</p>
            <p className={s.emptySub}>Add a Stremio addon via the nav button.</p>
          </div>
        )}
        {loading && addonSrcs.length === 0 && (
          <div className={s.fetching}>
            <div className={s.fetchDots}><span/><span/><span/></div>
            <p>Querying addons…</p>
          </div>
        )}

        {/* VidSrc fallbacks */}
        {vidsrcSrcs.length > 0 && (
          <div className={s.group}>
            <div className={s.groupLabel}>VIDSRC FALLBACK</div>
            {vidsrcSrcs.map((src, i) => {
              const realIdx = sources.indexOf(src);
              const active = realIdx === activeIdx;
              return (
                <button
                  key={i}
                  className={`${s.srcRow} ${active ? s.active : ''}`}
                  onClick={() => onSelect(realIdx)}
                >
                  <div className={s.srcLeft}>
                    <div className={`${s.dot} ${s.dotVidsrc}`} />
                    <span className={s.srcName}>{src.label}</span>
                  </div>
                  <div className={s.srcRight}>
                    <span className={`${s.tag} ${s.tag_embed}`}>EMBED</span>
                    {active && <span className={s.playing}>▶</span>}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
