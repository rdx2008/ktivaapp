'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import type { CohortSummary, CommunityGroupAdmin, CommunityVisibility } from '@plataforma/shared';
import { clientApi } from '@/lib/client-api';

type Res = { groups: CommunityGroupAdmin[] };

export function CommunityAdmin({ initial, cohorts }: { initial: CommunityGroupAdmin[]; cohorts: CohortSummary[] }) {
  const [groups, setGroups] = useState(initial);
  const [editing, setEditing] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(path: string, method: string, body?: unknown, okMsg?: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    const r = await clientApi<Res>(path, { method, body });
    setBusy(false);
    if (!r.ok) {
      setError(r.message);
      return null;
    }
    setGroups(r.data.groups);
    if (okMsg) setNotice(okMsg);
    return r.data.groups;
  }

  async function create(e: FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    const before = new Set(groups.map((g) => g.id));
    const list = await run('/admin/community/groups', 'POST', { name });
    if (list) {
      setNewName('');
      setEditing(list.find((g) => !before.has(g.id))?.id ?? null);
    }
  }

  const cohortName = new Map(cohorts.map((c) => [c.id, c.name]));

  return (
    <section style={{ padding: '8px 0 72px', maxWidth: 820 }}>
      <div className="section-head">
        <div>
          <h1 style={{ margin: 0 }}>Grupos da comunidade</h1>
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            Grupos abertos aparecem para todo membro. Grupos fechados aparecem só para as turmas escolhidas.
          </p>
        </div>
        <Link href="/comunidade" className="btn btn-ghost">
          Ver comunidade ↗
        </Link>
      </div>

      <form className="inline-add" style={{ marginTop: 0, marginBottom: 16 }} onSubmit={create}>
        <input
          className="input"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Nome do novo grupo (ex.: Dúvidas, Resultados, Turma Janeiro)"
        />
        <button className="btn" disabled={busy || !newName.trim()}>
          + Criar grupo
        </button>
      </form>

      {error && (
        <div className="alert" role="alert" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}
      {notice && (
        <div className="alert success" role="status" style={{ marginBottom: 12 }}>
          {notice}
        </div>
      )}

      {groups.length === 0 ? (
        <div className="card empty">
          <strong>Nenhum grupo</strong>
          <p className="muted">Sem grupos, a comunidade fica vazia para os alunos.</p>
        </div>
      ) : (
        <ul className="admin-list">
          {groups.map((g) => (
            <li key={g.id} className="card" style={{ padding: 16 }}>
              <div className="admin-row" style={{ padding: 0, border: 0, background: 'none' }}>
                <div className="admin-row-main">
                  <strong>{g.name}</strong>
                  <span className="muted small">
                    {g.postCount} {g.postCount === 1 ? 'post' : 'posts'}
                    {g.visibility === 'cohorts' &&
                      ` · ${g.cohortIds.map((id) => cohortName.get(id) ?? 'turma').join(', ') || 'nenhuma turma escolhida'}`}
                  </span>
                </div>
                {g.visibility === 'cohorts' && g.cohortIds.length === 0 && (
                  <span className="badge badge-warn">Ninguém vê</span>
                )}
                <span className="badge">{g.visibility === 'all' ? 'Aberto' : '🔒 Só turmas'}</span>
                <button className="btn btn-ghost" onClick={() => setEditing(editing === g.id ? null : g.id)}>
                  {editing === g.id ? 'Fechar' : 'Editar'}
                </button>
              </div>
              {editing === g.id && (
                <GroupForm
                  key={g.id}
                  group={g}
                  cohorts={cohorts}
                  busy={busy}
                  onSave={async (body) => {
                    if (await run(`/admin/community/groups/${g.id}`, 'PATCH', body, 'Grupo salvo.')) setEditing(null);
                  }}
                  onDelete={async () => {
                    const n = g.postCount;
                    if (!confirm(`Excluir o grupo "${g.name}"${n ? ` e seus ${n} posts` : ''}?`)) return;
                    await run(`/admin/community/groups/${g.id}`, 'DELETE');
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function GroupForm({
  group,
  cohorts,
  busy,
  onSave,
  onDelete,
}: {
  group: CommunityGroupAdmin;
  cohorts: CohortSummary[];
  busy: boolean;
  onSave: (body: Record<string, unknown>) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [visibility, setVisibility] = useState<CommunityVisibility>(group.visibility);
  const [selected, setSelected] = useState(() => new Set(group.cohortIds));

  return (
    <form
      className="form"
      style={{ marginTop: 16 }}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        void onSave({
          name: String(fd.get('name')),
          description: String(fd.get('description') ?? ''),
          visibility,
          cohortIds: visibility === 'cohorts' ? [...selected] : [],
        });
      }}
    >
      <label className="field">
        <span>Nome</span>
        <input className="input" name="name" defaultValue={group.name} required />
      </label>
      <label className="field">
        <span>Descrição</span>
        <input className="input" name="description" defaultValue={group.description} maxLength={500} />
      </label>
      <label className="field">
        <span>Quem participa</span>
        <select className="select" value={visibility} onChange={(e) => setVisibility(e.target.value as CommunityVisibility)}>
          <option value="all">Todos os membros</option>
          <option value="cohorts">Só alunos de turmas escolhidas</option>
        </select>
      </label>
      {visibility === 'cohorts' &&
        (cohorts.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>
            Você ainda não tem turmas. <Link href="/admin/turmas">Criar uma turma</Link>
          </p>
        ) : (
          <ul className="check-list" style={{ margin: 0 }}>
            {cohorts.map((c) => (
              <li key={c.id}>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={selected.has(c.id)}
                    onChange={() =>
                      setSelected((s) => {
                        const n = new Set(s);
                        if (n.has(c.id)) n.delete(c.id);
                        else n.add(c.id);
                        return n;
                      })
                    }
                  />
                  <span>
                    {c.name}
                    <small className="muted">
                      {c.memberCount} {c.memberCount === 1 ? 'aluno' : 'alunos'}
                    </small>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        ))}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
        <button className="btn" disabled={busy}>
          {busy ? 'Salvando…' : 'Salvar grupo'}
        </button>
        <button type="button" className="link-btn danger" onClick={() => void onDelete()}>
          Excluir grupo
        </button>
      </div>
    </form>
  );
}
