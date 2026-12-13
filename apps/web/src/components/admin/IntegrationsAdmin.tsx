'use client';

import { useState, type FormEvent } from 'react';
import { PROVIDER_LABELS, type IntegrationInfo, type IntegrationsResponse, type WebhookResult } from '@plataforma/shared';
import { clientApi } from '@/lib/client-api';

type Option = { id: string; name: string };

const HELP: Record<IntegrationInfo['provider'], { where: string; secretLabel: string; secretHelp: string; events: string }> = {
  hotmart: {
    where: 'Na Hotmart: Ferramentas → Webhook (API e notificações) → Cadastrar webhook, versão 2.0.0.',
    secretLabel: 'Hottok',
    secretHelp: 'Código de verificação que a Hotmart mostra na tela de webhooks.',
    events: 'Marque: Compra aprovada, Compra completa, Compra reembolsada e Chargeback.',
  },
  kiwify: {
    where: 'Na Kiwify: Apps → Webhooks → Criar webhook.',
    secretLabel: 'Token',
    secretHelp: 'Token que a Kiwify mostra ao criar o webhook. Ele assina cada aviso.',
    events: 'Marque: Compra aprovada, Assinatura renovada, Reembolso e Chargeback.',
  },
};

const RESULT: Record<WebhookResult, { label: string; cls: string }> = {
  granted: { label: 'Liberado', cls: 'badge badge-ok' },
  pending: { label: 'Aguardando cadastro', cls: 'badge badge-warn' },
  revoked: { label: 'Removido', cls: 'badge' },
  ignored: { label: 'Ignorado', cls: 'badge' },
};

