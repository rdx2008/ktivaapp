import { notFound } from 'next/navigation';
import { StatusScreen } from '@/components/StatusScreen';
import { getTenantContext, type TenantContext } from './server-api';
import type { PublicTenant } from '@plataforma/shared';

/**
 * Para páginas que só existem dentro de um cliente (entrar, cadastro, admin…).
 * Retorna o tenant ou uma tela de status pronta para renderizar.
 */
export async function requireTenant(): Promise<{ tenant: PublicTenant; screen?: never } | { tenant?: never; screen: React.ReactElement }> {
  const ctx: TenantContext = await getTenantContext();
  if (ctx.tenant) return { tenant: ctx.tenant };
  if ('apiDown' in ctx) return { screen: <StatusScreen title="Instabilidade" text="Não conseguimos falar com o servidor. Tente de novo em instantes." /> };
  if (ctx.platform) return { screen: <StatusScreen title="Página de cliente" text="Esta página existe no endereço de cada plataforma, não no domínio principal." /> };
  notFound();
}
