'use client';

import { useEffect, useRef } from 'react';
import { resolveVideo } from '@plataforma/shared';

export function VideoPlayer({ url, title }: { url: string | null; title: string }) {
  const source = resolveVideo(url);
  const videoRef = useRef<HTMLVideoElement>(null);

  // HLS: Safari toca nativo; nos demais carregamos hls.js sob demanda.
  useEffect(() => {
    const el = videoRef.current;
    if (!el || source?.kind !== 'file' || source.type !== 'hls') return;
    if (el.canPlayType('application/vnd.apple.mpegurl')) {
      el.src = source.src;
      return;
    }
    let destroy: (() => void) | undefined;
    void import('hls.js').then(({ default: Hls }) => {
      if (!Hls.isSupported()) return;
      const hls = new Hls();
      hls.loadSource(source.src);
      hls.attachMedia(el);
      destroy = () => hls.destroy();
    });
    return () => destroy?.();
  }, [source?.kind, source?.src]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!source) {
    return (
      <div className="player player-empty">
        <span className="muted">{url ? 'Formato de vídeo não reconhecido' : 'Esta aula ainda não tem vídeo'}</span>
      </div>
    );
  }

  return (
    <div className="player">
      {source.kind === 'iframe' ? (
        <iframe
          src={source.src}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <video
          ref={videoRef}
          controls
          playsInline
          preload="metadata"
          src={source.type === 'mp4' ? source.src : undefined}
          controlsList="nodownload"
        />
      )}
    </div>
  );
}
