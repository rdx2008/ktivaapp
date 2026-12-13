import Link from 'next/link';
import type { CatalogResponse, PublicUser } from '@plataforma/shared';
import { CourseCover } from '../CourseCover';
import { CourseCardView } from './CourseCardView';
import { ProgressBar } from './ProgressBar';

/** Vitrine estilo streaming: "Continuar assistindo" + "Meus cursos" + "Outros cursos". */
export function Showcase({ catalog, me, isStaff }: { catalog: CatalogResponse; me: PublicUser | null; isStaff: boolean }) {
  const mine = catalog.courses.filter((c) => c.hasAccess);
  const others = catalog.courses.filter((c) => !c.hasAccess);

  if (catalog.courses.length === 0) {
    return (
      <section style={{ paddingBottom: 72 }}>
        <div className="card empty">
          <strong>Nenhum curso publicado ainda</strong>
          <p className="muted">
            {isStaff ? 'Crie e publique seu primeiro curso pelo painel.' : 'Volte em breve: os conteúdos estão a caminho.'}
          </p>
          {isStaff && (
            <Link className="btn" href="/admin/cursos">
              Ir para o painel
            </Link>
          )}
        </div>
      </section>
    );
  }

  return (
    <div style={{ paddingBottom: 72 }}>
      {catalog.continueWatching.length > 0 && (
        <section className="shelf">
          <h2 className="shelf-title">Continuar assistindo</h2>
          <div className="shelf-row">
            {catalog.continueWatching.map((item) => (
              <Link
                key={item.course.id}
                href={`/cursos/${item.course.id}/aulas/${item.lesson.id}`}
                className="continue-card"
              >
                <CourseCover title={item.course.title} coverUrl={item.course.coverUrl} />
                <span className="play-badge" aria-hidden>
                  ▶
                </span>
                <div className="course-card-body">
                  <span className="muted small">{item.course.title}</span>
                  <strong>{item.lesson.title}</strong>
                  <ProgressBar value={item.progress.percent} />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {mine.length > 0 && (
        <section className="shelf">
          <h2 className="shelf-title">{me ? 'Meus cursos' : 'Cursos'}</h2>
          <div className="course-grid">
            {mine.map((c) => (
              <CourseCardView key={c.id} course={c} />
            ))}
          </div>
        </section>
      )}

      {others.length > 0 && (
        <section className="shelf">
          <h2 className="shelf-title">{mine.length ? 'Conheça também' : 'Cursos'}</h2>
          <div className="course-grid">
            {others.map((c) => (
              <CourseCardView key={c.id} course={c} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
