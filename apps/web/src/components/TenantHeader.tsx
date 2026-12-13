import Link from 'next/link';
import type { PublicTenant, PublicUser } from '@plataforma/shared';
import { LogoutButton } from './LogoutButton';

export function TenantHeader({ tenant, me }: { tenant: PublicTenant; me: PublicUser | null }) {
  const canManage = me?.role === 'owner' || me?.role === 'admin';
  return (
    <header className="topbar">
      <div className="container">
        <Link href="/" className="brand">
          {tenant.theme.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={tenant.theme.logoUrl} alt={tenant.name} />
          ) : (
            <span className="brand-mark" aria-hidden>
              {tenant.name.trim().charAt(0).toUpperCase()}
            </span>
          )}
          <span>{tenant.name}</span>
        </Link>
        <nav className="nav">
          {me ? (
            <>
              <Link href="/" className="nav-link">
                Cursos
              </Link>
              <Link href="/comunidade" className="nav-link">
                Comunidade
              </Link>
              <Link href="/ranking" className="nav-link">
                Ranking
              </Link>
              <span className="muted nav-hello">Olá, {me.name.split(' ')[0]}</span>
              {canManage && (
                <Link href="/admin/cursos" className="btn btn-ghost">
                  Painel
                </Link>
              )}
              <LogoutButton />
            </>
          ) : (
            <>
              <Link href="/entrar" className="btn btn-ghost">
                Entrar
              </Link>
              <Link href="/cadastro" className="btn">
                Criar conta
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
