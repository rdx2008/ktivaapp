import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { leaderboardQuerySchema, type LeaderboardQuery } from '@plataforma/shared';
import { AuthGuard } from '../auth/auth.guard';
import { Ctx, CurrentAuth, type AuthContext, type RequestContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';
import { GamificationService } from './gamification.service';

/** Pontos, níveis, conquistas e ranking: só para quem está logado. */
@Controller('gamification')
@UseGuards(AuthGuard)
export class GamificationController {
  constructor(private readonly gamification: GamificationService) {}

  @Get('me')
  me(@Ctx() ctx: RequestContext, @CurrentAuth() a: AuthContext) {
    return this.gamification.summary(ctx.tenant!.id, a.user);
  }

  @Get('today')
  today(@Ctx() ctx: RequestContext, @CurrentAuth() a: AuthContext) {
    return this.gamification.today(ctx.tenant!.id, a.user);
  }

  @Get('leaderboard')
  leaderboard(
    @Ctx() ctx: RequestContext,
    @CurrentAuth() a: AuthContext,
    @Query(new ZodPipe(leaderboardQuerySchema)) q: LeaderboardQuery,
  ) {
    return this.gamification.leaderboard(ctx.tenant!.id, a.user, q);
  }
}
