import type { CohortSummary, IntegrationsResponse } from '@plataforma/shared';
import { AdminNav } from '@/components/AdminNav';
import { IntegrationsAdmin } from '@/components/admin/IntegrationsAdmin';
import { TenantHeader } from '@/components/TenantHeader';
import { requireStaff } from '@/lib/guards';
import { serverApi } from '@/lib/server-api';

export const metadata = { title: 'Integrações' };

export default async function AdminIntegrationsPage() {
  const g = await requireStaff();
  if (g.screen) return g.screen;
  const [integrations, courses, cohorts] = await Promise.all([
    serverApi<IntegrationsResponse>('/admin/integrations'),
    serverApi<{ courses: { id: string; title: string }[] }>('/admin/courses'),
    serverApi<{ cohorts: CohortSummary[] }>('/admin/cohorts'),
  ]);
  return (
    <>
      <TenantHeader tenant={g.tenant} me={g.me} />
      <main className="container">
        <AdminNav active="integracoes" />
        {integrations.data ? (
          <IntegrationsAdmin
            initial={integrations.data}
            courses={(courses.data?.courses ?? []).map((c) => ({ id: c.id, name: c.title }))}
            cohorts={(cohorts.data?.cohorts ?? []).map((c) => ({ id: c.id, name: c.name }))}
          />
        ) : (
          <p className="card empty">Não foi possível carregar as integrações agora.</p>
        )}
      </main>
    </>
  );
}
