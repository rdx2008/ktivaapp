import { z } from 'zod';

const name = z.string().trim().min(2, 'Use pelo menos 2 caracteres').max(120, 'Use no máximo 120 caracteres');

export const createCohortSchema = z.object({
  name,
  description: z.string().trim().max(2000).default(''),
});
export type CreateCohortInput = z.infer<typeof createCohortSchema>;

export const updateCohortSchema = z.object({ name, description: z.string().trim().max(2000) }).partial();
export type UpdateCohortInput = z.infer<typeof updateCohortSchema>;

/** Lista completa dos cursos liberados pela turma (substitui a anterior). */
export const setCohortCoursesSchema = z.object({ courseIds: z.array(z.uuid()).max(500) });
export type SetCohortCoursesInput = z.infer<typeof setCohortCoursesSchema>;

export interface CohortSummary {
  id: string;
  name: string;
  description: string;
  memberCount: number;
  courseCount: number;
}

export interface CohortMemberItem {
  id: string;
  user: { id: string; name: string; email: string };
  createdAt: string;
}

export interface CohortDetail {
  id: string;
  name: string;
  description: string;
  courseIds: string[];
  members: CohortMemberItem[];
}
