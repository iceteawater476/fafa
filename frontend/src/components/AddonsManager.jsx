import React, { useState } from 'react';
import s from './AddonsManager.module.css';

const PRESETS = [
  { name: 'Torrentio (free)',   url: 'https://torrentio.strem.fun/manifest.json',            note: 'Magnet streams – needs debrid for direct play' },
  { name: 'Torrentio + RD',     url: 'https://torrentio.strem.fun/realdebrid=API_KEY/manifest.json', note: 'Replace API_KEY with your Real-Debrid key' },
  { name: 'Torrentio + TorBox', url: 'https://torrentio.strem.fun/torbox=API_KEY/manifest.json',     note: 'Replace API_KEY with your TorBox key' },
];

export default function AddonsManager({ addons, onAdd, onRemove, onToggle, loading, error, onClose }) {
  const [url, setUrl]         = useState('');
  const [adding, setAdding]   = useState(false);
  const [msg, setMsg]         = useState(null); // { type: 'ok'|'err', text }

  async function handleAdd(e) {
    e.preventDefault();
    if (!url.trim()) return;
    setAdding(true); setMsg(null);
    try {
      const addon = await onAdd(url.trim());
      setMsg({ type: 'ok', text: `"${addon.name}" added!` });
      setUrl('');
    } catch (e) {
      setMsg({ type: 'err', text: e.message });
    } finally { setAdding(false); }
  }

  return (
    <div className={s.backdrop} onClick={e => e.target===e.currentTarget && onClose()}>
      <div className={s.modal}>
        <div className={s.hdr}>
          <div>
            <h2 className={s.title}>STREMIO ADDONS</h2>
            <p className={s.sub}>Paste any addon manifest URL — streams appear alongside VidSrc</p>
          </div>
          <button className={s.closeBtn} onClick={onClose}>✕</button>
        </div>

        {/* Add form */}
        <form onSubmit={handleAdd} className={s.addForm}>
          <input
            className={s.input} type="text"
            placeholder="https://torrentio.strem.fun/realdebrid=YOUR_KEY/manifest.json"
            value={url} onChange={e => { setUrl(e.target.value); setMsg(null); }}
            disabled={adding}
          />
          <button className={s.addBtn} type="submit" disabled={adding || !url.trim()}>
            {adding ? '…' : 'Add'}
          </button>
        </form>
        {msg && <p className={msg.type==='ok' ? s.ok : s.err}>{msg.text}</p>}

        {/* Presets */}
        <div className={s.section}>
          <p className={s.sLabel}>QUICK ADD</p>
          {PRESETS.map(p => (
            <div key={p.url} className={s.preset}>
              <div>
                <div className={s.presetName}>{p.name}</div>
                <div className={s.presetNote}>{p.note}</div>
              </div>
              <button className={s.useBtn} onClick={() => setUrl(p.url)}>Use URL</button>
            </div>
          ))}
        </div>

        {/* Installed */}
        <div className={s.section}>
          <p className={s.sLabel}>INSTALLED ({addons.length})</p>
          {addons.length === 0 && <p className={s.noAddons}>None yet — add one above.</p>}
          {addons.map(a => (
            <div key={a.url} className={s.addonRow}>
              <div className={s.addonLeft}>
                <div className={`${s.adot} ${a.enabled ? s.adotOn : s.adotOff}`} />
                <div>
                  <div className={s.aName}>{a.name}</div>
                  <div className={s.aMeta}>
                    {a.supportsStreams
                      ? <span className={s.tagGreen}>streams</span>
                      : <span className={s.tagGray}>no streams</span>}
                    {(a.types||[]).map(t => <span key={t} className={s.tagGray}>{t}</span>)}
                  </div>
                </div>
              </div>
              <div className={s.addonRight}>
                <button className={`${s.tog} ${a.enabled ? s.togOn : s.togOff}`} onClick={() => onToggle(a.url)}>
                  {a.enabled ? 'On' : 'Off'}
                </button>
                <button className={s.del} onClick={() => onRemove(a.url)} title="Remove">✕</button>
              </div>
            </div>
          ))}
        </div>

        <div className={s.foot}>
          <p>More addons at <a href="https://stremio-addons.net" target="_blank" rel="noreferrer">stremio-addons.net</a></p>
          <p className={s.footNote}>⚠ Free addons (Torrentio) return magnet links — the backend will stream them via WebTorrent. For fastest results, use an addon with a debrid service for direct HTTPS streams.</p>
        </div>
      </div>
    </div>
  );
}
