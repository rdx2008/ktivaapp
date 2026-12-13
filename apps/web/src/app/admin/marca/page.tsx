import { redirect } from 'next/navigation';
import { StatusScreen } from '@/components/StatusScreen';
import { TenantHeader } from '@/components/TenantHeader';
import { ThemeEditor } from '@/components/ThemeEditor';
import { requireTenant } from '@/lib/guards';
import { getMe } from '@/lib/server-api';

export const metadata = { title: 'Personalizar marca' };

export default async function BrandPage() {
  const { tenant, screen } = await requireTenant();
  if (!tenant) return screen;
  const me = await getMe();
  if (!me) redirect('/entrar');
  if (me.role !== 'owner' && me.role !== 'admin') {
    return <StatusScreen title="Acesso restrito" text="Só administradores podem personalizar a plataforma." />;
  }
  return (
    <>
      <TenantHeader tenant={tenant} me={me} />
      <main className="container">
        <ThemeEditor tenant={tenant} />
      </main>
    </>
  );
}
