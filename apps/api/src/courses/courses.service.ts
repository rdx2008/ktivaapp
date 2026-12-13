import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  cohortCourses,
  cohortMembers,
  count,
  courseModules,
  courses,
  desc,
  enrollments,
  eq,
  gt,
  inArray,
  isNull,
  lessonProgress,
  lessons,
  or,
  sql,
  users,
  type CourseRow,
  type Database,
  type UserRow,
} from '@plataforma/db';
import type {
  CatalogResponse,
  ContinueItem,
  CourseAdminDetail,
  CourseAdminSummary,
  CourseCard,
  CourseDetail,
  CourseProgress,
  CourseStructureInput,
  CreateCourseInput,
  CreateLessonInput,
  CreateModuleInput,
  EnrollmentItem,
  LessonAdmin,
  LessonDetail,
  ReorderCoursesInput,
  UpdateCourseInput,
  UpdateLessonInput,
  UpdateModuleInput,
} from '@plataforma/shared';
import { DB } from '../database.module';

const isStaff = (u: UserRow | null) => u?.role === 'owner' || u?.role === 'admin';

interface OrderedLesson {
  id: string;
  courseId: string;
  moduleId: string;
  title: string;
  durationSeconds: number | null;
  isFreePreview: boolean;
}

interface ProgressRow {
  lessonId: string;
  courseId: string;
  completedAt: Date | null;
  lastViewedAt: Date;
}

