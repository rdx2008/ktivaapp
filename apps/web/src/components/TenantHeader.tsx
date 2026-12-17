import Link from 'next/link';
import type { GamificationSummary, PublicTenant, PublicUser } from '@plataforma/shared';
import { serverApi } from '@/lib/server-api';
import { LogoutButton } from './LogoutButton';
import { RailNav } from './RailNav';

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

function Brand({ tenant }: { tenant: PublicTenant }) {
  return tenant.theme.logoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={tenant.theme.logoUrl} alt={tenant.name} />
  ) : (
    <span className="brand-mark" aria-hidden>
      {tenant.name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/**
 * Navegação do site do cliente.
 * Logado: menu lateral (no celular vira a barra de baixo, como num app).
 * Visitante: barra simples no topo com Entrar e Criar conta.
 */
export async function TenantHeader({ tenant, me }: { tenant: PublicTenant; me: PublicUser | null }) {
  if (!me) {
    return (
      <header className="topbar">
        <div className="container">
          <Link href="/" className="brand">
            <Brand tenant={tenant} />
            <span>{tenant.name}</span>
          </Link>
          <nav className="nav">
            <Link href="/entrar" className="btn btn-ghost">
              Entrar
            </Link>
            <Link href="/cadastro" className="btn">
              Criar conta
            </Link>
          </nav>
        </div>
      </header>
    );
  }

  const canManage = me.role === 'owner' || me.role === 'admin';
  const summary = (await serverApi<GamificationSummary>('/gamification/me').catch(() => null))?.data ?? null;
  // Anel de progresso até o próximo nível (circunferência de r=23 ≈ 144,5).
  const ring = ((summary?.level.progressPercent ?? 0) / 100) * 144.5;

  return (
    <>
      <header className="mobile-top">
        <Link href="/" className="brand">
          <Brand tenant={tenant} />
          <span>{tenant.name}</span>
        </Link>
        <LogoutButton />
      </header>
      <aside className="rail">
        <Link href="/" className="rail-brand" aria-label={tenant.name}>
          <Brand tenant={tenant} />
        </Link>
        <nav className="rail-nav" aria-label="Principal">
          <RailNav canManage={canManage} />
        </nav>
        <div className="rail-foot">
          <Link
            href="/ranking"
            className="rail-me"
            title={summary ? `Nível ${summary.level.number}, ${summary.level.name}: ${summary.points} pontos` : me.name}
          >
            <svg viewBox="0 0 52 52" aria-hidden>
              <circle cx="26" cy="26" r="23" className="ring-bg" />
              <circle cx="26" cy="26" r="23" className="ring-fg" strokeDasharray={`${ring} 144.5`} />
            </svg>
            <b>{initials(me.name)}</b>
            {summary && <i>{summary.level.number}</i>}
          </Link>
          <LogoutButton />
        </div>
      </aside>
    </>
  );
}
