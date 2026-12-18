import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, count, eq, lessonMoments, users, type Database, type UserRow } from '@plataforma/db';
import { MAX_MOMENTS_PER_USER, type CreateMomentInput, type LessonMoment } from '@plataforma/shared';
import { DB } from '../database.module';
import { CoursesService } from './courses.service';

const isStaff = (u: UserRow) => u.role === 'owner' || u.role === 'admin';

/** Momentos marcados no vídeo. Quem enxerga a aula enxerga os momentos dela. */
@Injectable()
export class MomentsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly courses: CoursesService,
  ) {}

  async list(tenantId: string, lessonId: string, user: UserRow | null): Promise<LessonMoment[]> {
    // Mesma regra do vídeo: 404 se a aula não existe, 403 se está fechada para esta pessoa.
    await this.courses.lessonDetail(tenantId, lessonId, user);
    return this.rows(tenantId, lessonId, user);
  }

  async create(tenantId: string, lessonId: string, user: UserRow, input: CreateMomentInput): Promise<LessonMoment[]> {
    const lesson = await this.courses.lessonDetail(tenantId, lessonId, user);
    if (lesson.durationSeconds && input.seconds > lesson.durationSeconds) {
      throw new BadRequestException('Esse tempo passa do fim da aula');
    }
    const [mine] = await this.db
      .select({ n: count() })
      .from(lessonMoments)
      .where(and(eq(lessonMoments.tenantId, tenantId), eq(lessonMoments.lessonId, lessonId), eq(lessonMoments.authorId, user.id)));
    if (Number(mine?.n ?? 0) >= MAX_MOMENTS_PER_USER) {
      throw new BadRequestException(`Você já marcou ${MAX_MOMENTS_PER_USER} momentos nesta aula. Apague um para marcar outro.`);
    }
    await this.db.insert(lessonMoments).values({
      tenantId,
      lessonId,
      courseId: lesson.course.id,
      authorId: user.id,
      seconds: input.seconds,
      body: input.body,
    });
    return this.rows(tenantId, lessonId, user);
  }

  async remove(tenantId: string, momentId: string, user: UserRow): Promise<LessonMoment[]> {
    const [m] = await this.db
      .select()
      .from(lessonMoments)
      .where(and(eq(lessonMoments.tenantId, tenantId), eq(lessonMoments.id, momentId)))
      .limit(1);
    if (!m) throw new NotFoundException('Momento não encontrado');
    await this.courses.lessonDetail(tenantId, m.lessonId, user);
    if (m.authorId !== user.id && !isStaff(user)) throw new ForbiddenException('Você só pode apagar os momentos que marcou');
    await this.db.delete(lessonMoments).where(eq(lessonMoments.id, momentId));
    return this.rows(tenantId, m.lessonId, user);
  }

  private async rows(tenantId: string, lessonId: string, user: UserRow | null): Promise<LessonMoment[]> {
    const rows = await this.db
      .select({ m: lessonMoments, author: { id: users.id, name: users.name, role: users.role } })
      .from(lessonMoments)
      .innerJoin(users, eq(lessonMoments.authorId, users.id))
      .where(and(eq(lessonMoments.tenantId, tenantId), eq(lessonMoments.lessonId, lessonId)))
      .orderBy(asc(lessonMoments.seconds), asc(lessonMoments.createdAt))
      .limit(500);
    return rows.map(({ m, author }) => ({
      id: m.id,
      seconds: m.seconds,
      body: m.body,
      author,
      createdAt: m.createdAt.toISOString(),
      canDelete: !!user && (m.authorId === user.id || isStaff(user)),
    }));
  }
}
