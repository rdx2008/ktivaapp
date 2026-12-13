import { Controller, Get, type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { AuthController } from './auth/auth.controller';
import { AuthGuard, OptionalAuthGuard, TenantRequiredGuard } from './auth/auth.guard';
import { AuthService } from './auth/auth.service';
import { CoursesAdminController } from './courses/courses-admin.controller';
import { CoursesController } from './courses/courses.controller';
import { CoursesService } from './courses/courses.service';
import { DatabaseModule } from './database.module';
import { PlatformController } from './platform/platform.controller';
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
    CoursesAdminController,
    CoursesController,
  ],
  providers: [TenantService, AuthService, CoursesService, AuthGuard, OptionalAuthGuard, TenantRequiredGuard],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TenantMiddleware).exclude('health').forRoutes('*path');
  }
}
