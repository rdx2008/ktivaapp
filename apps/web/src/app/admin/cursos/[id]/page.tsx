import { notFound } from 'next/navigation';
import type { CourseAdminDetail, EnrollmentItem } from '@plataforma/shared';
import { AdminNav } from '@/components/AdminNav';
import { CourseEditor } from '@/components/admin/CourseEditor';
import { TenantHeader } from '@/components/TenantHeader';
import { requireStaff } from '@/lib/guards';
import { serverApi } from '@/lib/server-api';

export const metadata = { title: 'Editar curso' };

export default async function EditCoursePage({ params }: { params: Promise<{ id: string }> }) {
  const g = await requireStaff();
  if (g.screen) return g.screen;
  const { id } = await params;
  const [c, e] = await Promise.all([
    serverApi<{ course: CourseAdminDetail }>(`/admin/courses/${encodeURIComponent(id)}`),
    serverApi<{ enrollments: EnrollmentItem[] }>(`/admin/courses/${encodeURIComponent(id)}/enrollments`),
  ]);
  if (c.status !== 200 || !c.data) notFound();
  return (
    <>
      <TenantHeader tenant={g.tenant} me={g.me} />
      <main className="container">
        <AdminNav active="cursos" />
        <CourseEditor initial={c.data.course} initialEnrollments={e.data?.enrollments ?? []} />
      </main>
    </>
  );
}
