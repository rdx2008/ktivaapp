'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { clientApi } from '@/lib/client-api';

export function AuthForm({ mode, tenantName }: { mode: 'login' | 'signup'; tenantName: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isLogin = mode === 'login';

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const body = Object.fromEntries(new FormData(e.currentTarget));
    const r = await clientApi(isLogin ? '/auth/login' : '/auth/signup', { method: 'POST', body });
    if (!r.ok) {
      setError(r.message);
      setBusy(false);
      return;
    }
    window.location.href = '/';
  }

  return (
    <div className="card">
      <h1>{isLogin ? 'Entrar' : 'Criar sua conta'}</h1>
      <p className="muted small" style={{ marginTop: 0, marginBottom: 20 }}>
        {isLogin ? `Acesse sua conta em ${tenantName}.` : `Faça parte de ${tenantName}.`}
      </p>
      <form className="form" onSubmit={onSubmit} noValidate>
        {!isLogin && (
          <label className="field">
            <span>Nome</span>
            <input className="input" name="name" autoComplete="name" required />
          </label>
        )}
        <label className="field">
          <span>E-mail</span>
          <input className="input" name="email" type="email" autoComplete="email" required />
        </label>
        <label className="field">
          <span>Senha</span>
          <input
            className="input"
            name="password"
            type="password"
            autoComplete={isLogin ? 'current-password' : 'new-password'}
            minLength={isLogin ? undefined : 8}
            required
          />
        </label>
        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
        <button className="btn btn-block" disabled={busy}>
          {busy ? 'Aguarde…' : isLogin ? 'Entrar' : 'Criar conta'}
        </button>
      </form>
      <p className="muted small" style={{ marginBottom: 0, textAlign: 'center' }}>
        {isLogin ? (
          <>
            Ainda não tem conta? <Link href="/cadastro">Criar conta</Link>
          </>
        ) : (
          <>
            Já tem conta? <Link href="/entrar">Entrar</Link>
          </>
        )}
      </p>
    </div>
  );
}
