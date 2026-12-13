'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { CohortDetail, CohortSummary } from '@plataforma/shared';
import { clientApi } from '@/lib/client-api';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function CohortAdminList({ cohorts }: { cohorts: CohortSummary[] }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const name = String(new FormData(e.currentTarget).get('name') ?? '');
    const r = await clientApi<{ cohort: CohortDetail }>('/admin/cohorts', { method: 'POST', body: { name } });
    if (!r.ok) {
      setBusy(false);
      return setError(r.message);
    }
    router.push(`/admin/turmas/${r.data.cohort.id}`);
  }

  return (
    <section style={{ padding: '8px 0 72px' }}>
      <div className="section-head">
        <div>
          <h1 style={{ margin: 0 }}>Turmas</h1>
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            Uma turma reúne alunos e libera um conjunto de cursos para todos eles de uma vez.
          </p>
        </div>
        {!creating && (
          <button className="btn" onClick={() => setCreating(true)}>
            + Nova turma
          </button>
        )}
      </div>

      {creating && (
        <form className="card form inline-form" onSubmit={create}>
          <label className="field" style={{ flex: 1 }}>
            <span>Nome da turma</span>
            <input className="input" name="name" autoFocus required placeholder="Ex.: Mentoria Janeiro 2027" />
          </label>
          <div style={{ display: 'flex', gap: 8, alignSelf: 'end' }}>
            <button className="btn" disabled={busy}>
              {busy ? 'Criando…' : 'Criar e configurar'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setCreating(false)}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="alert" role="alert" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}

      {cohorts.length === 0 && !creating ? (
        <div className="card empty">
          <strong>Nenhuma turma ainda</strong>
          <p className="muted">
            Crie uma turma (por exemplo, uma por lançamento ou por plano), escolha os cursos e adicione os alunos.
          </p>
          <button className="btn" onClick={() => setCreating(true)}>
            Criar primeira turma
          </button>
        </div>
      ) : (
        <ul className="admin-list">
          {cohorts.map((c) => (
            <li key={c.id} className="admin-row">
              <Link href={`/admin/turmas/${c.id}`} className="admin-row-main">
                <strong>{c.name}</strong>
                <span className="muted small">
                  {plural(c.memberCount, 'aluno', 'alunos')} · {plural(c.courseCount, 'curso liberado', 'cursos liberados')}
                </span>
              </Link>
              {c.courseCount === 0 && <span className="badge badge-warn">Sem cursos</span>}
              <Link href={`/admin/turmas/${c.id}`} className="btn btn-ghost">
                Configurar
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
