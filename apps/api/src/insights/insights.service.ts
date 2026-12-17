import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  courseModules,
  courses,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  lessonProgress,
  lessons,
  postComments,
  posts,
  sessions,
  sql,
  users,
  type Database,
} from '@plataforma/db';
import type { ColdStudent, CourseRetention, InsightsResponse } from '@plataforma/shared';
import { DB } from '../database.module';

const DAY_MS = 24 * 60 * 60 * 1000;
const ACTIVITY_DAYS = 84;
const COLD_AFTER_DAYS = 7;
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/** Números para o dono do curso agir: onde os alunos param, quem sumiu e quando a turma está ativa. */
@Injectable()
export class InsightsService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async overview(tenantId: string, courseId?: string): Promise<InsightsResponse> {
    const courseList = await this.db
      .select({ id: courses.id, title: courses.title, status: courses.status })
      .from(courses)
      .where(eq(courses.tenantId, tenantId))
      .orderBy(asc(courses.position));
    const selected = courseList.find((c) => c.id === courseId) ?? courseList.find((c) => c.status === 'published') ?? courseList[0];

    const [course, people, activity] = await Promise.all([
      selected ? this.retention(tenantId, selected.id, selected.title) : Promise.resolve(null),
      this.people(tenantId),
      this.activity(tenantId),
    ]);
    return { courses: courseList.map(({ id, title }) => ({ id, title })), course, ...people, activity };
  }

  private async retention(tenantId: string, courseId: string, title: string): Promise<CourseRetention> {
    const isMember = and(eq(users.role, 'member'), eq(lessonProgress.tenantId, tenantId), eq(lessonProgress.courseId, courseId));
    const [ordered, done, started] = await Promise.all([
      this.db
        .select({ id: lessons.id, title: lessons.title, durationSeconds: lessons.durationSeconds })
        .from(lessons)
        .innerJoin(courseModules, eq(lessons.moduleId, courseModules.id))
        .where(and(eq(lessons.tenantId, tenantId), eq(lessons.courseId, courseId)))
        .orderBy(asc(courseModules.position), asc(lessons.position)),
      this.db
        .select({ lessonId: lessonProgress.lessonId, n: count() })
        .from(lessonProgress)
        .innerJoin(users, eq(lessonProgress.userId, users.id))
        .where(and(isMember, isNotNull(lessonProgress.completedAt)))
        .groupBy(lessonProgress.lessonId),
      this.db
        .select({ n: sql<number>`count(distinct ${lessonProgress.userId})` })
        .from(lessonProgress)
        .innerJoin(users, eq(lessonProgress.userId, users.id))
        .where(isMember),
    ]);
    const doneBy = new Map(done.map((d) => [d.lessonId, Number(d.n)]));
    const list = ordered.map((l, i) => ({ id: l.id, title: l.title, order: i + 1, completed: doneBy.get(l.id) ?? 0, durationSeconds: l.durationSeconds }));

    let biggestDrop: CourseRetention['biggestDrop'] = null;
    for (let i = 1; i < list.length; i++) {
      const lost = list[i - 1].completed - list[i].completed;
      if (lost > 0 && (!biggestDrop || lost > biggestDrop.lost)) {
        const others = list.filter((l, j) => j !== i && l.durationSeconds);
        biggestDrop = {
          order: list[i].order,
          title: list[i].title,
          lost,
          percent: Math.round((lost / list[i - 1].completed) * 100),
          durationSeconds: list[i].durationSeconds,
          avgOtherSeconds: others.length ? Math.round(others.reduce((s, l) => s + (l.durationSeconds ?? 0), 0) / others.length) : null,
        };
      }
    }
    return { id: courseId, title, started: Number(started[0]?.n ?? 0), lessons: list, biggestDrop };
  }

  private async people(tenantId: string): Promise<Pick<InsightsResponse, 'members' | 'activeLast7Days' | 'cold'>> {
    const lastOf = (table: typeof posts | typeof postComments, userCol: typeof posts.authorId | typeof postComments.authorId) =>
      this.db
        .select({ userId: userCol, last: sql<string>`max(${table.createdAt})` })
        .from(table)
        .where(eq(table.tenantId, tenantId))
        .groupBy(userCol);
    const [members, views, logins, postLast, commentLast] = await Promise.all([
      this.db
        .select({ id: users.id, name: users.name, email: users.email, createdAt: users.createdAt })
        .from(users)
        .where(and(eq(users.tenantId, tenantId), eq(users.role, 'member'))),
      this.db
        .select({ userId: lessonProgress.userId, last: sql<string>`max(${lessonProgress.lastViewedAt})` })
        .from(lessonProgress)
        .where(eq(lessonProgress.tenantId, tenantId))
        .groupBy(lessonProgress.userId),
      this.db
        .select({ userId: sessions.userId, last: sql<string>`max(${sessions.createdAt})` })
        .from(sessions)
        .where(eq(sessions.tenantId, tenantId))
        .groupBy(sessions.userId),
      lastOf(posts, posts.authorId),
      lastOf(postComments, postComments.authorId),
    ]);

    const last = new Map<string, number>(members.map((m) => [m.id, m.createdAt.getTime()]));
    for (const rows of [views, logins, postLast, commentLast]) {
      for (const r of rows) {
        const t = new Date(r.last).getTime();
        if (last.has(r.userId) && t > last.get(r.userId)!) last.set(r.userId, t);
      }
    }
    const posted = new Set([...postLast, ...commentLast].map((r) => r.userId));
    const now = Date.now();
    const away = members
      .map((m) => ({ m, days: Math.floor((now - last.get(m.id)!) / DAY_MS) }))
      .filter((x) => x.days >= COLD_AFTER_DAYS)
      .sort((a, b) => a.days - b.days)
      .slice(0, 8);

    // Última aula aberta de cada aluno que sumiu, para o dono saber onde ele parou.
    const lastLesson = new Map<string, string>();
    if (away.length) {
      const rows = await this.db
        .select({ userId: lessonProgress.userId, title: lessons.title })
        .from(lessonProgress)
        .innerJoin(lessons, eq(lessonProgress.lessonId, lessons.id))
        .where(and(eq(lessonProgress.tenantId, tenantId), inArray(lessonProgress.userId, away.map((x) => x.m.id))))
        .orderBy(desc(lessonProgress.lastViewedAt));
      for (const r of rows) if (!lastLesson.has(r.userId)) lastLesson.set(r.userId, r.title);
    }
    const cold: ColdStudent[] = away.map(({ m, days }) => ({
      id: m.id,
      name: m.name,
      email: m.email,
      daysAway: days,
      lastLessonTitle: lastLesson.get(m.id) ?? null,
      neverPosted: !posted.has(m.id),
    }));
    const activeLast7Days = members.filter((m) => now - last.get(m.id)! < COLD_AFTER_DAYS * DAY_MS).length;
    return { members: members.length, activeLast7Days, cold };
  }

  private async activity(tenantId: string): Promise<InsightsResponse['activity']> {
    const since = new Date(Date.now() - (ACTIVITY_DAYS - 1) * DAY_MS);
    since.setUTCHours(0, 0, 0, 0);
    const perDay = (table: typeof posts | typeof postComments | typeof lessonProgress, col: typeof posts.createdAt | typeof postComments.createdAt | typeof lessonProgress.completedAt) => {
      const day = sql<string>`to_char(${col}, 'YYYY-MM-DD')`;
      return this.db
        .select({ day, n: count() })
        .from(table)
        .where(and(eq(table.tenantId, tenantId), gte(col, since)))
        .groupBy(day);
    };
    const sets = await Promise.all([perDay(lessonProgress, lessonProgress.completedAt), perDay(posts, posts.createdAt), perDay(postComments, postComments.createdAt)]);
    const total = new Map<string, number>();
    for (const rows of sets) for (const r of rows) total.set(r.day, (total.get(r.day) ?? 0) + Number(r.n));
    return Array.from({ length: ACTIVITY_DAYS }, (_, i) => {
      const date = dayKey(new Date(since.getTime() + i * DAY_MS));
      return { date, count: total.get(date) ?? 0 };
    });
  }
}
