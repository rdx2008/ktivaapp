import Link from 'next/link';
import { formatDuration, type CourseDetail } from '@plataforma/shared';

/** Lista de módulos/aulas com estado (concluída, bloqueada, atual). Usada na página do curso e no player. */
export function LessonList({ course, currentLessonId }: { course: CourseDetail; currentLessonId?: string }) {
  return (
    <div className="lesson-nav">
      {course.modules.map((m, mi) => (
        <div key={m.id} className="lesson-nav-module">
          <div className="lesson-nav-head">
            <span className="muted small">Módulo {mi + 1}</span>
            <strong>{m.title}</strong>
          </div>
          {m.lessons.length === 0 ? (
            <p className="muted small" style={{ margin: '4px 0 8px' }}>
              Em breve.
            </p>
          ) : (
            <ol>
              {m.lessons.map((l) => {
                const icon = l.locked ? '🔒' : l.completed ? '✓' : '▶';
                const inner = (
                  <>
                    <span className={`lesson-icon${l.completed ? ' done' : ''}`} aria-hidden>
                      {icon}
                    </span>
                    <span className="lesson-nav-title">
                      {l.title}
                      {l.isFreePreview && !course.hasAccess && <span className="badge">Grátis</span>}
                    </span>
                    {l.durationSeconds ? <span className="muted small">{formatDuration(l.durationSeconds)}</span> : null}
                  </>
                );
                return (
                  <li key={l.id}>
                    {l.locked ? (
                      <span className="lesson-nav-item locked" title="Bloqueada">
                        {inner}
                      </span>
                    ) : (
                      <Link
                        href={`/cursos/${course.id}/aulas/${l.id}`}
                        className={`lesson-nav-item${l.id === currentLessonId ? ' current' : ''}`}
                        aria-current={l.id === currentLessonId ? 'page' : undefined}
                      >
                        {inner}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      ))}
    </div>
  );
}
