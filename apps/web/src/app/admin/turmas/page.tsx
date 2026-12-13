import type { CohortSummary } from '@plataforma/shared';
import { AdminNav } from '@/components/AdminNav';
import { CohortAdminList } from '@/components/admin/CohortAdminList';
import { TenantHeader } from '@/components/TenantHeader';
import { requireStaff } from '@/lib/guards';
import { serverApi } from '@/lib/server-api';

export const metadata = { title: 'Turmas' };

export default async function AdminCohortsPage() {
  const g = await requireStaff();
  if (g.screen) return g.screen;
  const r = await serverApi<{ cohorts: CohortSummary[] }>('/admin/cohorts');
  return (
    <>
      <TenantHeader tenant={g.tenant} me={g.me} />
      <main className="container">
        <AdminNav active="turmas" />
        <CohortAdminList cohorts={r.data?.cohorts ?? []} />
      </main>
    </>
  );
}
