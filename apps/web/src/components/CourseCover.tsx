/* eslint-disable @next/next/no-img-element */

/** Capa do curso (16:9). Sem imagem, gera um gradiente com a cor da marca. */
export function CourseCover({ title, coverUrl, locked }: { title: string; coverUrl: string | null; locked?: boolean }) {
  return (
    <div className="cover">
      {coverUrl ? <img src={coverUrl} alt="" loading="lazy" /> : <span className="cover-fallback">{title}</span>}
      {locked && (
        <span className="cover-lock" aria-label="Bloqueado">
          🔒
        </span>
      )}
    </div>
  );
}
