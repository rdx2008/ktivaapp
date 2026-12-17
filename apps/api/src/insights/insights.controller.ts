import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { insightsQuerySchema, type InsightsQuery } from '@plataforma/shared';
import { AuthGuard, Roles } from '../auth/auth.guard';
import { Ctx, type RequestContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';
import { InsightsService } from './insights.service';

/** Visão geral do painel: só dono e administradores. */
@Controller('admin')
@UseGuards(AuthGuard)
@Roles('owner', 'admin')
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  @Get('insights')
  overview(@Ctx() ctx: RequestContext, @Query(new ZodPipe(insightsQuerySchema)) q: InsightsQuery) {
    return this.insights.overview(ctx.tenant!.id, q.courseId);
  }
}
