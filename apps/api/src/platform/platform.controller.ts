import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  createTenantSchema,
  platformLoginSchema,
  platformSettingsSchema,
  suspendTenantSchema,
  type CreateTenantInput,
  type PlatformLoginInput,
  type PlatformSettings,
} from '@plataforma/shared';
import { Ctx, type AppRequest, type RequestContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';
import { config } from '../config';
import { PLATFORM_COOKIE, PlatformAdminGuard, PlatformAdminService, platformToken } from './platform-admin.service';

const Id = () => new ParseUUIDPipe({ version: '4' });

/** Rotas do domínio raiz: cadastro de novos clientes. */
@Controller('platform')
export class PlatformController {
  constructor(private readonly admin: PlatformAdminService) {}

  @Post('tenants')
  async createTenant(@Ctx() ctx: RequestContext, @Req() req: AppRequest, @Body(new ZodPipe(createTenantSchema)) body: CreateTenantInput) {
    if (!ctx.isPlatform) throw new NotFoundException();
    // Com o cadastro fechado, só o dono da plataforma cria clientes.
    if (!(await this.admin.settings()).signupOpen && !(await this.admin.isValid(platformToken(req)))) {
      throw new ForbiddenException('O cadastro de novas plataformas está fechado');
    }
    return this.admin.createTenant(body);
  }
}

/** Painel do dono da plataforma. */
@Controller('platform/admin')
export class PlatformAdminController {
  constructor(private readonly admin: PlatformAdminService) {}

  @Post('login')
  @HttpCode(200)
  async login(
    @Ctx() ctx: RequestContext,
    @Body(new ZodPipe(platformLoginSchema)) body: PlatformLoginInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!ctx.isPlatform) throw new NotFoundException();
    const s = await this.admin.login(body);
    res.cookie(PLATFORM_COOKIE, s.token, { httpOnly: true, sameSite: 'strict', secure: config.cookieSecure, path: '/', expires: s.expiresAt });
    return { ok: true };
  }

  @Post('logout')
  @HttpCode(200)
  @UseGuards(PlatformAdminGuard)
  async logout(@Req() req: AppRequest, @Res({ passthrough: true }) res: Response) {
    await this.admin.logout(platformToken(req)!);
    res.clearCookie(PLATFORM_COOKIE, { path: '/' });
    return { ok: true };
  }

  @Get('overview')
  @UseGuards(PlatformAdminGuard)
  overview() {
    return this.admin.overview();
  }

  @Put('settings')
  @UseGuards(PlatformAdminGuard)
  async settings(@Body(new ZodPipe(platformSettingsSchema)) body: PlatformSettings) {
    await this.admin.updateSettings(body);
    return this.admin.overview();
  }

  @Put('tenants/:id/suspended')
  @UseGuards(PlatformAdminGuard)
  async suspend(@Param('id', Id()) id: string, @Body(new ZodPipe(suspendTenantSchema)) body: { suspended: boolean }) {
    await this.admin.setSuspended(id, body.suspended);
    return this.admin.overview();
  }

  @Post('tenants/:id/support-login')
  @HttpCode(200)
  @UseGuards(PlatformAdminGuard)
  async supportLogin(@Param('id', Id()) id: string) {
    return { url: await this.admin.supportLoginUrl(id) };
  }
}
