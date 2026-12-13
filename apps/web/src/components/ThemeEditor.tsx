'use client';

import { useEffect, useState } from 'react';
import { fontFamilies, fontStylesheetUrl, themeToCssVars, type PublicTenant, type Theme } from '@plataforma/shared';
import { clientApi } from '@/lib/client-api';

const colorFields: { key: keyof Theme; label: string }[] = [
  { key: 'primary', label: 'Cor principal' },
  { key: 'primaryContrast', label: 'Texto sobre a cor principal' },
  { key: 'background', label: 'Fundo' },
  { key: 'surface', label: 'Cartões' },
  { key: 'text', label: 'Texto' },
  { key: 'mutedText', label: 'Texto secundário' },
];

export function ThemeEditor({ tenant }: { tenant: PublicTenant }) {
  const [theme, setTheme] = useState<Theme>(tenant.theme);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Pré-visualização ao vivo: aplica as variáveis no <body>.
  useEffect(() => {
    const vars = themeToCssVars(theme);
    for (const [k, v] of Object.entries(vars)) document.body.style.setProperty(k, v);
    const href = fontStylesheetUrl(theme.fontFamily);
    if (href && !document.querySelector(`link[href="${href}"]`)) {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = href;
      document.head.appendChild(l);
    }
  }, [theme]);

  const set = <K extends keyof Theme>(key: K, value: Theme[K]) => {
    setMsg(null);
    setTheme((t) => ({ ...t, [key]: value }));
  };

  async function save() {
    setBusy(true);
    const r = await clientApi<{ tenant: PublicTenant }>('/tenant/theme', { method: 'PATCH', body: theme });
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: 'Marca salva!' } : { ok: false, text: r.message });
  }

  return (
    <div className="editor">
      <div className="card form">
        <div>
          <h1 style={{ margin: 0, fontSize: '1.4rem' }}>Sua marca</h1>
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            Estas cores e fontes valem para toda a plataforma (e, no futuro, para o app).
          </p>
        </div>

        {colorFields.map(({ key, label }) => (
          <label key={key} className="field">
            <span>{label}</span>
            <div className="color-row">
              <input
                className="input"
                value={theme[key] as string}
                onChange={(e) => set(key, e.target.value as never)}
                maxLength={7}
              />
              <input
                type="color"
                aria-label={label}
                value={theme[key] as string}
                onChange={(e) => set(key, e.target.value.toUpperCase() as never)}
              />
            </div>
          </label>
        ))}

        <label className="field">
          <span>Fonte</span>
          <select
            className="select"
            value={theme.fontFamily}
            onChange={(e) => set('fontFamily', e.target.value as Theme['fontFamily'])}
          >
            {fontFamilies.map((f) => (
              <option key={f} value={f}>
                {f === 'System' ? 'Fonte do sistema' : f}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Arredondamento: {theme.radius}px</span>
          <input
            type="range"
            min={0}
            max={24}
            value={theme.radius}
            onChange={(e) => set('radius', Number(e.target.value))}
          />
        </label>

        <label className="field">
          <span>URL do logo (opcional)</span>
          <input
            className="input"
            placeholder="https://…/logo.png"
            value={theme.logoUrl ?? ''}
            onChange={(e) => set('logoUrl', e.target.value.trim() || null)}
          />
        </label>

        {msg && (
          <div className={`alert${msg.ok ? ' success' : ''}`} role="status">
            {msg.text}
          </div>
        )}
        <button className="btn btn-block" onClick={save} disabled={busy}>
          {busy ? 'Salvando…' : 'Salvar marca'}
        </button>
      </div>

      <div className="preview">
        <p className="eyebrow">Pré-visualização</p>
        <div className="card">
          <span className="eyebrow">Trilha em destaque</span>
          <h2 style={{ margin: '0 0 8px' }}>Bem-vindo à {tenant.name}</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            É assim que seus alunos vão ver botões, cartões e textos.
          </p>
          <div className="grid-3" style={{ margin: '20px 0' }}>
            {['Módulo 1', 'Módulo 2', 'Módulo 3'].map((m) => (
              <div key={m}>
                <div className="placeholder-thumb" />
                <strong>{m}</strong>
                <div className="muted small">8 aulas</div>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn" type="button">
              Continuar assistindo
            </button>
            <button className="btn btn-ghost" type="button">
              Comunidade
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
