import { Body, Controller, Get, NotFoundException, Patch, UseGuards } from '@nestjs/common';
import { updateThemeSchema, type TenantContextResponse, type UpdateThemeInput } from '@plataforma/shared';
import { AuthGuard, Roles } from '../auth/auth.guard';
import { Ctx, type RequestContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';
import { PlatformAdminService } from '../platform/platform-admin.service';
import { TenantService } from './tenant.service';

@Controller('tenant')
export class TenantController {
  constructor(
    private readonly tenants: TenantService,
    private readonly platform: PlatformAdminService,
  ) {}

  /** Público: a web chama a cada render para saber de quem é o domínio e aplicar o tema. */
  @Get('current')
  async current(@Ctx() ctx: RequestContext): Promise<TenantContextResponse> {
    if (ctx.isPlatform) return { platform: true, tenant: null, signupOpen: (await this.platform.settings()).signupOpen };
    if (!ctx.tenant) throw new NotFoundException('Plataforma não encontrada');
    return { platform: false, tenant: this.tenants.toPublic(ctx.tenant) };
  }

  @Patch('theme')
  @UseGuards(AuthGuard)
  @Roles('owner', 'admin')
  async updateTheme(
    @Ctx() ctx: RequestContext,
    @Body(new ZodPipe(updateThemeSchema)) body: UpdateThemeInput,
  ) {
    return { tenant: await this.tenants.updateTheme(ctx.tenant!, body) };
  }
}
