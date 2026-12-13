import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, UseGuards } from '@nestjs/common';
import {
  courseStructureSchema,
  createCourseSchema,
  createLessonSchema,
  createModuleSchema,
  enrollSchema,
  reorderCoursesSchema,
  updateCourseSchema,
  updateLessonSchema,
  updateModuleSchema,
  type CourseStructureInput,
  type CreateCourseInput,
  type CreateLessonInput,
  type CreateModuleInput,
  type EnrollInput,
  type ReorderCoursesInput,
  type UpdateCourseInput,
  type UpdateLessonInput,
  type UpdateModuleInput,
} from '@plataforma/shared';
import { AuthGuard, Roles } from '../auth/auth.guard';
import { Ctx, type RequestContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';
import { CoursesService } from './courses.service';

const Id = () => new ParseUUIDPipe({ version: '4' });

/** Gestão de cursos: só dono e administradores do tenant. */
@Controller('admin')
@UseGuards(AuthGuard)
@Roles('owner', 'admin')
export class CoursesAdminController {
  constructor(private readonly courses: CoursesService) {}

  @Get('courses')
  async list(@Ctx() ctx: RequestContext) {
    return { courses: await this.courses.listAdmin(ctx.tenant!.id) };
  }

  @Post('courses')
  async create(@Ctx() ctx: RequestContext, @Body(new ZodPipe(createCourseSchema)) body: CreateCourseInput) {
    return { course: await this.courses.createCourse(ctx.tenant!.id, body) };
  }

  @Put('courses/order')
  async reorder(@Ctx() ctx: RequestContext, @Body(new ZodPipe(reorderCoursesSchema)) body: ReorderCoursesInput) {
    await this.courses.reorderCourses(ctx.tenant!.id, body);
    return { courses: await this.courses.listAdmin(ctx.tenant!.id) };
  }

  @Get('courses/:id')
  async get(@Ctx() ctx: RequestContext, @Param('id', Id()) id: string) {
    return { course: await this.courses.getAdminCourse(ctx.tenant!.id, id) };
  }

  @Patch('courses/:id')
  async update(
    @Ctx() ctx: RequestContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(updateCourseSchema)) body: UpdateCourseInput,
  ) {
    return { course: await this.courses.updateCourse(ctx.tenant!.id, id, body) };
  }

  @Delete('courses/:id')
  @HttpCode(200)
  async remove(@Ctx() ctx: RequestContext, @Param('id', Id()) id: string) {
    await this.courses.deleteCourse(ctx.tenant!.id, id);
    return { ok: true };
  }

  @Put('courses/:id/structure')
  async structure(
    @Ctx() ctx: RequestContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(courseStructureSchema)) body: CourseStructureInput,
  ) {
    return { course: await this.courses.setStructure(ctx.tenant!.id, id, body) };
  }

  @Post('courses/:id/modules')
  async createModule(
    @Ctx() ctx: RequestContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(createModuleSchema)) body: CreateModuleInput,
  ) {
    return { course: await this.courses.createModule(ctx.tenant!.id, id, body) };
  }

  @Patch('modules/:id')
  async updateModule(
    @Ctx() ctx: RequestContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(updateModuleSchema)) body: UpdateModuleInput,
  ) {
    return { course: await this.courses.updateModule(ctx.tenant!.id, id, body) };
  }

  @Delete('modules/:id')
  async deleteModule(@Ctx() ctx: RequestContext, @Param('id', Id()) id: string) {
    return { course: await this.courses.deleteModule(ctx.tenant!.id, id) };
  }

  @Post('modules/:id/lessons')
  async createLesson(
    @Ctx() ctx: RequestContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(createLessonSchema)) body: CreateLessonInput,
  ) {
    return this.courses.createLesson(ctx.tenant!.id, id, body);
  }

  @Patch('lessons/:id')
  async updateLesson(
    @Ctx() ctx: RequestContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(updateLessonSchema)) body: UpdateLessonInput,
  ) {
    return { course: await this.courses.updateLesson(ctx.tenant!.id, id, body) };
  }

  @Delete('lessons/:id')
  async deleteLesson(@Ctx() ctx: RequestContext, @Param('id', Id()) id: string) {
    return { course: await this.courses.deleteLesson(ctx.tenant!.id, id) };
  }

  @Get('courses/:id/enrollments')
  async enrollments(@Ctx() ctx: RequestContext, @Param('id', Id()) id: string) {
    return { enrollments: await this.courses.listEnrollments(ctx.tenant!.id, id) };
  }

  @Post('courses/:id/enrollments')
  async enroll(
    @Ctx() ctx: RequestContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(enrollSchema)) body: EnrollInput,
  ) {
    return { enrollments: await this.courses.enroll(ctx.tenant!.id, id, body.email) };
  }

  @Delete('enrollments/:id')
  async unenroll(@Ctx() ctx: RequestContext, @Param('id', Id()) id: string) {
    return { enrollments: await this.courses.unenroll(ctx.tenant!.id, id) };
  }
}
