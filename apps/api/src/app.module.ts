import { Controller, Get, type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { AuthController } from './auth/auth.controller';
import { AuthGuard, TenantRequiredGuard } from './auth/auth.guard';
import { AuthService } from './auth/auth.service';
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
  controllers: [HealthController, AuthController, TenantController, PlatformController],
  providers: [TenantService, AuthService, AuthGuard, TenantRequiredGuard],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(TenantMiddleware).exclude('health').forRoutes('*path');
  }
}
