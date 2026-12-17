import { z } from 'zod';

export const insightsQuerySchema = z.object({ courseId: z.uuid().optional() });
export type InsightsQuery = z.infer<typeof insightsQuerySchema>;

export interface LessonRetention {
  id: string;
  title: string;
  /** Posição na ordem do curso, começando em 1. */
  order: number;
  /** Alunos que concluíram esta aula. */
  completed: number;
  durationSeconds: number | null;
}

export interface CourseRetention {
  id: string;
  title: string;
  /** Alunos que abriram pelo menos uma aula do curso. */
  started: number;
  lessons: LessonRetention[];
  /** Aula em que mais gente desiste em relação à anterior; null se não há queda. */
  biggestDrop: { order: number; title: string; lost: number; percent: number; durationSeconds: number | null; avgOtherSeconds: number | null } | null;
}

export interface ColdStudent {
  id: string;
  name: string;
  email: string;
  daysAway: number;
  lastLessonTitle: string | null;
  neverPosted: boolean;
}

export interface InsightsResponse {
  courses: { id: string; title: string }[];
  course: CourseRetention | null;
  members: number;
  activeLast7Days: number;
  /** Alunos sem atividade há 7 dias ou mais, do mais recente para o mais antigo. */
  cold: ColdStudent[];
  /** Um item por dia, do mais antigo para hoje (84 dias). */
  activity: { date: string; count: number }[];
}
