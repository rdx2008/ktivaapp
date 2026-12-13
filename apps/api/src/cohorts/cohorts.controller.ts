import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, UseGuards } from '@nestjs/common';
import {
  createCohortSchema,
  enrollSchema,
  setCohortCoursesSchema,
  updateCohortSchema,
  type CreateCohortInput,
  type EnrollInput,
  type SetCohortCoursesInput,
  type UpdateCohortInput,
} from '@plataforma/shared';
import { AuthGuard, Roles } from '../auth/auth.guard';
import { Ctx, type RequestContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';
import { CohortsService } from './cohorts.service';

const Id = () => new ParseUUIDPipe({ version: '4' });

/** Gestão de turmas: só dono e administradores do tenant. */
@Controller('admin')
@UseGuards(AuthGuard)
@Roles('owner', 'admin')
export class CohortsController {
  constructor(private readonly cohorts: CohortsService) {}

  @Get('cohorts')
  async list(@Ctx() ctx: RequestContext) {
    return { cohorts: await this.cohorts.list(ctx.tenant!.id) };
  }

  @Post('cohorts')
  async create(@Ctx() ctx: RequestContext, @Body(new ZodPipe(createCohortSchema)) body: CreateCohortInput) {
    return { cohort: await this.cohorts.create(ctx.tenant!.id, body) };
  }

  @Get('cohorts/:id')
  async get(@Ctx() ctx: RequestContext, @Param('id', Id()) id: string) {
    return { cohort: await this.cohorts.get(ctx.tenant!.id, id) };
  }

  @Patch('cohorts/:id')
  async update(
    @Ctx() ctx: RequestContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(updateCohortSchema)) body: UpdateCohortInput,
  ) {
    return { cohort: await this.cohorts.update(ctx.tenant!.id, id, body) };
  }

  @Delete('cohorts/:id')
  @HttpCode(200)
  async remove(@Ctx() ctx: RequestContext, @Param('id', Id()) id: string) {
    await this.cohorts.remove(ctx.tenant!.id, id);
    return { ok: true };
  }

  @Put('cohorts/:id/courses')
  async setCourses(
    @Ctx() ctx: RequestContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(setCohortCoursesSchema)) body: SetCohortCoursesInput,
  ) {
    return { cohort: await this.cohorts.setCourses(ctx.tenant!.id, id, body.courseIds) };
  }

  @Post('cohorts/:id/members')
  async addMember(
    @Ctx() ctx: RequestContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(enrollSchema)) body: EnrollInput,
  ) {
    return { cohort: await this.cohorts.addMember(ctx.tenant!.id, id, body.email) };
  }

  @Delete('cohort-members/:id')
  async removeMember(@Ctx() ctx: RequestContext, @Param('id', Id()) id: string) {
    return { cohort: await this.cohorts.removeMember(ctx.tenant!.id, id) };
  }
}
