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
              <span className="muted">Olá, {me.name.split(' ')[0]}</span>
              {canManage && (
                <Link href="/admin/marca" className="btn btn-ghost">
                  Personalizar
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
