import { Body, Controller, Get, NotFoundException, Patch, UseGuards } from '@nestjs/common';
import { updateThemeSchema, type TenantContextResponse, type UpdateThemeInput } from '@plataforma/shared';
import { AuthGuard, Roles } from '../auth/auth.guard';
import { Ctx, type RequestContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';
import { TenantService } from './tenant.service';

@Controller('tenant')
export class TenantController {
  constructor(private readonly tenants: TenantService) {}

  /** Público: a web chama a cada render para saber de quem é o domínio e aplicar o tema. */
  @Get('current')
  current(@Ctx() ctx: RequestContext): TenantContextResponse {
    if (ctx.isPlatform) return { platform: true, tenant: null };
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
