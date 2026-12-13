'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { CohortDetail, CourseAdminSummary } from '@plataforma/shared';
import { clientApi } from '@/lib/client-api';

type Res = { cohort: CohortDetail };

export function CohortEditor({ initial, courses }: { initial: CohortDetail; courses: CourseAdminSummary[] }) {
  const router = useRouter();
  const [cohort, setCohort] = useState(initial);
  const [selected, setSelected] = useState(() => new Set(initial.courseIds));
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function mutate(key: string, path: string, method: string, body?: unknown, okMsg?: string) {
    setBusy(key);
    setError(null);
    setNotice(null);
    const r = await clientApi<Res>(path, { method, body });
    setBusy(null);
    if (!r.ok) {
      setError(r.message);
      return false;
    }
    setCohort(r.data.cohort);
    setSelected(new Set(r.data.cohort.courseIds));
    if (okMsg) setNotice(okMsg);
    return true;
  }

  const dirty =
    selected.size !== cohort.courseIds.length || cohort.courseIds.some((id) => !selected.has(id));

  function toggle(id: string) {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  async function saveInfo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await mutate(
      'info',
      `/admin/cohorts/${cohort.id}`,
      'PATCH',
      { name: String(fd.get('name')), description: String(fd.get('description') ?? '') },
      'Turma salva.',
    );
  }

  async function addMember(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!email.trim()) return;
    if (await mutate('member', `/admin/cohorts/${cohort.id}/members`, 'POST', { email: email.trim() })) setEmail('');
  }

  async function removeCohort() {
    if (!confirm(`Excluir a turma "${cohort.name}"? Os alunos perdem o acesso que vinha dela.`)) return;
    const r = await clientApi(`/admin/cohorts/${cohort.id}`, { method: 'DELETE' });
    if (!r.ok) return setError(r.message);
    router.push('/admin/turmas');
    router.refresh();
  }

  return (
    <div style={{ padding: '8px 0 72px' }}>
      <Link href="/admin/turmas" className="back-link">
        ← Todas as turmas
      </Link>
      <div className="section-head">
        <div>
          <h1 style={{ margin: 0 }}>{cohort.name}</h1>
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            {cohort.members.length} {cohort.members.length === 1 ? 'aluno' : 'alunos'} · {cohort.courseIds.length}{' '}
            {cohort.courseIds.length === 1 ? 'curso liberado' : 'cursos liberados'}
          </p>
        </div>
      </div>

      {error && (
        <div className="alert" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}
      {notice && (
        <div className="alert success" role="status" style={{ marginBottom: 16 }}>
          {notice}
        </div>
      )}

      <div className="editor-grid">
        <div className="stack">
          <section className="card">
            <h2 className="card-title">Cursos liberados</h2>
            {courses.length === 0 ? (
              <p className="muted small">
                Você ainda não tem cursos. <Link href="/admin/cursos">Criar um curso</Link>
              </p>
            ) : (
              <>
                <ul className="check-list">
                  {courses.map((c) => (
                    <li key={c.id}>
                      <label className="check">
                        <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggle(c.id)} />
                        <span>
                          {c.title}
                          <small className="muted">
                            {c.lessonCount} {c.lessonCount === 1 ? 'aula' : 'aulas'}
                            {c.status === 'draft' && ' · Rascunho (os alunos só veem depois de publicado)'}
                            {c.access === 'open' && ' · Já aberto a todos os membros'}
                          </small>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
                <button
                  className="btn"
                  disabled={!dirty || busy === 'courses'}
                  onClick={() =>
                    mutate(
                      'courses',
                      `/admin/cohorts/${cohort.id}/courses`,
                      'PUT',
                      { courseIds: [...selected] },
                      'Cursos da turma atualizados.',
                    )
                  }
                >
                  {busy === 'courses' ? 'Salvando…' : 'Salvar cursos'}
                </button>
              </>
            )}
          </section>

          <section className="card">
            <h2 className="card-title">Alunos</h2>
            <form className="inline-add" style={{ marginTop: 0 }} onSubmit={addMember}>
              <input
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="E-mail do aluno (ele precisa ter conta)"
              />
              <button className="btn btn-ghost" disabled={busy === 'member' || !email.trim()}>
                Adicionar
              </button>
            </form>
            {cohort.members.length === 0 ? (
              <p className="muted small">Nenhum aluno nesta turma ainda.</p>
            ) : (
              <ul className="enroll-list">
                {cohort.members.map((m) => (
                  <li key={m.id}>
                    <span>
                      <strong>{m.user.name}</strong> <span className="muted small">{m.user.email}</span>
                    </span>
                    <button
                      className="link-btn danger"
                      onClick={() => {
                        if (confirm(`Remover ${m.user.name} da turma?`)) {
                          void mutate('remove', `/admin/cohort-members/${m.id}`, 'DELETE');
                        }
                      }}
                    >
                      Remover
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="stack">
          <form className="card form" onSubmit={saveInfo}>
            <h2 className="card-title">Informações</h2>
            <label className="field">
              <span>Nome</span>
              <input className="input" name="name" defaultValue={cohort.name} required />
            </label>
            <label className="field">
              <span>Anotações internas</span>
              <textarea className="input textarea" name="description" rows={3} defaultValue={cohort.description} />
            </label>
            <button className="btn btn-block" disabled={busy === 'info'}>
              {busy === 'info' ? 'Salvando…' : 'Salvar'}
            </button>
          </form>
          <section className="card">
            <h2 className="card-title">Zona de perigo</h2>
            <button className="btn btn-danger btn-block" onClick={removeCohort}>
              Excluir turma
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}