const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function IntegrationsAdmin({ initial, courses, cohorts }: { initial: IntegrationsResponse; courses: Option[]; cohorts: Option[] }) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(path: string, method: string, body?: unknown): Promise<boolean> {
    setBusy(true);
    setError(null);
    const r = await clientApi<IntegrationsResponse>(path, { method, body });
    setBusy(false);
    if (!r.ok) {
      setError(r.message);
      return false;
    }
    setData(r.data);
    return true;
  }

  return (
    <section style={{ padding: '8px 0 72px' }}>
      <div className="section-head">
        <div>
          <h1 style={{ margin: 0 }}>Integrações</h1>
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            Quando uma venda é aprovada na Hotmart ou na Kiwify, o aluno ganha acesso sozinho. Reembolso e chargeback removem o acesso.
          </p>
        </div>
      </div>

      {error && (
        <div className="alert" role="alert" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}

      <div className="stack">
        {data.integrations.map((i) => (
          <IntegrationCard key={i.provider} info={i} courses={courses} cohorts={cohorts} busy={busy} run={run} />
        ))}

        <div className="card">
          <h2 className="card-title">Últimos avisos recebidos</h2>
          {data.events.length === 0 ? (
            <p className="muted small" style={{ margin: 0 }}>
              Nenhum aviso chegou ainda. Use o botão de teste da Hotmart ou da Kiwify para conferir.
            </p>
          ) : (
            <ul className="event-list">
              {data.events.map((e) => (
                <li key={e.id}>
                  <span className="muted small">{when(e.createdAt)}</span>
                  <span>
                    <strong>{PROVIDER_LABELS[e.provider]}</strong> · {e.eventType}
                    <span className="muted small event-detail">
                      {[e.email, e.externalProductId && `produto ${e.externalProductId}`, e.message].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className={RESULT[e.result]?.cls ?? 'badge'}>{RESULT[e.result]?.label ?? e.result}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

function IntegrationCard({
  info,
  courses,
  cohorts,
  busy,
  run,
}: {
  info: IntegrationInfo;
  courses: Option[];
  cohorts: Option[];
  busy: boolean;
  run: (path: string, method: string, body?: unknown) => Promise<boolean>;
}) {
  const help = HELP[info.provider];
  const base = `/admin/integrations/${info.provider}`;
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(info.webhookUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* sem permissão de área de transferência: o campo continua selecionável */
    }
  }

  async function saveSecret(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const secret = String(new FormData(form).get('secret') ?? '').trim();
    if (secret && (await run(base, 'PUT', { secret }))) form.reset();
  }

  async function addProduct(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const [type, id] = String(fd.get('target') ?? '').split(':');
    const body = { externalProductId: String(fd.get('externalProductId') ?? ''), ...(type === 'course' ? { courseId: id } : { cohortId: id }) };
    if (await run(`${base}/products`, 'POST', body)) form.reset();
  }

  return (
    <div className="card">
      <h2 className="card-title">
        {PROVIDER_LABELS[info.provider]}{' '}
        <span className={info.hasSecret ? 'badge badge-ok' : 'badge badge-warn'}>{info.hasSecret ? 'Verificação ativa' : `Sem ${help.secretLabel.toLowerCase()}`}</span>
      </h2>

      <div className="field">
        <span>1. Endereço do webhook</span>
        <div className="inline-form" style={{ margin: 0 }}>
          <input className="input" readOnly value={info.webhookUrl} onFocus={(e) => e.currentTarget.select()} style={{ flex: 1 }} aria-label="Endereço do webhook" />
          <button type="button" className="btn btn-ghost" onClick={copy}>
            {copied ? 'Copiado' : 'Copiar'}
          </button>
        </div>
        <span className="muted small">
          {help.where} {help.events}{' '}
          <button
            type="button"
            className="link-btn"
            disabled={busy}
            onClick={() => {
              if (window.confirm('Gerar um endereço novo? O endereço atual para de funcionar na hora.')) void run(`${base}/rotate-key`, 'POST');
            }}
          >
            Gerar endereço novo
          </button>
        </span>
      </div>

      <form className="field" onSubmit={saveSecret} style={{ marginTop: 16 }}>
        <span>
          2. {help.secretLabel} {info.hasSecret && <span className="muted small">(já cadastrado; preencha só para trocar)</span>}
        </span>
        <div className="inline-form" style={{ margin: 0 }}>
          <input className="input" name="secret" type="password" autoComplete="off" placeholder={info.hasSecret ? '••••••••' : `Cole o ${help.secretLabel.toLowerCase()}`} style={{ flex: 1 }} />
          <button className="btn" disabled={busy}>
            Salvar
          </button>
          {info.hasSecret && (
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void run(base, 'PUT', { secret: null })}>
              Apagar
            </button>
          )}
        </div>
        <span className="muted small">
          {help.secretHelp} {!info.hasSecret && 'Sem ele, qualquer pessoa que descubra o endereço acima consegue liberar acesso.'}
        </span>
      </form>

      <div className="field" style={{ marginTop: 16 }}>
        <span>3. O que cada produto libera</span>
        {info.products.length > 0 && (
          <ul className="event-list">
            {info.products.map((p) => (
              <li key={p.id}>
                <span className="muted small">Produto</span>
                <span>
                  <strong>{p.externalProductId}</strong> → {p.target.type === 'course' ? 'Curso' : 'Turma'}: {p.target.name}
                </span>
                <button type="button" className="link-btn" disabled={busy} onClick={() => void run(`/admin/integration-products/${p.id}`, 'DELETE')}>
                  Remover
                </button>
              </li>
            ))}
          </ul>
        )}
        {courses.length + cohorts.length === 0 ? (
          <span className="muted small">Crie um curso ou uma turma antes de vincular um produto.</span>
        ) : (
          <form className="inline-form" onSubmit={addProduct} style={{ margin: 0 }}>
            <input className="input" name="externalProductId" required placeholder="ID do produto" style={{ flex: 1, minWidth: 140 }} aria-label="ID do produto" />
            <select className="select" name="target" required defaultValue="" style={{ flex: 2, minWidth: 180 }} aria-label="Curso ou turma liberado">
              <option value="" disabled>
                Libera…
              </option>
              {cohorts.length > 0 && (
                <optgroup label="Turmas">
                  {cohorts.map((c) => (
                    <option key={c.id} value={`cohort:${c.id}`}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {courses.length > 0 && (
                <optgroup label="Cursos">
                  {courses.map((c) => (
                    <option key={c.id} value={`course:${c.id}`}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <button className="btn" disabled={busy}>
              Vincular
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
