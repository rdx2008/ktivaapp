'use client';

import { useState } from 'react';
import type { PlatformOverview, PlatformTenantItem } from '@plataforma/shared';
import { CreateTenantForm } from '@/components/CreateTenantForm';
import { clientApi } from '@/lib/client-api';

const date = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
const n = (v: number) => v.toLocaleString('pt-BR');

export function PlatformAdmin({ initial, platformDomain }: { initial: PlatformOverview; platformDomain: string }) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);

  async function run(path: string, body: unknown) {
    setBusy(true);
    setError(null);
    const r = await clientApi<PlatformOverview>(path, { method: 'PUT', body });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setData(r.data);
  }

  async function refresh() {
    const r = await clientApi<PlatformOverview>('/platform/admin/overview');
    if (r.ok) setData(r.data);
  }

  async function supportLogin(t: PlatformTenantItem) {
    setBusy(true);
    setError(null);
    const r = await clientApi<{ url: string }>(`/platform/admin/tenants/${t.id}/support-login`, { method: 'POST' });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    window.open(r.data.url, '_blank', 'noopener');
  }

  async function logout() {
    await clientApi('/platform/admin/logout', { method: 'POST' });
    window.location.reload();
  }

  const active = data.tenants.filter((t) => !t.suspended).length;
  const members = data.tenants.reduce((s, t) => s + t.memberCount, 0);

  return (
    <section style={{ padding: '24px 0 72px' }}>
      <div className="section-head">
        <div>
          <h1 style={{ margin: 0 }}>Painel da plataforma</h1>
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            {data.adminEmail}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn" onClick={() => setCreating((v) => !v)}>
            {creating ? 'Fechar' : '+ Novo cliente'}
          </button>
          <button className="btn btn-ghost" onClick={logout}>
            Sair
          </button>
        </div>
      </div>

      {error && (
        <div className="alert" role="alert" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}

      <div className="stat-row">
        <div className="card stat">
          <strong>{n(data.tenants.length)}</strong>
          <span className="muted small">clientes ({n(active)} ativos)</span>
        </div>
        <div className="card stat">
          <strong>{n(members)}</strong>
          <span className="muted small">alunos no total</span>
        </div>
        <div className="card stat">
          <strong>{data.settings.signupOpen ? 'Aberto' : 'Fechado'}</strong>
          <span className="muted small">cadastro público de novas plataformas</span>
          <button className="link-btn" disabled={busy} onClick={() => void run('/platform/admin/settings', { signupOpen: !data.settings.signupOpen })}>
            {data.settings.signupOpen ? 'Fechar cadastro' : 'Abrir cadastro'}
          </button>
        </div>
      </div>

      {creating && (
        <div style={{ maxWidth: 520, marginBottom: 20 }}>
          <CreateTenantForm platformDomain={platformDomain} onCreated={() => void refresh()} />
        </div>
      )}

      <div className="card">
        <h2 className="card-title">Clientes</h2>
        {data.tenants.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>
            Nenhum cliente ainda.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Dono</th>
                  <th className="num">Alunos</th>
                  <th className="num">Cursos</th>
                  <th className="num">Posts</th>
                  <th>Criado em</th>
                  <th>Situação</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.tenants.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <strong>{t.name}</strong>
                      <a className="muted small cell-sub" href={t.url} target="_blank" rel="noopener noreferrer">
                        {t.url.replace(/^https?:\/\//, '')}
                      </a>
                    </td>
                    <td>
                      {t.owner ? (
                        <>
                          {t.owner.name}
                          <span className="muted small cell-sub">{t.owner.email}</span>
                        </>
                      ) : (
                        <span className="muted">sem dono</span>
                      )}
                    </td>
                    <td className="num">{n(t.memberCount)}</td>
                    <td className="num">{n(t.courseCount)}</td>
                    <td className="num">{n(t.postCount)}</td>
                    <td>{date(t.createdAt)}</td>
                    <td>
                      <span className={t.suspended ? 'badge badge-warn' : 'badge badge-ok'}>{t.suspended ? 'Suspenso' : 'Ativo'}</span>
                    </td>
                    <td className="row-actions">
                      {!t.suspended && (
                        <button className="link-btn" disabled={busy} onClick={() => void supportLogin(t)}>
                          Entrar como dono
                        </button>
                      )}
                      <button
                        className="link-btn"
                        disabled={busy}
                        onClick={() => {
                          if (t.suspended || window.confirm(`Suspender ${t.name}? O site sai do ar e ninguém consegue entrar até você reativar.`)) {
                            void run(`/platform/admin/tenants/${t.id}/suspended`, { suspended: !t.suspended });
                          }
                        }}
                      >
                        {t.suspended ? 'Reativar' : 'Suspender'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
