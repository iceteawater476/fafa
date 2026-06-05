import { useState, useEffect, useCallback } from 'react';
import { validateAddon } from '../utils/api';

const STORAGE_KEY = 'sv_addons_v2';

export function useAddons() {
  const [addons, setAddons] = useState(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
    catch { return []; }
  });
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState(null);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(addons));
  }, [addons]);

  const addAddon = useCallback(async (url) => {
    setLoading(true);
    setError(null);
    try {
      const info = await validateAddon(url);
      if (!info.valid) throw new Error(info.error || 'Invalid addon');
      const newAddon = {
        url:            info._base + '/manifest.json',
        name:           info.name,
        description:    info.description || '',
        types:          info.types || [],
        version:        info.version,
        supportsStreams: info.supportsStreams,
        enabled:        true,
      };
      setAddons(prev => {
        if (prev.some(a => a.url === newAddon.url)) throw new Error('Addon already added');
        return [...prev, newAddon];
      });
      return newAddon;
    } catch (e) {
      setError(e.message);
      throw e;
    } finally {
      setLoading(false);
    }
  }, []);

  const removeAddon = useCallback((url) => setAddons(p => p.filter(a => a.url !== url)), []);
  const toggleAddon = useCallback((url) => setAddons(p => p.map(a => a.url === url ? { ...a, enabled: !a.enabled } : a)), []);

  const enabledAddons = addons
    .filter(a => a.enabled && a.supportsStreams)
    .map(a => ({ url: a.url, name: a.name }));

  return { addons, enabledAddons, loading, error, addAddon, removeAddon, toggleAddon };
}
