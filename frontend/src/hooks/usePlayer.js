import { useState, useCallback, useRef } from 'react';
import { getImdbId, fetchStreams, resolveStreamUrl } from '../utils/api';

// VidSrc sources as final fallbacks
function vidsrcSources(item, mediaType, season, episode) {
  const id = item?.id;
  const type = mediaType === 'tv' ? 'tv' : 'movie';
  return [
    {
      label: 'VidSrc #1',
      _isVidsrc: true,
      _vidsrcUrl: type === 'movie'
        ? `https://vidsrc.to/embed/movie/${id}`
        : `https://vidsrc.to/embed/tv/${id}/${season}/${episode}`,
    },
    {
      label: 'VidSrc #2',
      _isVidsrc: true,
      _vidsrcUrl: type === 'movie'
        ? `https://vidsrc.me/embed/movie?tmdb=${id}`
        : `https://vidsrc.me/embed/tv?tmdb=${id}&season=${season}&episode=${episode}`,
    },
    {
      label: 'VidSrc #3',
      _isVidsrc: true,
      _vidsrcUrl: type === 'movie'
        ? `https://vidsrc.xyz/embed/movie?tmdb=${id}`
        : `https://vidsrc.xyz/embed/tv?tmdb=${id}&season=${season}&episode=${episode}`,
    },
  ];
}

export function usePlayer() {
  const [isOpen,      setIsOpen]      = useState(false);
  const [item,        setItem]        = useState(null);
  const [imdbId,      setImdbId]      = useState(null);
  const [mediaType,   setMediaType]   = useState(null);
  const [season,      setSeason]      = useState(1);
  const [episode,     setEpisode]     = useState(1);
  const [sources,     setSources]     = useState([]); // ALL sources incl. vidsrc
  const [sourceIdx,   setSourceIdx]   = useState(0);
  const [loading,     setLoading]     = useState(false);
  const [loadingMsg,  setLoadingMsg]  = useState('');
  const [error,       setError]       = useState(null);

  const itemRef = useRef(null);
  const imdbRef = useRef(null);

  const buildSources = useCallback((streams, tmdbItem, mtype, s, e) => {
    const addonSources = streams.map(stream => {
      const resolved = resolveStreamUrl(stream);
      return {
        ...stream,
        _resolved: resolved,
        label: stream.name || stream.title || 'Stream',
        _canPlay: !!resolved,
      };
    });
    const fallbacks = vidsrcSources(tmdbItem, mtype, s, e);
    return [...addonSources, ...fallbacks];
  }, []);

  const open = useCallback(async (tmdbItem, mtype, enabledAddons, opts = {}) => {
    const s = opts.season   || 1;
    const e = opts.episode  || 1;

    setIsOpen(true);
    setItem(tmdbItem);
    setMediaType(mtype);
    setSeason(s);
    setEpisode(e);
    setSourceIdx(0);
    setSources([]);
    setError(null);
    itemRef.current = tmdbItem;

    // Show VidSrc immediately while addons load
    const fallbacks = vidsrcSources(tmdbItem, mtype, s, e);
    setSources(fallbacks);
    setSourceIdx(0);

    if (!enabledAddons.length) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadingMsg('Looking up IMDB ID…');

    try {
      const id = await getImdbId(tmdbItem.id, mtype);
      setImdbId(id);
      imdbRef.current = id;

      setLoadingMsg(`Querying ${enabledAddons.length} addon${enabledAddons.length > 1 ? 's' : ''}…`);

      const result = await fetchStreams({
        addons: enabledAddons,
        imdbId: id,
        type: mtype,
        season: s,
        episode: e,
      });

      const all = buildSources(result.streams || [], tmdbItem, mtype, s, e);
      setSources(all);

      // Auto-select first source that can play
      const firstPlayable = all.findIndex(src => src._canPlay || src._isVidsrc);
      setSourceIdx(Math.max(0, firstPlayable));
    } catch (err) {
      setError(err.message);
      // Keep VidSrc fallbacks
    } finally {
      setLoading(false);
      setLoadingMsg('');
    }
  }, [buildSources]);

  const selectSource = useCallback((idx) => {
    setSourceIdx(idx);
  }, []);

  const nextSource = useCallback(() => {
    setSources(prev => {
      const playable = prev.map((s, i) => i).filter(i => prev[i]._canPlay || prev[i]._isVidsrc);
      setSourceIdx(cur => {
        const pos = playable.indexOf(cur);
        const nextIdx = playable[pos + 1];
        return nextIdx !== undefined ? nextIdx : cur;
      });
      return prev;
    });
  }, []);

  const changeEpisode = useCallback(async (newSeason, newEp, enabledAddons) => {
    const tmdbItem = itemRef.current;
    const id = imdbRef.current;
    if (!tmdbItem) return;

    setSeason(newSeason);
    setEpisode(newEp);
    setSources(vidsrcSources(tmdbItem, 'tv', newSeason, newEp));
    setSourceIdx(0);

    if (!id || !enabledAddons.length) return;

    setLoading(true);
    setLoadingMsg(`Loading S${newSeason}E${newEp}…`);

    try {
      const result = await fetchStreams({
        addons: enabledAddons,
        imdbId: id,
        type: 'tv',
        season: newSeason,
        episode: newEp,
      });
      const all = buildSources(result.streams || [], tmdbItem, 'tv', newSeason, newEp);
      setSources(all);
      const first = all.findIndex(s => s._canPlay || s._isVidsrc);
      setSourceIdx(Math.max(0, first));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setLoadingMsg('');
    }
  }, [buildSources]);

  const close = useCallback(() => {
    setIsOpen(false);
    setItem(null);
    setImdbId(null);
    setMediaType(null);
    setSources([]);
    setSourceIdx(0);
    setError(null);
    setSeason(1);
    setEpisode(1);
    itemRef.current = null;
    imdbRef.current = null;
  }, []);

  const activeSource = sources[sourceIdx] || null;

  return {
    isOpen, item, imdbId, mediaType, season, episode,
    sources, sourceIdx, activeSource,
    loading, loadingMsg, error,
    open, close, selectSource, nextSource, changeEpisode,
  };
}
