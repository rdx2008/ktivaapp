import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/AuthForm';
import { TenantHeader } from '@/components/TenantHeader';
import { requireTenant } from '@/lib/guards';
import { getMe } from '@/lib/server-api';

export const metadata = { title: 'Criar conta' };

export default async function SignupPage() {
  const { tenant, screen } = await requireTenant();
  if (!tenant) return screen;
  if (await getMe()) redirect('/');
  return (
    <>
      <TenantHeader tenant={tenant} me={null} />
      <main className="auth-wrap">
        <AuthForm mode="signup" tenantName={tenant.name} />
      </main>
    </>
  );
}
