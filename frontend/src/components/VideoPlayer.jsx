import React, { useEffect, useRef, useState, useCallback } from 'react';
import Hls from 'hls.js';
import s from './VideoPlayer.module.css';

export default function VideoPlayer({ source, onFailed }) {
  const videoRef  = useRef(null);
  const hlsRef    = useRef(null);
  const [status, setStatus] = useState('idle'); // idle | loading | playing | error
  const [errorMsg, setErrorMsg] = useState('');

  const destroyHls = () => {
    if (hlsRef.current) { hlsRef.current.destroy(); hlsRef.current = null; }
  };

  const loadSource = useCallback((src) => {
    const video = videoRef.current;
    if (!video) return;
    destroyHls();
    video.pause();
    video.removeAttribute('src');
    video.load();
    setStatus('loading');
    setErrorMsg('');

    if (!src || !src._resolved) {
      setStatus('error');
      setErrorMsg('No playable URL');
      return;
    }

    const { url, type } = src._resolved;

    if (type === 'hls') {
      if (Hls.isSupported()) {
        const hls = new Hls({ enableWorker: true, lowLatencyMode: false });
        hlsRef.current = hls;
        hls.loadSource(url);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          video.play().catch(() => {});
          setStatus('playing');
        });
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal) {
            setStatus('error');
            setErrorMsg('HLS error: ' + data.type);
            destroyHls();
            onFailed?.();
          }
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = url;
        video.play().catch(() => {});
        setStatus('playing');
      } else {
        setStatus('error');
        setErrorMsg('HLS not supported');
        onFailed?.();
      }
    } else {
      // mp4, torrent stream (served as mp4 from backend)
      video.src = url;
      video.load();
      video.play().catch(() => {});
      setStatus('playing');
    }
  }, [onFailed]);

  // Re-load whenever source changes
  useEffect(() => {
    if (!source?._resolved) return;
    loadSource(source);
    return destroyHls;
  }, [source?._resolved?.url]);

  const handleError = useCallback(() => {
    const video = videoRef.current;
    const code = video?.error?.code;
    const msg = video?.error?.message || 'Playback error';
    setStatus('error');
    setErrorMsg(`Error ${code}: ${msg}`);
    onFailed?.();
  }, [onFailed]);

  const handlePlaying = useCallback(() => setStatus('playing'), []);
  const handleWaiting = useCallback(() => setStatus('loading'), []);
  const handleCanPlay = useCallback(() => setStatus('playing'),  []);

  return (
    <div className={s.wrap}>
      <video
        ref={videoRef}
        className={s.video}
        controls
        autoPlay
        onError={handleError}
        onPlaying={handlePlaying}
        onWaiting={handleWaiting}
        onCanPlay={handleCanPlay}
      />
      {status === 'loading' && (
        <div className={s.overlay}>
          <div className={s.spinner} />
          <span>Loading stream…</span>
        </div>
      )}
      {status === 'error' && (
        <div className={s.overlay}>
          <div className={s.errorIcon}>✕</div>
          <span>{errorMsg}</span>
          <button className={s.retryBtn} onClick={() => loadSource(source)}>Retry</button>
        </div>
      )}
    </div>
  );
}
