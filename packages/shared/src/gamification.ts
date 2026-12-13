import { z } from 'zod';
import type { UserRole } from './schemas';

/**
 * Gamificação: os pontos são calculados a partir do que o aluno fez de verdade
 * (aulas concluídas, posts, comentários, curtidas recebidas). Não há saldo guardado:
 * apagar um post ou desmarcar uma aula tira os pontos na hora.
 */
export interface ActivityStats {
  lessons: number;
  /** Cursos publicados em que o aluno concluiu todas as aulas. */
  courses: number;
  posts: number;
  comments: number;
  /** Curtidas de outras pessoas nos posts do aluno. */
  likesReceived: number;
}

export const emptyStats = (): ActivityStats => ({ lessons: 0, courses: 0, posts: 0, comments: 0, likesReceived: 0 });

export const POINTS: Record<keyof ActivityStats, number> = {
  lessons: 10,
  courses: 50,
  posts: 5,
  comments: 2,
  likesReceived: 1,
};

export const POINT_LABELS: Record<keyof ActivityStats, string> = {
  lessons: 'Aula concluída',
  courses: 'Curso concluído',
  posts: 'Post na comunidade',
  comments: 'Comentário',
  likesReceived: 'Curtida recebida',
};

export function computePoints(s: ActivityStats): number {
  return (Object.keys(POINTS) as (keyof ActivityStats)[]).reduce((sum, k) => sum + s[k] * POINTS[k], 0);
}

export const LEVELS: { name: string; min: number }[] = [
  { name: 'Iniciante', min: 0 },
  { name: 'Aprendiz', min: 50 },
  { name: 'Participante', min: 150 },
  { name: 'Engajado', min: 300 },
  { name: 'Dedicado', min: 500 },
  { name: 'Destaque', min: 800 },
  { name: 'Referência', min: 1200 },
  { name: 'Especialista', min: 1700 },
  { name: 'Mestre', min: 2300 },
  { name: 'Lenda', min: 3000 },
];

export interface LevelInfo {
  /** Começa em 1. */
  number: number;
  name: string;
  /** Pontos em que o nível atual começa. */
  min: number;
  /** Pontos do próximo nível; null no último. */
  nextMin: number | null;
  nextName: string | null;
  /** 0 a 100, avanço dentro do nível atual. */
  progressPercent: number;
}

export function levelFor(points: number): LevelInfo {
  let i = 0;
  while (i + 1 < LEVELS.length && points >= LEVELS[i + 1].min) i++;
  const cur = LEVELS[i];
  const next = LEVELS[i + 1] ?? null;
  return {
    number: i + 1,
    name: cur.name,
    min: cur.min,
    nextMin: next?.min ?? null,
    nextName: next?.name ?? null,
    progressPercent: next ? Math.min(100, Math.floor(((points - cur.min) / (next.min - cur.min)) * 100)) : 100,
  };
}

export const ACHIEVEMENTS: { id: string; name: string; description: string; metric: keyof ActivityStats; target: number }[] = [
  { id: 'primeira-aula', name: 'Primeiro passo', description: 'Conclua sua primeira aula', metric: 'lessons', target: 1 },
  { id: 'dez-aulas', name: 'Ritmo de estudo', description: 'Conclua 10 aulas', metric: 'lessons', target: 10 },
  { id: 'cinquenta-aulas', name: 'Maratonista', description: 'Conclua 50 aulas', metric: 'lessons', target: 50 },
  { id: 'primeiro-curso', name: 'Formado', description: 'Conclua um curso inteiro', metric: 'courses', target: 1 },
  { id: 'tres-cursos', name: 'Colecionador', description: 'Conclua 3 cursos', metric: 'courses', target: 3 },
  { id: 'primeiro-post', name: 'Quebrou o gelo', description: 'Publique seu primeiro post', metric: 'posts', target: 1 },
  { id: 'dez-posts', name: 'Voz ativa', description: 'Publique 10 posts', metric: 'posts', target: 10 },
  { id: 'dez-comentarios', name: 'Bom de conversa', description: 'Escreva 10 comentários', metric: 'comments', target: 10 },
  { id: 'dez-curtidas', name: 'Bem recebido', description: 'Receba 10 curtidas', metric: 'likesReceived', target: 10 },
  { id: 'cinquenta-curtidas', name: 'Querido da turma', description: 'Receba 50 curtidas', metric: 'likesReceived', target: 50 },
];

export interface AchievementStatus {
  id: string;
  name: string;
  description: string;
  unlocked: boolean;
  current: number;
  target: number;
}

export function achievementsFor(s: ActivityStats): AchievementStatus[] {
  return ACHIEVEMENTS.map((a) => ({
    id: a.id,
    name: a.name,
    description: a.description,
    target: a.target,
    current: Math.min(s[a.metric], a.target),
    unlocked: s[a.metric] >= a.target,
  }));
}

export const leaderboardQuerySchema = z.object({
  /** all = desde sempre; 30d = últimos 30 dias. */
  period: z.enum(['all', '30d']).default('all'),
});
export type LeaderboardQuery = z.infer<typeof leaderboardQuerySchema>;

export interface GamificationSummary {
  points: number;
  level: LevelInfo;
  stats: ActivityStats;
  achievements: AchievementStatus[];
}

export interface LeaderboardEntry {
  position: number;
  user: { id: string; name: string; role: UserRole };
  points: number;
  levelNumber: number;
  levelName: string;
  isMe: boolean;
}

export interface LeaderboardResponse {
  period: LeaderboardQuery['period'];
  /** Só alunos: a equipe (dono e administradores) não entra no ranking. */
  entries: LeaderboardEntry[];
  /** Posição de quem está vendo, mesmo fora do topo; null para a equipe ou quem não tem pontos. */
  me: LeaderboardEntry | null;
}
