import { Controller, Get, type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { AuthController } from './auth/auth.controller';
import { AuthGuard, OptionalAuthGuard, TenantRequiredGuard } from './auth/auth.guard';
import { AuthService } from './auth/auth.service';
import { CohortsController } from './cohorts/cohorts.controller';
import { CohortsService } from './cohorts/cohorts.service';
import { CommunityAdminController, CommunityController } from './community/community.controller';
import { GamificationController } from './gamification/gamification.controller';
import { GamificationService } from './gamification/gamification.service';
import { CommunityService } from './community/community.service';
import { CoursesAdminController } from './courses/courses-admin.controller';
import { CoursesController } from './courses/courses.controller';
import { CoursesService } from './courses/courses.service';
import { MomentsService } from './courses/moments.service';
import { DatabaseModule } from './database.module';
import { InsightsController } from './insights/insights.controller';
import { InsightsService } from './insights/insights.service';
import { IntegrationsAdminController, WebhooksController } from './integrations/integrations.controller';
import { IntegrationsService } from './integrations/integrations.service';
import { PlatformAdminGuard, PlatformAdminService } from './platform/platform-admin.service';
import { PlatformAdminController, PlatformController } from './platform/platform.controller';
import { TenantController } from './tenant/tenant.controller';
import { TenantMiddleware } from './tenant/tenant.middleware';
import { TenantService } from './tenant/tenant.service';

@Controller('health')
class HealthController {
  @Get()
  health() {
    return { ok: true };
  }
}

@Module({
  imports: [DatabaseModule],
  controllers: [
    HealthController,
    AuthController,
    TenantController,
    PlatformController,
    PlatformAdminController,
    CoursesAdminController,
    CoursesController,
    CohortsController,
    CommunityController,
    CommunityAdminController,
    GamificationController,
    InsightsController,
    IntegrationsAdminController,
    WebhooksController,
  ],
  providers: [TenantService, AuthService, CoursesService, MomentsService, CohortsService, CommunityService, GamificationService, IntegrationsService, InsightsService, PlatformAdminService, PlatformAdminGuard, AuthGuard, OptionalAuthGuard, TenantRequiredGuard],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TenantMiddleware).exclude('health').forRoutes('*path');
  }
}
