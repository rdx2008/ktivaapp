import { notFound } from 'next/navigation';
import type { CohortDetail, CourseAdminSummary } from '@plataforma/shared';
import { AdminNav } from '@/components/AdminNav';
import { CohortEditor } from '@/components/admin/CohortEditor';
import { TenantHeader } from '@/components/TenantHeader';
import { requireStaff } from '@/lib/guards';
import { serverApi } from '@/lib/server-api';

export const metadata = { title: 'Editar turma' };

export default async function EditCohortPage({ params }: { params: Promise<{ id: string }> }) {
  const g = await requireStaff();
  if (g.screen) return g.screen;
  const { id } = await params;
  const [c, courses] = await Promise.all([
    serverApi<{ cohort: CohortDetail }>(`/admin/cohorts/${encodeURIComponent(id)}`),
    serverApi<{ courses: CourseAdminSummary[] }>('/admin/courses'),
  ]);
  if (c.status !== 200 || !c.data) notFound();
  return (
    <>
      <TenantHeader tenant={g.tenant} me={g.me} />
      <main className="container">
        <AdminNav active="turmas" />
        <CohortEditor initial={c.data.cohort} courses={courses.data?.courses ?? []} />
      </main>
    </>
  );
}