function progressOf(lessonsOfCourse: OrderedLesson[], completed: Set<string>): CourseProgress {
  const total = lessonsOfCourse.length;
  const done = lessonsOfCourse.filter((l) => completed.has(l.id)).length;
  return { completed: done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

@Injectable()
export class CoursesService {
  constructor(@Inject(DB) private readonly db: Database) {}

  /* ═════════════════════════════ ADMIN ═════════════════════════════ */

  async listAdmin(tenantId: string): Promise<CourseAdminSummary[]> {
    const rows = await this.db
      .select()
      .from(courses)
      .where(eq(courses.tenantId, tenantId))
      .orderBy(asc(courses.position), asc(courses.createdAt));

    const countBy = async (table: typeof courseModules | typeof lessons | typeof enrollments) => {
      const r = await this.db
        .select({ courseId: table.courseId, n: count() })
        .from(table)
        .where(eq(table.tenantId, tenantId))
        .groupBy(table.courseId);
      return new Map(r.map((x) => [x.courseId, Number(x.n)]));
    };
    const [mods, less, enr] = await Promise.all([countBy(courseModules), countBy(lessons), countBy(enrollments)]);

    return rows.map((c) => ({
      ...this.courseBase(c),
      moduleCount: mods.get(c.id) ?? 0,
      lessonCount: less.get(c.id) ?? 0,
      enrollmentCount: enr.get(c.id) ?? 0,
    }));
  }

  async getAdminCourse(tenantId: string, courseId: string): Promise<CourseAdminDetail> {
    const course = await this.courseRow(tenantId, courseId);
    const [mods, less, [enr]] = await Promise.all([
      this.db
        .select()
        .from(courseModules)
        .where(and(eq(courseModules.tenantId, tenantId), eq(courseModules.courseId, courseId)))
        .orderBy(asc(courseModules.position), asc(courseModules.createdAt)),
      this.db
        .select()
        .from(lessons)
        .where(and(eq(lessons.tenantId, tenantId), eq(lessons.courseId, courseId)))
        .orderBy(asc(lessons.position), asc(lessons.createdAt)),
      this.db
        .select({ n: count() })
        .from(enrollments)
        .where(and(eq(enrollments.tenantId, tenantId), eq(enrollments.courseId, courseId))),
    ]);

    return {
      ...this.courseBase(course),
      enrollmentCount: Number(enr?.n ?? 0),
      modules: mods.map((m) => ({
        id: m.id,
        title: m.title,
        position: m.position,
        lessons: less
          .filter((l) => l.moduleId === m.id)
          .map(
            (l): LessonAdmin => ({
              id: l.id,
              title: l.title,
              description: l.description,
              videoUrl: l.videoUrl,
              durationSeconds: l.durationSeconds,
              isFreePreview: l.isFreePreview,
              position: l.position,
            }),
          ),
      })),
    };
  }

  async createCourse(tenantId: string, input: CreateCourseInput) {
    const position = await this.nextPosition(courses, eq(courses.tenantId, tenantId));
    const [c] = await this.db
      .insert(courses)
      .values({ tenantId, title: input.title, description: input.description, position })
      .returning();
    return this.getAdminCourse(tenantId, c.id);
  }

  async updateCourse(tenantId: string, courseId: string, input: UpdateCourseInput) {
    await this.courseRow(tenantId, courseId);
    await this.db
      .update(courses)
      .set({ ...input, updatedAt: new Date() })
      .where(and(eq(courses.tenantId, tenantId), eq(courses.id, courseId)));
    return this.getAdminCourse(tenantId, courseId);
  }

  async deleteCourse(tenantId: string, courseId: string) {
    const r = await this.db
      .delete(courses)
      .where(and(eq(courses.tenantId, tenantId), eq(courses.id, courseId)))
      .returning({ id: courses.id });
    if (!r.length) throw new NotFoundException('Curso não encontrado');
  }

  async reorderCourses(tenantId: string, input: ReorderCoursesInput) {
    const existing = await this.db.select({ id: courses.id }).from(courses).where(eq(courses.tenantId, tenantId));
    this.assertSameSet(existing.map((c) => c.id), input.courseIds, 'A lista de cursos está desatualizada');
    await this.db.transaction(async (tx) => {
      for (const [i, id] of input.courseIds.entries()) {
        await tx.update(courses).set({ position: i }).where(and(eq(courses.tenantId, tenantId), eq(courses.id, id)));
      }
    });
  }

  async createModule(tenantId: string, courseId: string, input: CreateModuleInput) {
    await this.courseRow(tenantId, courseId);
    const position = await this.nextPosition(courseModules, eq(courseModules.courseId, courseId));
    await this.db.insert(courseModules).values({ tenantId, courseId, title: input.title, position });
    await this.touchCourse(tenantId, courseId);
    return this.getAdminCourse(tenantId, courseId);
  }

  async updateModule(tenantId: string, moduleId: string, input: UpdateModuleInput) {
    const m = await this.moduleRow(tenantId, moduleId);
    await this.db
      .update(courseModules)
      .set({ ...input, updatedAt: new Date() })
      .where(and(eq(courseModules.tenantId, tenantId), eq(courseModules.id, moduleId)));
    await this.touchCourse(tenantId, m.courseId);
    return this.getAdminCourse(tenantId, m.courseId);
  }

  async deleteModule(tenantId: string, moduleId: string) {
    const m = await this.moduleRow(tenantId, moduleId);
    await this.db.delete(courseModules).where(and(eq(courseModules.tenantId, tenantId), eq(courseModules.id, moduleId)));
    await this.touchCourse(tenantId, m.courseId);
    return this.getAdminCourse(tenantId, m.courseId);
  }

  async createLesson(tenantId: string, moduleId: string, input: CreateLessonInput) {
    const m = await this.moduleRow(tenantId, moduleId);
    const position = await this.nextPosition(lessons, eq(lessons.moduleId, moduleId));
    const [l] = await this.db
      .insert(lessons)
      .values({ tenantId, courseId: m.courseId, moduleId, title: input.title, position })
      .returning({ id: lessons.id });
    await this.touchCourse(tenantId, m.courseId);
    return { lessonId: l.id, course: await this.getAdminCourse(tenantId, m.courseId) };
  }

  async updateLesson(tenantId: string, lessonId: string, input: UpdateLessonInput) {
    const l = await this.lessonRow(tenantId, lessonId);
    await this.db
      .update(lessons)
      .set({ ...input, updatedAt: new Date() })
      .where(and(eq(lessons.tenantId, tenantId), eq(lessons.id, lessonId)));
    await this.touchCourse(tenantId, l.courseId);
    return this.getAdminCourse(tenantId, l.courseId);
  }

  async deleteLesson(tenantId: string, lessonId: string) {
    const l = await this.lessonRow(tenantId, lessonId);
    await this.db.delete(lessons).where(and(eq(lessons.tenantId, tenantId), eq(lessons.id, lessonId)));
    await this.touchCourse(tenantId, l.courseId);
    return this.getAdminCourse(tenantId, l.courseId);
  }

  /** Recebe a ordem completa; valida que nada foi esquecido nem veio de outro curso. */
  async setStructure(tenantId: string, courseId: string, input: CourseStructureInput) {
    await this.courseRow(tenantId, courseId);
    const [mods, less] = await Promise.all([
      this.db
        .select({ id: courseModules.id })
        .from(courseModules)
        .where(and(eq(courseModules.tenantId, tenantId), eq(courseModules.courseId, courseId))),
      this.db
        .select({ id: lessons.id })
        .from(lessons)
        .where(and(eq(lessons.tenantId, tenantId), eq(lessons.courseId, courseId))),
    ]);
    const msg = 'A estrutura do curso mudou. Recarregue a página e tente de novo.';
    this.assertSameSet(mods.map((m) => m.id), input.modules.map((m) => m.id), msg);
    this.assertSameSet(less.map((l) => l.id), input.modules.flatMap((m) => m.lessonIds), msg);

    await this.db.transaction(async (tx) => {
      for (const [mi, m] of input.modules.entries()) {
        await tx
          .update(courseModules)
          .set({ position: mi })
          .where(and(eq(courseModules.tenantId, tenantId), eq(courseModules.id, m.id)));
        for (const [li, lessonId] of m.lessonIds.entries()) {
          await tx
            .update(lessons)
            .set({ moduleId: m.id, position: li })
            .where(and(eq(lessons.tenantId, tenantId), eq(lessons.id, lessonId)));
        }
      }
    });
    await this.touchCourse(tenantId, courseId);
    return this.getAdminCourse(tenantId, courseId);
  }

  async listEnrollments(tenantId: string, courseId: string): Promise<EnrollmentItem[]> {
    await this.courseRow(tenantId, courseId);
    const rows = await this.db
      .select({ e: enrollments, u: { id: users.id, name: users.name, email: users.email } })
      .from(enrollments)
      .innerJoin(users, eq(enrollments.userId, users.id))
      .where(and(eq(enrollments.tenantId, tenantId), eq(enrollments.courseId, courseId)))
      .orderBy(desc(enrollments.createdAt));
    return rows.map(({ e, u }) => ({
      id: e.id,
      user: u,
      source: e.source,
      expiresAt: e.expiresAt?.toISOString() ?? null,
      createdAt: e.createdAt.toISOString(),
    }));
  }

  async enroll(tenantId: string, courseId: string, email: string) {
    await this.courseRow(tenantId, courseId);
    const [user] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.email, email)))
      .limit(1);
    if (!user) {
      throw new NotFoundException('Nenhum membro com este e-mail. Peça para a pessoa criar a conta primeiro.');
    }
    await this.db
      .insert(enrollments)
      .values({ tenantId, courseId, userId: user.id, source: 'manual' })
      .onConflictDoNothing();
    return this.listEnrollments(tenantId, courseId);
  }

  async unenroll(tenantId: string, enrollmentId: string) {
    const r = await this.db
      .delete(enrollments)
      .where(and(eq(enrollments.tenantId, tenantId), eq(enrollments.id, enrollmentId)))
      .returning({ courseId: enrollments.courseId });
    if (!r.length) throw new NotFoundException('Matrícula não encontrada');
    return this.listEnrollments(tenantId, r[0].courseId);
  }

  /* ═════════════════════════════ ALUNO ═════════════════════════════ */

  async catalog(tenantId: string, user: UserRow | null): Promise<CatalogResponse> {
    const rows = await this.db
      .select()
      .from(courses)
      .where(and(eq(courses.tenantId, tenantId), eq(courses.status, 'published')))
      .orderBy(asc(courses.position), asc(courses.createdAt));
    if (!rows.length) return { continueWatching: [], courses: [] };

    const ids = rows.map((c) => c.id);
    const [ordered, enrolled, progress] = await Promise.all([
      this.orderedLessons(tenantId, ids),
      this.enrolledCourseIds(tenantId, user),
      this.progressRows(tenantId, user, ids),
    ]);
    const completed = new Set(progress.filter((p) => p.completedAt).map((p) => p.lessonId));

    const cards = rows.map((c) => this.toCard(c, user, enrolled, ordered.get(c.id) ?? [], completed));
    const byId = new Map(cards.map((c) => [c.id, c]));

    // Continuar assistindo: cursos acessíveis vistos por último, sem os 100% concluídos.
    const continueWatching: ContinueItem[] = [];
    const seen = new Set<string>();
    for (const p of [...progress].sort((a, b) => b.lastViewedAt.getTime() - a.lastViewedAt.getTime())) {
      if (seen.has(p.courseId)) continue;
      seen.add(p.courseId);
      const card = byId.get(p.courseId);
      if (!card?.hasAccess || !card.progress || card.progress.percent === 100) continue;
      const list = ordered.get(p.courseId) ?? [];
      const lessonId = p.completedAt ? card.nextLessonId : p.lessonId;
      const lesson = list.find((l) => l.id === lessonId);
      if (!lesson) continue;
      continueWatching.push({
        course: { id: card.id, title: card.title, coverUrl: card.coverUrl },
        lesson: { id: lesson.id, title: lesson.title },
        progress: card.progress,
      });
      if (continueWatching.length >= 6) break;
    }

    return { continueWatching, courses: cards };
  }

  async courseDetail(tenantId: string, courseId: string, user: UserRow | null): Promise<CourseDetail> {
    const course = await this.courseRow(tenantId, courseId);
    if (course.status !== 'published' && !isStaff(user)) throw new NotFoundException('Curso não encontrado');

    const [mods, ordered, enrolled, progress] = await Promise.all([
      this.db
        .select({ id: courseModules.id, title: courseModules.title })
        .from(courseModules)
        .where(and(eq(courseModules.tenantId, tenantId), eq(courseModules.courseId, courseId)))
        .orderBy(asc(courseModules.position), asc(courseModules.createdAt)),
      this.orderedLessons(tenantId, [courseId]),
      this.enrolledCourseIds(tenantId, user),
      this.progressRows(tenantId, user, [courseId]),
    ]);
    const list = ordered.get(courseId) ?? [];
    const completed = new Set(progress.filter((p) => p.completedAt).map((p) => p.lessonId));
    const card = this.toCard(course, user, enrolled, list, completed);

    return {
      ...card,
      status: course.status,
      modules: mods.map((m) => ({
        id: m.id,
        title: m.title,
        lessons: list
          .filter((l) => l.moduleId === m.id)
          .map((l) => ({
            id: l.id,
            title: l.title,
            durationSeconds: l.durationSeconds,
            isFreePreview: l.isFreePreview,
            locked: !card.hasAccess && !l.isFreePreview,
            completed: completed.has(l.id),
          })),
      })),
    };
  }

  async lessonDetail(tenantId: string, lessonId: string, user: UserRow | null): Promise<LessonDetail> {
    const lesson = await this.lessonRow(tenantId, lessonId);
    const course = await this.courseDetail(tenantId, lesson.courseId, user);
    const flat = course.modules.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleTitle: m.title })));
    const idx = flat.findIndex((l) => l.id === lessonId);
    const item = flat[idx];
    if (!item) throw new NotFoundException('Aula não encontrada');
    if (item.locked) {
      throw new ForbiddenException(user ? 'Você ainda não tem acesso a esta aula' : 'Faça login para assistir');
    }

    if (user) {
      await this.db
        .insert(lessonProgress)
        .values({ tenantId, userId: user.id, lessonId, courseId: lesson.courseId, lastViewedAt: new Date() })
        .onConflictDoUpdate({
          target: [lessonProgress.userId, lessonProgress.lessonId],
          set: { lastViewedAt: new Date() },
        });
    }

    return {
      id: lesson.id,
      title: lesson.title,
      description: lesson.description,
      videoUrl: lesson.videoUrl,
      durationSeconds: lesson.durationSeconds,
      completed: item.completed,
      moduleTitle: item.moduleTitle,
      course,
      prevLessonId: flat[idx - 1]?.id ?? null,
      nextLessonId: flat[idx + 1]?.id ?? null,
    };
  }

  async setLessonCompleted(tenantId: string, user: UserRow, lessonId: string, completed: boolean) {
    const lesson = await this.lessonRow(tenantId, lessonId);
    const course = await this.courseDetail(tenantId, lesson.courseId, user);
    const item = course.modules.flatMap((m) => m.lessons).find((l) => l.id === lessonId);
    if (!item || item.locked) throw new ForbiddenException('Você ainda não tem acesso a esta aula');

    const completedAt = completed ? new Date() : null;
    await this.db
      .insert(lessonProgress)
      .values({ tenantId, userId: user.id, lessonId, courseId: lesson.courseId, completedAt })
      .onConflictDoUpdate({ target: [lessonProgress.userId, lessonProgress.lessonId], set: { completedAt } });

    const updated = await this.courseDetail(tenantId, lesson.courseId, user);
    return { completed, progress: updated.progress, nextLessonId: updated.nextLessonId };
  }

  /* ═════════════════════════════ helpers ═════════════════════════════ */

  private courseBase(c: CourseRow) {
    return {
      id: c.id,
      title: c.title,
      description: c.description,
      coverUrl: c.coverUrl,
      status: c.status,
      access: c.access,
      position: c.position,
      updatedAt: c.updatedAt.toISOString(),
    };
  }

  private toCard(
    c: CourseRow,
    user: UserRow | null,
    enrolled: Set<string>,
    list: OrderedLesson[],
    completed: Set<string>,
  ): CourseCard {
    const hasAccess = !!user && (isStaff(user) || c.access === 'open' || enrolled.has(c.id));
    const progress = user && hasAccess ? progressOf(list, completed) : null;
    const next = list.find((l) => !completed.has(l.id)) ?? list[0];
    return {
      id: c.id,
      title: c.title,
      description: c.description,
      coverUrl: c.coverUrl,
      access: c.access,
      hasAccess,
      lessonCount: list.length,
      progress,
      nextLessonId: next?.id ?? null,
    };
  }

  /** Aulas na ordem de exibição (módulo, depois aula), agrupadas por curso. */
  private async orderedLessons(tenantId: string, courseIds: string[]): Promise<Map<string, OrderedLesson[]>> {
    const rows = await this.db
      .select({
        id: lessons.id,
        courseId: lessons.courseId,
        moduleId: lessons.moduleId,
        title: lessons.title,
        durationSeconds: lessons.durationSeconds,
        isFreePreview: lessons.isFreePreview,
      })
      .from(lessons)
      .innerJoin(courseModules, eq(lessons.moduleId, courseModules.id))
      .where(and(eq(lessons.tenantId, tenantId), inArray(lessons.courseId, courseIds)))
      .orderBy(asc(courseModules.position), asc(courseModules.createdAt), asc(lessons.position), asc(lessons.createdAt));
    const map = new Map<string, OrderedLesson[]>();
    for (const r of rows) {
      const arr = map.get(r.courseId) ?? [];
      arr.push(r);
      map.set(r.courseId, arr);
    }
    return map;
  }

  private async enrolledCourseIds(tenantId: string, user: UserRow | null): Promise<Set<string>> {
    if (!user) return new Set();
    const now = new Date();
    const [direct, viaCohort] = await Promise.all([
      this.db
        .select({ courseId: enrollments.courseId })
        .from(enrollments)
        .where(
          and(
            eq(enrollments.tenantId, tenantId),
            eq(enrollments.userId, user.id),
            or(isNull(enrollments.expiresAt), gt(enrollments.expiresAt, now)),
          ),
        ),
      // Acesso herdado das turmas em que o aluno está.
      this.db
        .select({ courseId: cohortCourses.courseId })
        .from(cohortMembers)
        .innerJoin(cohortCourses, eq(cohortMembers.cohortId, cohortCourses.cohortId))
        .where(
          and(
            eq(cohortMembers.tenantId, tenantId),
            eq(cohortMembers.userId, user.id),
            or(isNull(cohortMembers.expiresAt), gt(cohortMembers.expiresAt, now)),
          ),
        ),
    ]);
    return new Set([...direct, ...viaCohort].map((r) => r.courseId));
  }

  private async progressRows(tenantId: string, user: UserRow | null, courseIds: string[]): Promise<ProgressRow[]> {
    if (!user || !courseIds.length) return [];
    return this.db
      .select({
        lessonId: lessonProgress.lessonId,
        courseId: lessonProgress.courseId,
        completedAt: lessonProgress.completedAt,
        lastViewedAt: lessonProgress.lastViewedAt,
      })
      .from(lessonProgress)
      .where(
        and(
          eq(lessonProgress.tenantId, tenantId),
          eq(lessonProgress.userId, user.id),
          inArray(lessonProgress.courseId, courseIds),
        ),
      );
  }

  private async courseRow(tenantId: string, id: string) {
    const [c] = await this.db
      .select()
      .from(courses)
      .where(and(eq(courses.tenantId, tenantId), eq(courses.id, id)))
      .limit(1);
    if (!c) throw new NotFoundException('Curso não encontrado');
    return c;
  }

  private async moduleRow(tenantId: string, id: string) {
    const [m] = await this.db
      .select()
      .from(courseModules)
      .where(and(eq(courseModules.tenantId, tenantId), eq(courseModules.id, id)))
      .limit(1);
    if (!m) throw new NotFoundException('Módulo não encontrado');
    return m;
  }

  private async lessonRow(tenantId: string, id: string) {
    const [l] = await this.db
      .select()
      .from(lessons)
      .where(and(eq(lessons.tenantId, tenantId), eq(lessons.id, id)))
      .limit(1);
    if (!l) throw new NotFoundException('Aula não encontrada');
    return l;
  }

  private async touchCourse(tenantId: string, courseId: string) {
    await this.db
      .update(courses)
      .set({ updatedAt: new Date() })
      .where(and(eq(courses.tenantId, tenantId), eq(courses.id, courseId)));
  }

  private async nextPosition(
    table: typeof courses | typeof courseModules | typeof lessons,
    where: ReturnType<typeof eq>,
  ): Promise<number> {
    const [r] = await this.db
      .select({ max: sql<number | null>`max(${table.position})` })
      .from(table)
      .where(where);
    return r?.max == null ? 0 : Number(r.max) + 1;
  }

  private assertSameSet(existing: string[], given: string[], message: string) {
    const a = new Set(existing);
    const b = new Set(given);
    if (a.size !== existing.length || b.size !== given.length || a.size !== b.size || [...a].some((x) => !b.has(x))) {
      throw new BadRequestException(message);
    }
  }
}
