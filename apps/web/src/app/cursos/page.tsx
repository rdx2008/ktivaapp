import type { CatalogResponse } from '@plataforma/shared';
import { Showcase } from '@/components/courses/Showcase';
import { TenantHeader } from '@/components/TenantHeader';
import { requireTenant } from '@/lib/guards';
import { getMe, serverApi } from '@/lib/server-api';

export const metadata = { title: 'Cursos' };

/** Todos os cursos do cliente: os que o aluno já tem e os que pode conhecer. */
export default async function CoursesPage() {
  const t = await requireTenant();
  if (t.screen) return t.screen;
  const [me, res] = await Promise.all([getMe(), serverApi<CatalogResponse>('/courses')]);
  const catalog: CatalogResponse = res.data ?? { continueWatching: [], courses: [] };
  return (
    <>
      <TenantHeader tenant={t.tenant} me={me} />
      <main className="container">
        <h1 className="page-title">Cursos</h1>
        <Showcase catalog={catalog} me={me} isStaff={me?.role === 'owner' || me?.role === 'admin'} />
      </main>
    </>
  );
}
