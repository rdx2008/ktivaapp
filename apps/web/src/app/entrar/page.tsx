import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/AuthForm';
import { TenantHeader } from '@/components/TenantHeader';
import { requireTenant } from '@/lib/guards';
import { getMe } from '@/lib/server-api';

export const metadata = { title: 'Entrar' };

export default async function LoginPage() {
  const { tenant, screen } = await requireTenant();
  if (!tenant) return screen;
  if (await getMe()) redirect('/');
  return (
    <>
      <TenantHeader tenant={tenant} me={null} />
      <main className="auth-wrap">
        <AuthForm mode="login" tenantName={tenant.name} />
      </main>
    </>
  );
}
