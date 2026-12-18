import { z } from 'zod';
import type { PostAuthor } from './community';

/** Momento: um ponto do vídeo da aula que um aluno marcou, com uma anotação para a turma. */
export const createMomentSchema = z.object({
  /** Segundo do vídeo, a partir do início. */
  seconds: z.number().int().min(0).max(24 * 60 * 60),
  body: z.string().trim().min(1, 'Escreva o que acontece neste momento').max(500, 'Use no máximo 500 caracteres'),
});
export type CreateMomentInput = z.infer<typeof createMomentSchema>;

/** Limite por aluno em cada aula, para a lista não virar bagunça. */
export const MAX_MOMENTS_PER_USER = 20;

export interface LessonMoment {
  id: string;
  seconds: number;
  body: string;
  author: PostAuthor;
  createdAt: string;
  canDelete: boolean;
}

/** 75 → "1:15"; 3725 → "1:02:05". */
export function formatTimestamp(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** Aceita "75", "1:15" ou "1:02:05". Devolve null se não for um tempo. */
export function parseTimestamp(text: string): number | null {
  const parts = text.trim().split(':');
  if (parts.length < 1 || parts.length > 3 || parts.some((p) => !/^\d{1,5}$/.test(p))) return null;
  if (parts.slice(1).some((p) => Number(p) > 59)) return null;
  return parts.reduce((total, p) => total * 60 + Number(p), 0);
}
