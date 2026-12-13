'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { CourseProgress } from '@plataforma/shared';
import { clientApi } from '@/lib/client-api';

export function CompleteButton({
  lessonId,
  courseId,
  initialCompleted,
  nextLessonId,
}: {
  lessonId: string;
  courseId: string;
  initialCompleted: boolean;
  nextLessonId: string | null;
}) {
  const router = useRouter();
  const [done, setDone] = useState(initialCompleted);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    const r = await clientApi<{ completed: boolean; progress: CourseProgress }>(`/lessons/${lessonId}/progress`, {
      method: 'PUT',
      body: { completed: !done },
    });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setDone(r.data.completed);
    if (r.data.completed && nextLessonId) {
      router.push(`/cursos/${courseId}/aulas/${nextLessonId}`);
    } else {
      router.refresh();
    }
  }

  return (
    <div>
      <button className={done ? 'btn btn-ghost' : 'btn'} onClick={toggle} disabled={busy}>
        {done ? '✓ Concluída' : nextLessonId ? 'Concluir e ir para a próxima' : 'Marcar como concluída'}
      </button>
      {error && (
        <div className="alert" role="alert" style={{ marginTop: 8 }}>
          {error}
        </div>
      )}
    </div>
  );
}
