'use client';

import { useState, type FormEvent } from 'react';
import { clientApi } from '@/lib/client-api';

function slugify(s: string) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

interface Created {
  tenant: { name: string };
  url: string;
  loginUrl: string;
}

export function CreateTenantForm({ platformDomain, onCreated }: { platformDomain: string; onCreated?: () => void }) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    const r = await clientApi<Created>('/platform/tenants', {
      method: 'POST',
      body: {
        platformName: name,
        slug,
        ownerName: fd.get('ownerName'),
        email: fd.get('email'),
        password: fd.get('password'),
      },
    });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setCreated(r.data);
    onCreated?.();
  }

  if (created) {
    return (
      <div className="card">
        <div className="alert success" style={{ marginBottom: 16 }}>
          Plataforma <strong>{created.tenant.name}</strong> criada!
        </div>
        <p className="muted" style={{ marginTop: 0 }}>
          Seu endereço é <strong>{created.url.replace(/^https?:\/\//, '')}</strong>. Entre com o e-mail e a senha
          que você acabou de cadastrar.
        </p>
        <a className="btn btn-block" href={created.loginUrl}>
          Acessar minha plataforma
        </a>
      </div>
    );
  }

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Crie sua plataforma</h2>
      <form className="form" onSubmit={onSubmit} noValidate>
        <label className="field">
          <span>Nome da plataforma</span>
          <input
            className="input"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!slugTouched) setSlug(slugify(e.target.value));
            }}
            placeholder="Ex.: Mentoria Elite"
            required
          />
        </label>
        <label className="field">
          <span>Endereço</span>
          <div className="input-group">
            <input
              className="input"
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(slugify(e.target.value));
              }}
              placeholder="mentoria-elite"
              required
            />
            <span className="suffix">.{platformDomain}</span>
          </div>
        </label>
        <label className="field">
          <span>Seu nome</span>
          <input className="input" name="ownerName" autoComplete="name" required />
        </label>
        <label className="field">
          <span>E-mail</span>
          <input className="input" name="email" type="email" autoComplete="email" required />
        </label>
        <label className="field">
          <span>Senha</span>
          <input className="input" name="password" type="password" autoComplete="new-password" minLength={8} required />
        </label>
        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
        <button className="btn btn-block" disabled={busy}>
          {busy ? 'Criando…' : 'Criar plataforma grátis'}
        </button>
      </form>
    </div>
  );
}
