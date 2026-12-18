export type VideoSource =
  | { kind: 'iframe'; src: string; provider: 'youtube' | 'vimeo' | 'panda' | 'bunny' | 'other' }
  | { kind: 'file'; src: string; type: 'mp4' | 'hls' };

/**
 * Converte o link que o criador colou em algo tocável.
 * Mesmo código servirá ao app (react-native-webview / expo-video).
 */
export function resolveVideo(raw: string | null | undefined): VideoSource | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  const host = url.hostname.replace(/^www\./, '').replace(/^m\./, '');
  const path = url.pathname;

  // YouTube
  if (host === 'youtu.be') {
    const id = path.slice(1).split('/')[0];
    if (id) return yt(id);
  }
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const v = url.searchParams.get('v');
    if (v) return yt(v);
    const m = path.match(/^\/(?:embed|shorts|live)\/([\w-]{6,})/);
    if (m) return yt(m[1]);
  }

  // Vimeo
  if (host === 'vimeo.com') {
    const m = path.match(/^\/(\d+)(?:\/([\da-f]+))?/);
    if (m) {
      const hash = m[2] ? `?h=${m[2]}` : '';
      return { kind: 'iframe', provider: 'vimeo', src: `https://player.vimeo.com/video/${m[1]}${hash}` };
    }
  }
  if (host === 'player.vimeo.com') return { kind: 'iframe', provider: 'vimeo', src: url.toString() };

  // Panda Video (já vem em formato embed)
  if (host.endsWith('pandavideo.com.br') || host.endsWith('pandavideo.com')) {
    return { kind: 'iframe', provider: 'panda', src: url.toString() };
  }

  // Bunny Stream
  if (host === 'iframe.mediadelivery.net' || host === 'player.mediadelivery.net') {
    return { kind: 'iframe', provider: 'bunny', src: url.toString().replace('/play/', '/embed/') };
  }

  // Arquivo direto
  if (/\.m3u8$/i.test(path)) return { kind: 'file', type: 'hls', src: url.toString() };
  if (/\.mp4$/i.test(path)) return { kind: 'file', type: 'mp4', src: url.toString() };

  return null;
}

function yt(id: string): VideoSource {
  return {
    kind: 'iframe',
    provider: 'youtube',
    src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?rel=0&modestbranding=1`,
  };
}

/**
 * Endereço do player embutido já começando no segundo pedido (YouTube e Vimeo).
 * Devolve null para players em que não sabemos fazer isso: Panda, Bunny e arquivos (o arquivo pula direto no <video>).
 */
export function videoAt(source: VideoSource, seconds: number): string | null {
  if (source.kind !== 'iframe') return null;
  const s = Math.max(0, Math.floor(seconds));
  let url: URL;
  try {
    url = new URL(source.src);
  } catch {
    return null;
  }
  if (source.provider === 'youtube') {
    url.searchParams.set('start', String(s));
    url.searchParams.set('autoplay', '1');
    return url.toString();
  }
  if (source.provider === 'vimeo') {
    url.searchParams.set('autoplay', '1');
    url.hash = `t=${s}s`;
    return url.toString();
  }
  return null;
}
