import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  count,
  courses,
  eq,
  gte,
  isNotNull,
  lessonProgress,
  lessons,
  ne,
  postComments,
  postLikes,
  posts,
  sql,
  users,
  type Database,
  type UserRow,
} from '@plataforma/db';
import {
  achievementsFor,
  computePoints,
  emptyStats,
  levelFor,
  type ActivityStats,
  type GamificationSummary,
  type LeaderboardEntry,
  type LeaderboardQuery,
  type LeaderboardResponse,
} from '@plataforma/shared';
import { DB } from '../database.module';

const TOP = 50;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Pontos calculados na hora a partir das tabelas de progresso e comunidade.
 * Simples e sempre coerente; se um cliente crescer muito, o caminho é guardar um resumo por usuário.
 */
@Injectable()
export class GamificationService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async summary(tenantId: string, user: UserRow): Promise<GamificationSummary> {
    const stats = (await this.statsByUser(tenantId, null, user.id)).get(user.id) ?? emptyStats();
    const points = computePoints(stats);
    return { points, level: levelFor(points), stats, achievements: achievementsFor(stats) };
  }

  async leaderboard(tenantId: string, user: UserRow, query: LeaderboardQuery): Promise<LeaderboardResponse> {
    const since = query.period === '30d' ? new Date(Date.now() - 30 * DAY_MS) : null;
    const [stats, members] = await Promise.all([
      this.statsByUser(tenantId, since),
      this.db
        .select({ id: users.id, name: users.name, role: users.role, createdAt: users.createdAt })
        .from(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.role, 'member'))),
    ]);

    const ranked = members
      .map((m) => ({ m, points: computePoints(stats.get(m.id) ?? emptyStats()) }))
      .filter((r) => r.points > 0)
      // Empate: quem entrou antes fica na frente (ordem estável e previsível).
      .sort((x, y) => y.points - x.points || x.m.createdAt.getTime() - y.m.createdAt.getTime());

    const all: LeaderboardEntry[] = ranked.map(({ m, points }, i) => {
      const level = levelFor(points);
      return {
        position: i + 1,
        user: { id: m.id, name: m.name, role: m.role },
        points,
        levelNumber: level.number,
        levelName: level.name,
        isMe: m.id === user.id,
      };
    });
    return { period: query.period, entries: all.slice(0, TOP), me: all.find((e) => e.isMe) ?? null };
  }

  /** Atividade por usuário do tenant. `since` limita o período; `onlyUserId` limita a uma pessoa. */
  private async statsByUser(tenantId: string, since: Date | null, onlyUserId?: string): Promise<Map<string, ActivityStats>> {
    const out = new Map<string, ActivityStats>();
    const get = (id: string) => {
      let s = out.get(id);
      if (!s) out.set(id, (s = emptyStats()));
      return s;
    };

    const [courseTotals, progress, postRows, commentRows, likeRows] = await Promise.all([
      this.db
        .select({ courseId: lessons.courseId, n: count() })
        .from(lessons)
        .innerJoin(courses, eq(lessons.courseId, courses.id))
        .where(and(eq(lessons.tenantId, tenantId), eq(courses.status, 'published')))
        .groupBy(lessons.courseId),
      this.db
        .select({
          userId: lessonProgress.userId,
          courseId: lessonProgress.courseId,
          n: count(),
          last: sql<string>`max(${lessonProgress.completedAt})`,
        })
        .from(lessonProgress)
        .where(
          and(
            eq(lessonProgress.tenantId, tenantId),
            isNotNull(lessonProgress.completedAt),
            onlyUserId ? eq(lessonProgress.userId, onlyUserId) : undefined,
          ),
        )
        .groupBy(lessonProgress.userId, lessonProgress.courseId),
      this.db
        .select({ userId: posts.authorId, n: count() })
        .from(posts)
        .where(
          and(
            eq(posts.tenantId, tenantId),
            since ? gte(posts.createdAt, since) : undefined,
            onlyUserId ? eq(posts.authorId, onlyUserId) : undefined,
          ),
        )
        .groupBy(posts.authorId),
      this.db
        .select({ userId: postComments.authorId, n: count() })
        .from(postComments)
        .where(
          and(
            eq(postComments.tenantId, tenantId),
            since ? gte(postComments.createdAt, since) : undefined,
            onlyUserId ? eq(postComments.authorId, onlyUserId) : undefined,
          ),
        )
        .groupBy(postComments.authorId),
      this.db
        .select({ userId: posts.authorId, n: count() })
        .from(postLikes)
        .innerJoin(posts, eq(postLikes.postId, posts.id))
        .where(
          and(
            eq(postLikes.tenantId, tenantId),
            // Curtir o próprio post não vale ponto.
            ne(postLikes.userId, posts.authorId),
            since ? gte(postLikes.createdAt, since) : undefined,
            onlyUserId ? eq(posts.authorId, onlyUserId) : undefined,
          ),
        )
        .groupBy(posts.authorId),
    ]);

    const totals = new Map(courseTotals.map((c) => [c.courseId, Number(c.n)]));
    for (const p of progress) {
      const done = Number(p.n);
      const total = totals.get(p.courseId) ?? 0;
      const finishedCourse = total > 0 && done >= total;
      if (since) {
        // No período, conta o curso se a última aula foi concluída dentro dele.
        if (finishedCourse && new Date(p.last) >= since) get(p.userId).courses += 1;
      } else {
        get(p.userId).lessons += done;
        if (finishedCourse) get(p.userId).courses += 1;
      }
    }
    if (since) {
      const recent = await this.db
        .select({ userId: lessonProgress.userId, n: count() })
        .from(lessonProgress)
        .where(
          and(
            eq(lessonProgress.tenantId, tenantId),
            gte(lessonProgress.completedAt, since),
            onlyUserId ? eq(lessonProgress.userId, onlyUserId) : undefined,
          ),
        )
        .groupBy(lessonProgress.userId);
      for (const r of recent) get(r.userId).lessons += Number(r.n);
    }
    for (const r of postRows) get(r.userId).posts += Number(r.n);
    for (const r of commentRows) get(r.userId).comments += Number(r.n);
    for (const r of likeRows) get(r.userId).likesReceived += Number(r.n);
    return out;
  }
}
