import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { LessonDetail, LessonMoment } from '@plataforma/shared';
import { CompleteButton } from '@/components/courses/CompleteButton';
import { LessonList } from '@/components/courses/LessonSidebar';
import { ProgressBar } from '@/components/courses/ProgressBar';
import { TenantHeader } from '@/components/TenantHeader';
import { LessonStage } from '@/components/courses/LessonStage';
import { requireTenant } from '@/lib/guards';
import { getMe, serverApi } from '@/lib/server-api';

export default async function LessonPage({ params }: { params: Promise<{ id: string; lessonId: string }> }) {
  const t = await requireTenant();
  if (t.screen) return t.screen;
  const { id, lessonId } = await params;
  const [me, r] = await Promise.all([
    getMe(),
    serverApi<{ lesson: LessonDetail; message?: string }>(`/lessons/${encodeURIComponent(lessonId)}`),
  ]);

  if (r.status === 403) {
    return (
      <>
        <TenantHeader tenant={t.tenant} me={me} />
        <main className="auth-wrap">
          <div className="card" style={{ textAlign: 'center' }}>
            <h1>🔒 Aula bloqueada</h1>
            <p className="muted">{(r.data as { message?: string } | null)?.message ?? 'Você não tem acesso a esta aula.'}</p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
              {!me && (
                <Link className="btn" href="/entrar">
                  Entrar
                </Link>
              )}
              <Link className="btn btn-ghost" href={`/cursos/${encodeURIComponent(id)}`}>
                Ver o curso
              </Link>
            </div>
          </div>
        </main>
      </>
    );
  }
  if (r.status !== 200 || !r.data) notFound();
  const lesson = r.data.lesson;
  if (lesson.course.id !== id) notFound();
  const moments = (await serverApi<{ moments: LessonMoment[] }>(`/lessons/${lesson.id}/moments`)).data?.moments ?? [];

  return (
    <>
      <TenantHeader tenant={t.tenant} me={me} />
      <main className="container player-layout">
        <div className="player-main">
          <Link href={`/cursos/${lesson.course.id}`} className="back-link">
            ← {lesson.course.title}
          </Link>
          <LessonStage
            key={lesson.id}
            lessonId={lesson.id}
            title={lesson.title}
            videoUrl={lesson.videoUrl}
            durationSeconds={lesson.durationSeconds}
            initialMoments={moments}
            canPost={!!me}
          />
          <div className="lesson-head">
            <div>
              <span className="muted small">{lesson.moduleTitle}</span>
              <h1>{lesson.title}</h1>
            </div>
            {me && (
              <CompleteButton
                key={lesson.id}
                lessonId={lesson.id}
                courseId={lesson.course.id}
                initialCompleted={lesson.completed}
                nextLessonId={lesson.nextLessonId}
              />
            )}
          </div>
          {lesson.description && <div className="card pre-line">{lesson.description}</div>}
          <div className="lesson-pager">
            {lesson.prevLessonId ? (
              <Link className="btn btn-ghost" href={`/cursos/${lesson.course.id}/aulas/${lesson.prevLessonId}`}>
                ← Anterior
              </Link>
            ) : (
              <span />
            )}
            {lesson.nextLessonId && (
              <Link className="btn btn-ghost" href={`/cursos/${lesson.course.id}/aulas/${lesson.nextLessonId}`}>
                Próxima →
              </Link>
            )}
          </div>
        </div>
        <aside className="player-aside card">
          <strong>{lesson.course.title}</strong>
          {lesson.course.progress && (
            <div style={{ margin: '8px 0 4px' }}>
              <ProgressBar value={lesson.course.progress.percent} label />
            </div>
          )}
          <LessonList course={lesson.course} currentLessonId={lesson.id} />
        </aside>
      </main>
    </>
  );
}
