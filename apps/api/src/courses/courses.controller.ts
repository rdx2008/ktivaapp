import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { createMomentSchema, lessonProgressSchema, type CreateMomentInput, type LessonProgressInput } from '@plataforma/shared';
import { AuthGuard, OptionalAuthGuard } from '../auth/auth.guard';
import { Ctx, CurrentAuth, MaybeUser, type AuthContext, type RequestContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';
import type { UserRow } from '@plataforma/db';
import { CoursesService } from './courses.service';
import { MomentsService } from './moments.service';

const Id = () => new ParseUUIDPipe({ version: '4' });

/**
 * Lado do aluno. Catálogo e página do curso são públicos (servem de vitrine de venda);
 * o vídeo só é entregue para quem tem acesso (ou aula marcada como degustação).
 */
@Controller()
@UseGuards(OptionalAuthGuard)
export class CoursesController {
  constructor(
    private readonly courses: CoursesService,
    private readonly moments: MomentsService,
  ) {}

  @Get('courses')
  catalog(@Ctx() ctx: RequestContext, @MaybeUser() user: UserRow | null) {
    return this.courses.catalog(ctx.tenant!.id, user);
  }

  @Get('courses/:id')
  async course(@Ctx() ctx: RequestContext, @MaybeUser() user: UserRow | null, @Param('id', Id()) id: string) {
    return { course: await this.courses.courseDetail(ctx.tenant!.id, id, user) };
  }

  @Get('lessons/:id')
  async lesson(@Ctx() ctx: RequestContext, @MaybeUser() user: UserRow | null, @Param('id', Id()) id: string) {
    return { lesson: await this.courses.lessonDetail(ctx.tenant!.id, id, user) };
  }

  @Put('lessons/:id/progress')
  @UseGuards(AuthGuard)
  progress(
    @Ctx() ctx: RequestContext,
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(lessonProgressSchema)) body: LessonProgressInput,
  ) {
    return this.courses.setLessonCompleted(ctx.tenant!.id, auth.user, id, body.completed);
  }

  @Get('lessons/:id/moments')
  async listMoments(@Ctx() ctx: RequestContext, @MaybeUser() user: UserRow | null, @Param('id', Id()) id: string) {
    return { moments: await this.moments.list(ctx.tenant!.id, id, user) };
  }

  @Post('lessons/:id/moments')
  @UseGuards(AuthGuard)
  async createMoment(
    @Ctx() ctx: RequestContext,
    @CurrentAuth() auth: AuthContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(createMomentSchema)) body: CreateMomentInput,
  ) {
    return { moments: await this.moments.create(ctx.tenant!.id, id, auth.user, body) };
  }

  @Delete('moments/:id')
  @UseGuards(AuthGuard)
  async removeMoment(@Ctx() ctx: RequestContext, @CurrentAuth() auth: AuthContext, @Param('id', Id()) id: string) {
    return { moments: await this.moments.remove(ctx.tenant!.id, id, auth.user) };
  }
}
