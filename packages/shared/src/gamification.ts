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
  /** Respostas suas marcadas como a melhor na dúvida de outra pessoa. */
  bestAnswers: number;
}

export const emptyStats = (): ActivityStats => ({ lessons: 0, courses: 0, posts: 0, comments: 0, likesReceived: 0, bestAnswers: 0 });

export const POINTS: Record<keyof ActivityStats, number> = {
  lessons: 10,
  courses: 50,
  posts: 5,
  comments: 2,
  likesReceived: 1,
  bestAnswers: 15,
};

export const POINT_LABELS: Record<keyof ActivityStats, string> = {
  lessons: 'Aula concluída',
  courses: 'Curso concluído',
  posts: 'Post na comunidade',
  comments: 'Comentário',
  likesReceived: 'Reação recebida',
  bestAnswers: 'Melhor resposta a uma dúvida',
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
  /** all = desde sempre; 30d = últimos 30 dias; week = liga da semana (segunda a domingo). */
  period: z.enum(['all', '30d', 'week']).default('all'),
});

/**
 * Dias e semanas seguem o horário de Brasília (UTC-3, sem horário de verão).
 * Quando houver clientes em outros fusos, isto vira configuração do cliente.
 */
const TZ_OFFSET_MS = -3 * 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

/** Dia local no formato AAAA-MM-DD. */
export function dayKey(d: Date): string {
  return new Date(d.getTime() + TZ_OFFSET_MS).toISOString().slice(0, 10);
}

/** Instante (UTC) em que começa o dia local `key`. */
export function dayStart(key: string): Date {
  return new Date(Date.parse(`${key}T00:00:00.000Z`) - TZ_OFFSET_MS);
}

export function addDays(key: string, n: number): string {
  return new Date(Date.parse(`${key}T00:00:00.000Z`) + n * DAY).toISOString().slice(0, 10);
}

/** Segunda-feira da semana do dia `key`. */
export function weekStartKey(key: string): string {
  const dow = new Date(`${key}T00:00:00.000Z`).getUTCDay(); // 0 = domingo
  return addDays(key, -((dow + 6) % 7));
}

export const WEEKDAYS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'] as const;

export interface StreakInfo {
  /** Dias seguidos com atividade, contando hoje ou terminando ontem. */
  current: number;
  best: number;
  activeToday: boolean;
  /** A semana atual, de segunda a domingo. */
  week: { label: string; date: string; active: boolean; isToday: boolean; future: boolean }[];
}

/** `days` = conjunto de dias locais em que o aluno fez alguma coisa. */
export function streakFor(days: Set<string>, today: string): StreakInfo {
  const activeToday = days.has(today);
  let current = 0;
  for (let k = activeToday ? today : addDays(today, -1); days.has(k); k = addDays(k, -1)) current++;
  let best = 0;
  for (const k of days) {
    if (days.has(addDays(k, -1))) continue; // só conta a partir do primeiro dia de cada sequência
    let n = 0;
    for (let j = k; days.has(j); j = addDays(j, 1)) n++;
    if (n > best) best = n;
  }
  const monday = weekStartKey(today);
  const week = WEEKDAYS.map((label, i) => {
    const date = addDays(monday, i);
    return { label, date, active: days.has(date), isToday: date === today, future: date > today };
  });
  return { current, best, activeToday, week };
}

export type MissionId = 'lesson' | 'comment' | 'post';
export interface MissionItem {
  id: MissionId;
  label: string;
  points: number;
  done: boolean;
}

export interface TodayResponse {
  date: string;
  streak: StreakInfo;
  mission: MissionItem[];
}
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
  /** Só na liga da semana. */
  week?: {
    /** Fim da semana: domingo, 23h59 (instante ISO da virada para segunda). */
    endsAt: string;
    daysLeft: number;
    /** Os três primeiros da semana passada. */
    lastPodium: { position: number; name: string; points: number }[];
  };
}
