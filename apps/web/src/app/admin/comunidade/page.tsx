import type { CohortSummary, CommunityGroupAdmin } from '@plataforma/shared';
import { AdminNav } from '@/components/AdminNav';
import { CommunityAdmin } from '@/components/admin/CommunityAdmin';
import { TenantHeader } from '@/components/TenantHeader';
import { requireStaff } from '@/lib/guards';
import { serverApi } from '@/lib/server-api';

export const metadata = { title: 'Grupos da comunidade' };

export default async function AdminCommunityPage() {
  const g = await requireStaff();
  if (g.screen) return g.screen;
  const [groups, cohorts] = await Promise.all([
    serverApi<{ groups: CommunityGroupAdmin[] }>('/admin/community/groups'),
    serverApi<{ cohorts: CohortSummary[] }>('/admin/cohorts'),
  ]);
  return (
    <>
      <TenantHeader tenant={g.tenant} me={g.me} />
      <main className="container">
        <AdminNav active="comunidade" />
        <CommunityAdmin initial={groups.data?.groups ?? []} cohorts={cohorts.data?.cohorts ?? []} />
      </main>
    </>
  );
}
