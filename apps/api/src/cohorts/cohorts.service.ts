import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  cohortCourses,
  cohortMembers,
  cohorts,
  count,
  courses,
  desc,
  eq,
  inArray,
  users,
  type Database,
} from '@plataforma/db';
import type {
  CohortDetail,
  CohortSummary,
  CreateCohortInput,
  UpdateCohortInput,
} from '@plataforma/shared';
import { DB } from '../database.module';

@Injectable()
export class CohortsService {
  constructor(@Inject(DB) private readonly db: Database) {}

  async list(tenantId: string): Promise<CohortSummary[]> {
    const [rows, members, linked] = await Promise.all([
      this.db.select().from(cohorts).where(eq(cohorts.tenantId, tenantId)).orderBy(asc(cohorts.createdAt)),
      this.db
        .select({ cohortId: cohortMembers.cohortId, n: count() })
        .from(cohortMembers)
        .where(eq(cohortMembers.tenantId, tenantId))
        .groupBy(cohortMembers.cohortId),
      this.db
        .select({ cohortId: cohortCourses.cohortId, n: count() })
        .from(cohortCourses)
        .where(eq(cohortCourses.tenantId, tenantId))
        .groupBy(cohortCourses.cohortId),
    ]);
    const m = new Map(members.map((x) => [x.cohortId, Number(x.n)]));
    const c = new Map(linked.map((x) => [x.cohortId, Number(x.n)]));
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      memberCount: m.get(r.id) ?? 0,
      courseCount: c.get(r.id) ?? 0,
    }));
  }

  async get(tenantId: string, id: string): Promise<CohortDetail> {
    const cohort = await this.row(tenantId, id);
    const [linked, members] = await Promise.all([
      this.db
        .select({ courseId: cohortCourses.courseId })
        .from(cohortCourses)
        .where(and(eq(cohortCourses.tenantId, tenantId), eq(cohortCourses.cohortId, id))),
      this.db
        .select({ m: cohortMembers, u: { id: users.id, name: users.name, email: users.email } })
        .from(cohortMembers)
        .innerJoin(users, eq(cohortMembers.userId, users.id))
        .where(and(eq(cohortMembers.tenantId, tenantId), eq(cohortMembers.cohortId, id)))
        .orderBy(desc(cohortMembers.createdAt)),
    ]);
    return {
      id: cohort.id,
      name: cohort.name,
      description: cohort.description,
      courseIds: linked.map((l) => l.courseId),
      members: members.map(({ m, u }) => ({ id: m.id, user: u, createdAt: m.createdAt.toISOString() })),
    };
  }

  async create(tenantId: string, input: CreateCohortInput) {
    const [c] = await this.db
      .insert(cohorts)
      .values({ tenantId, name: input.name, description: input.description })
      .returning({ id: cohorts.id });
    return this.get(tenantId, c.id);
  }

  async update(tenantId: string, id: string, input: UpdateCohortInput) {
    await this.row(tenantId, id);
    await this.db
      .update(cohorts)
      .set({ ...input, updatedAt: new Date() })
      .where(and(eq(cohorts.tenantId, tenantId), eq(cohorts.id, id)));
    return this.get(tenantId, id);
  }

  async remove(tenantId: string, id: string) {
    const r = await this.db
      .delete(cohorts)
      .where(and(eq(cohorts.tenantId, tenantId), eq(cohorts.id, id)))
      .returning({ id: cohorts.id });
    if (!r.length) throw new NotFoundException('Turma não encontrada');
  }

  async setCourses(tenantId: string, id: string, courseIds: string[]) {
    await this.row(tenantId, id);
    const unique = [...new Set(courseIds)];
    if (unique.length) {
      const found = await this.db
        .select({ id: courses.id })
        .from(courses)
        .where(and(eq(courses.tenantId, tenantId), inArray(courses.id, unique)));
      if (found.length !== unique.length) {
        throw new BadRequestException('Um dos cursos não existe mais. Recarregue a página e tente de novo.');
      }
    }
    await this.db.transaction(async (tx) => {
      await tx.delete(cohortCourses).where(and(eq(cohortCourses.tenantId, tenantId), eq(cohortCourses.cohortId, id)));
      if (unique.length) {
        await tx.insert(cohortCourses).values(unique.map((courseId) => ({ tenantId, cohortId: id, courseId })));
      }
    });
    return this.get(tenantId, id);
  }

  async addMember(tenantId: string, id: string, email: string) {
    await this.row(tenantId, id);
    const [user] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.email, email)))
      .limit(1);
    if (!user) {
      throw new NotFoundException('Nenhum membro com este e-mail. Peça para a pessoa criar a conta primeiro.');
    }
    await this.db.insert(cohortMembers).values({ tenantId, cohortId: id, userId: user.id }).onConflictDoNothing();
    return this.get(tenantId, id);
  }

  async removeMember(tenantId: string, memberId: string) {
    const r = await this.db
      .delete(cohortMembers)
      .where(and(eq(cohortMembers.tenantId, tenantId), eq(cohortMembers.id, memberId)))
      .returning({ cohortId: cohortMembers.cohortId });
    if (!r.length) throw new NotFoundException('Membro não encontrado na turma');
    return this.get(tenantId, r[0].cohortId);
  }

  private async row(tenantId: string, id: string) {
    const [c] = await this.db
      .select()
      .from(cohorts)
      .where(and(eq(cohorts.tenantId, tenantId), eq(cohorts.id, id)))
      .limit(1);
    if (!c) throw new NotFoundException('Turma não encontrada');
    return c;
  }
}
