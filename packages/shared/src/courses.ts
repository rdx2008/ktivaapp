import { z } from 'zod';

export const courseStatuses = ['draft', 'published'] as const;
export const courseAccesses = ['open', 'restricted'] as const;
export type CourseStatus = (typeof courseStatuses)[number];
export type CourseAccess = (typeof courseAccesses)[number];

const title = z.string().trim().min(2, 'Use pelo menos 2 caracteres').max(160, 'Use no máximo 160 caracteres');
const httpsUrl = z
  .url('URL inválida')
  .refine((u) => u.startsWith('https://'), 'Use um endereço https://');

/* ─────────── Entradas (admin) ─────────── */

export const createCourseSchema = z.object({
  title,
  description: z.string().trim().max(4000).default(''),
});
export type CreateCourseInput = z.infer<typeof createCourseSchema>;

export const updateCourseSchema = z
  .object({
    title,
    description: z.string().trim().max(4000),
    coverUrl: httpsUrl.nullable(),
    status: z.enum(courseStatuses),
    access: z.enum(courseAccesses),
  })
  .partial();
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;

export const createModuleSchema = z.object({ title });
export const updateModuleSchema = createModuleSchema.partial();
export type CreateModuleInput = z.infer<typeof createModuleSchema>;
export type UpdateModuleInput = z.infer<typeof updateModuleSchema>;

export const createLessonSchema = z.object({ title });
export type CreateLessonInput = z.infer<typeof createLessonSchema>;

export const updateLessonSchema = z
  .object({
    title,
    description: z.string().trim().max(20000),
    videoUrl: httpsUrl.nullable(),
    durationSeconds: z.number().int().min(0).max(24 * 60 * 60).nullable(),
    isFreePreview: z.boolean(),
  })
  .partial();
export type UpdateLessonInput = z.infer<typeof updateLessonSchema>;

/** Ordem completa de módulos e aulas de um curso (permite mover aula entre módulos). */
export const courseStructureSchema = z.object({
  modules: z.array(
    z.object({
      id: z.uuid(),
      lessonIds: z.array(z.uuid()),
    }),
  ),
});
export type CourseStructureInput = z.infer<typeof courseStructureSchema>;

export const reorderCoursesSchema = z.object({ courseIds: z.array(z.uuid()) });
export type ReorderCoursesInput = z.infer<typeof reorderCoursesSchema>;

export const enrollSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('E-mail inválido')),
});
export type EnrollInput = z.infer<typeof enrollSchema>;

export const lessonProgressSchema = z.object({ completed: z.boolean() });
export type LessonProgressInput = z.infer<typeof lessonProgressSchema>;

/* ─────────── Respostas ─────────── */

export interface LessonAdmin {
  id: string;
  title: string;
  description: string;
  videoUrl: string | null;
  durationSeconds: number | null;
  isFreePreview: boolean;
  position: number;
}

export interface ModuleAdmin {
  id: string;
  title: string;
  position: number;
  lessons: LessonAdmin[];
}

export interface CourseAdminSummary {
  id: string;
  title: string;
  description: string;
  coverUrl: string | null;
  status: CourseStatus;
  access: CourseAccess;
  position: number;
  moduleCount: number;
  lessonCount: number;
  enrollmentCount: number;
  updatedAt: string;
}

export interface CourseAdminDetail extends Omit<CourseAdminSummary, 'moduleCount' | 'lessonCount'> {
  modules: ModuleAdmin[];
}

export interface EnrollmentItem {
  id: string;
  user: { id: string; name: string; email: string };
  source: string;
  expiresAt: string | null;
  createdAt: string;
}

export interface CourseProgress {
  completed: number;
  total: number;
  /** 0–100 */
  percent: number;
}

export interface CourseCard {
  id: string;
  title: string;
  description: string;
  coverUrl: string | null;
  access: CourseAccess;
  hasAccess: boolean;
  lessonCount: number;
  progress: CourseProgress | null;
  /** Próxima aula a assistir (ou a primeira). */
  nextLessonId: string | null;
}

export interface LessonListItem {
  id: string;
  title: string;
  durationSeconds: number | null;
  isFreePreview: boolean;
  locked: boolean;
  completed: boolean;
}

export interface CourseDetail extends CourseCard {
  status: CourseStatus;
  modules: { id: string; title: string; lessons: LessonListItem[] }[];
}

export interface LessonDetail {
  id: string;
  title: string;
  description: string;
  videoUrl: string | null;
  durationSeconds: number | null;
  completed: boolean;
  moduleTitle: string;
  course: CourseDetail;
  prevLessonId: string | null;
  nextLessonId: string | null;
}

export interface ContinueItem {
  course: { id: string; title: string; coverUrl: string | null };
  lesson: { id: string; title: string };
  progress: CourseProgress;
}

export interface CatalogResponse {
  continueWatching: ContinueItem[];
  courses: CourseCard[];
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h) return `${h}h${String(m).padStart(2, '0')}`;
  if (m) return `${m}min`;
  return `${s}s`;
}
