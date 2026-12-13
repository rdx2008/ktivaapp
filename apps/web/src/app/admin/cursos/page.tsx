import type { CourseAdminSummary } from '@plataforma/shared';
import { AdminNav } from '@/components/AdminNav';
import { CourseAdminList } from '@/components/admin/CourseAdminList';
import { TenantHeader } from '@/components/TenantHeader';
import { requireStaff } from '@/lib/guards';
import { serverApi } from '@/lib/server-api';

export const metadata = { title: 'Cursos' };

export default async function AdminCoursesPage() {
  const g = await requireStaff();
  if (g.screen) return g.screen;
  const r = await serverApi<{ courses: CourseAdminSummary[] }>('/admin/courses');
  return (
    <>
      <TenantHeader tenant={g.tenant} me={g.me} />
      <main className="container">
        <AdminNav active="cursos" />
        <CourseAdminList initial={r.data?.courses ?? []} />
      </main>
    </>
  );
}
