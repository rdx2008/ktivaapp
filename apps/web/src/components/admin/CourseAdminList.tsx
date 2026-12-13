'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { CourseAdminDetail, CourseAdminSummary } from '@plataforma/shared';
import { clientApi } from '@/lib/client-api';
import { CourseCover } from '../CourseCover';

export function CourseAdminList({ initial }: { initial: CourseAdminSummary[] }) {
  const router = useRouter();
  const [courses, setCourses] = useState(initial);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const title = String(new FormData(e.currentTarget).get('title') ?? '');
    const r = await clientApi<{ course: CourseAdminDetail }>('/admin/courses', { method: 'POST', body: { title } });
    if (!r.ok) {
      setBusy(false);
      return setError(r.message);
    }
    router.push(`/admin/cursos/${r.data.course.id}`);
  }

  async function move(index: number, dir: -1 | 1) {
    const next = [...courses];
    const [item] = next.splice(index, 1);
    next.splice(index + dir, 0, item);
    setCourses(next);
    const r = await clientApi<{ courses: CourseAdminSummary[] }>('/admin/courses/order', {
      method: 'PUT',
      body: { courseIds: next.map((c) => c.id) },
    });
    if (r.ok) setCourses(r.data.courses);
    else setError(r.message);
  }

  return (
    <section style={{ padding: '8px 0 72px' }}>
      <div className="section-head">
        <div>
          <h1 style={{ margin: 0 }}>Cursos</h1>
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            A ordem aqui é a ordem da vitrine dos alunos.
          </p>
        </div>
        {!creating && (
          <button className="btn" onClick={() => setCreating(true)}>
            + Novo curso
          </button>
        )}
      </div>

      {creating && (
        <form className="card form inline-form" onSubmit={create}>
          <label className="field" style={{ flex: 1 }}>
            <span>Nome do curso</span>
            <input className="input" name="title" autoFocus required placeholder="Ex.: Método de Vendas 2.0" />
          </label>
          <div style={{ display: 'flex', gap: 8, alignSelf: 'end' }}>
            <button className="btn" disabled={busy}>
              {busy ? 'Criando…' : 'Criar e editar'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setCreating(false)}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="alert" role="alert" style={{ marginTop: 12 }}>
          {error}
        </div>
      )}

      {courses.length === 0 && !creating ? (
        <div className="card empty">
          <strong>Nenhum curso ainda</strong>
          <p className="muted">Crie o primeiro curso, organize em módulos e aulas e publique quando estiver pronto.</p>
          <button className="btn" onClick={() => setCreating(true)}>
            Criar primeiro curso
          </button>
        </div>
      ) : (
        <ul className="admin-list">
          {courses.map((c, i) => (
            <li key={c.id} className="admin-row">
              <div className="order-btns">
                <button className="icon-btn" aria-label="Mover para cima" disabled={i === 0} onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button
                  className="icon-btn"
                  aria-label="Mover para baixo"
                  disabled={i === courses.length - 1}
                  onClick={() => move(i, 1)}
                >
                  ↓
                </button>
              </div>
              <div className="admin-thumb">
                <CourseCover title={c.title} coverUrl={c.coverUrl} />
              </div>
              <Link href={`/admin/cursos/${c.id}`} className="admin-row-main">
                <strong>{c.title}</strong>
                <span className="muted small">
                  {c.moduleCount} {c.moduleCount === 1 ? 'módulo' : 'módulos'} · {c.lessonCount}{' '}
                  {c.lessonCount === 1 ? 'aula' : 'aulas'} · {c.enrollmentCount}{' '}
                  {c.enrollmentCount === 1 ? 'matrícula' : 'matrículas'}
                </span>
              </Link>
              <span className={`badge ${c.status === 'published' ? 'badge-ok' : ''}`}>
                {c.status === 'published' ? 'Publicado' : 'Rascunho'}
              </span>
              <span className="badge">{c.access === 'open' ? 'Aberto a membros' : 'Só matriculados'}</span>
              <Link href={`/admin/cursos/${c.id}`} className="btn btn-ghost">
                Editar
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
