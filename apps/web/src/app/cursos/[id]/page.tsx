import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { CourseDetail } from '@plataforma/shared';
import { CourseCover } from '@/components/CourseCover';
import { LessonList } from '@/components/courses/LessonSidebar';
import { ProgressBar } from '@/components/courses/ProgressBar';
import { TenantHeader } from '@/components/TenantHeader';
import { requireTenant } from '@/lib/guards';
import { getMe, serverApi } from '@/lib/server-api';

export default async function CoursePage({ params }: { params: Promise<{ id: string }> }) {
  const t = await requireTenant();
  if (t.screen) return t.screen;
  const { id } = await params;
  const [me, r] = await Promise.all([getMe(), serverApi<{ course: CourseDetail }>(`/courses/${encodeURIComponent(id)}`)]);
  if (r.status !== 200 || !r.data) notFound();
  const course = r.data.course;
  const firstFree = course.modules.flatMap((m) => m.lessons).find((l) => !l.locked);
  const started = (course.progress?.completed ?? 0) > 0;

  return (
    <>
      <TenantHeader tenant={t.tenant} me={me} />
      <main className="container">
        <Link href="/" className="back-link">
          ← Início
        </Link>
        {course.status === 'draft' && (
          <div className="alert" style={{ marginBottom: 16 }}>
            Rascunho: só administradores veem esta página.
          </div>
        )}
        <section className="course-hero">
          <CourseCover title={course.title} coverUrl={course.coverUrl} />
          <div>
            <span className="eyebrow">{course.lessonCount} aulas</span>
            <h1>{course.title}</h1>
            {course.description && <p className="muted pre-line">{course.description}</p>}

            {course.hasAccess ? (
              <div className="stack" style={{ gap: 12, marginTop: 20 }}>
                {course.progress && <ProgressBar value={course.progress.percent} label />}
                {course.nextLessonId && (
                  <Link className="btn" href={`/cursos/${course.id}/aulas/${course.nextLessonId}`}>
                    {course.progress?.percent === 100 ? 'Rever curso' : started ? 'Continuar' : 'Começar curso'}
                  </Link>
                )}
              </div>
            ) : (
              <div className="card locked-box">
                <strong>🔒 {me ? 'Você ainda não tem acesso a este curso' : 'Entre para acessar este curso'}</strong>
                <p className="muted small" style={{ margin: '4px 0 12px' }}>
                  {me
                    ? 'Fale com a equipe para liberar seu acesso.'
                    : 'Se você já comprou, entre com o e-mail usado na compra.'}
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {!me && (
                    <Link className="btn" href="/entrar">
                      Entrar
                    </Link>
                  )}
                  {firstFree && (
                    <Link className="btn btn-ghost" href={`/cursos/${course.id}/aulas/${firstFree.id}`}>
                      Assistir aula grátis
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        <section style={{ padding: '32px 0 72px', maxWidth: 760 }}>
          <h2 className="shelf-title">Conteúdo do curso</h2>
          {course.modules.length ? (
            <LessonList course={course} />
          ) : (
            <p className="muted">As aulas deste curso ainda estão sendo preparadas.</p>
          )}
        </section>
      </main>
    </>
  );
}
