'use client';

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { resolveVideo, videoAt } from '@plataforma/shared';

export interface PlayerControl {
  /** Segundo em que o vídeo está; null quando o player não deixa ler (YouTube, Vimeo, Panda, Bunny). */
  currentTime(): number | null;
  /** Vai para o segundo pedido. Devolve false quando o player não permite. */
  seek(seconds: number): boolean;
}

/** O que dá para fazer com o vídeo desta aula: ler o tempo e/ou pular para um ponto. */
export function playerAbilities(url: string | null): { read: boolean; seek: boolean } {
  const source = resolveVideo(url);
  if (!source) return { read: false, seek: false };
  if (source.kind === 'file') return { read: true, seek: true };
  return { read: false, seek: videoAt(source, 0) !== null };
}

export function VideoPlayer({ url, title, control }: { url: string | null; title: string; control?: Ref<PlayerControl> }) {
  const source = resolveVideo(url);
  const videoRef = useRef<HTMLVideoElement>(null);
  // Nos players embutidos, pular = recarregar o vídeo já no ponto pedido.
  const [jump, setJump] = useState<{ src: string; n: number } | null>(null);

  useImperativeHandle(
    control,
    () => ({
      currentTime: () => (videoRef.current ? Math.floor(videoRef.current.currentTime) : null),
      seek: (seconds) => {
        const el = videoRef.current;
        if (el) {
          el.currentTime = seconds;
          void el.play().catch(() => undefined);
          el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          return true;
        }
        const src = source?.kind === 'iframe' ? videoAt(source, seconds) : null;
        if (!src) return false;
        setJump((j) => ({ src, n: (j?.n ?? 0) + 1 }));
        return true;
      },
    }),
    [source?.kind, source?.src], // eslint-disable-line react-hooks/exhaustive-deps
  );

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
          key={jump?.n ?? 0}
          src={jump?.src ?? source.src}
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
