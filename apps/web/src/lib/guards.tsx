import { notFound, redirect } from 'next/navigation';
import type { ReactElement } from 'react';
import type { PublicTenant, PublicUser } from '@plataforma/shared';
import { StatusScreen } from '@/components/StatusScreen';
import { getMe, getTenantContext, type TenantContext } from './server-api';

type Guarded<T> = ({ screen?: never } & T) | ({ screen: ReactElement } & { [K in keyof T]?: never });

/**
 * Para páginas que só existem dentro de um cliente (entrar, cadastro, cursos…).
 * Retorna o tenant ou uma tela de status pronta para renderizar.
 */
export async function requireTenant(): Promise<Guarded<{ tenant: PublicTenant }>> {
  const ctx: TenantContext = await getTenantContext();
  if (ctx.tenant?.suspended) return { screen: <></> }; // o layout já mostra o aviso de suspensão
  if (ctx.tenant) return { tenant: ctx.tenant };
  if ('apiDown' in ctx) {
    return { screen: <StatusScreen title="Instabilidade" text="Não conseguimos falar com o servidor. Tente de novo em instantes." /> };
  }
  if (ctx.platform) {
    return { screen: <StatusScreen title="Página de cliente" text="Esta página existe no endereço de cada plataforma, não no domínio principal." /> };
  }
  notFound();
}

/** Páginas do painel: exige dono ou administrador. */
export async function requireStaff(): Promise<Guarded<{ tenant: PublicTenant; me: PublicUser }>> {
  const t = await requireTenant();
  if (t.screen) return t;
  const me = await getMe();
  if (!me) redirect('/entrar');
  if (me.role !== 'owner' && me.role !== 'admin') {
    return { screen: <StatusScreen title="Acesso restrito" text="Só administradores podem acessar o painel." /> };
  }
  return { tenant: t.tenant, me };
}
