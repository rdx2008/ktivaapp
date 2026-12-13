import { AdminNav } from '@/components/AdminNav';
import { TenantHeader } from '@/components/TenantHeader';
import { ThemeEditor } from '@/components/ThemeEditor';
import { requireStaff } from '@/lib/guards';

export const metadata = { title: 'Personalizar marca' };

export default async function BrandPage() {
  const g = await requireStaff();
  if (g.screen) return g.screen;
  return (
    <>
      <TenantHeader tenant={g.tenant} me={g.me} />
      <main className="container">
        <AdminNav active="marca" />
        <ThemeEditor tenant={g.tenant} />
      </main>
    </>
  );
}
