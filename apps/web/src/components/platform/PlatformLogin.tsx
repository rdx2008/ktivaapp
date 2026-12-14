'use client';

import { useState, type FormEvent } from 'react';
import { clientApi } from '@/lib/client-api';

export function PlatformLogin() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const r = await clientApi('/platform/admin/login', { method: 'POST', body: Object.fromEntries(new FormData(e.currentTarget)) });
    if (!r.ok) {
      setError(r.message);
      return setBusy(false);
    }
    window.location.reload();
  }

  return (
    <div className="card">
      <h1>Painel da plataforma</h1>
      <p className="muted small" style={{ marginTop: 0, marginBottom: 20 }}>
        Acesso do dono da plataforma. Clientes entram pelo endereço da própria plataforma.
      </p>
      <form className="form" onSubmit={onSubmit} noValidate>
        <label className="field">
          <span>E-mail</span>
          <input className="input" name="email" type="email" autoComplete="username" required />
        </label>
        <label className="field">
          <span>Senha</span>
          <input className="input" name="password" type="password" autoComplete="current-password" required />
        </label>
        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
        <button className="btn btn-block" disabled={busy}>
          {busy ? 'Aguarde…' : 'Entrar'}
        </button>
      </form>
    </div>
  );
}
