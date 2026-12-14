import { Body, Controller, Get, HttpCode, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { loginSchema, signupSchema, type LoginInput, type SignupInput } from '@plataforma/shared';
import { config } from '../config';
import { Ctx, CurrentAuth, type AppRequest, type AuthContext, type RequestContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';
import { AuthGuard, SESSION_COOKIE, TenantRequiredGuard } from './auth.guard';
import { PlatformAdminService } from '../platform/platform-admin.service';
import { AuthService, toPublicUser, type IssuedSession } from './auth.service';

@Controller('auth')
@UseGuards(TenantRequiredGuard)
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly platform: PlatformAdminService,
  ) {}

  /** Acesso de suporte: o dono da plataforma chega com um código de uso único e entra como dono do cliente. */
  @Get('handoff')
  async handoff(@Ctx() ctx: RequestContext, @Query('code') code: unknown, @Req() req: AppRequest, @Res() res: Response) {
    const user = typeof code === 'string' && code ? await this.platform.redeemLoginCode(ctx.tenant!.id, code) : null;
    if (!user) return res.redirect(302, '/entrar');
    const s = await this.auth.createSession(user, req.headers['user-agent']);
    this.respondWithSession(req, res, s);
    return res.redirect(302, '/admin/cursos');
  }

  @Post('signup')
  async signup(
    @Ctx() ctx: RequestContext,
    @Body(new ZodPipe(signupSchema)) body: SignupInput,
    @Req() req: AppRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const s = await this.auth.signup(ctx.tenant!.id, body, req.headers['user-agent']);
    return this.respondWithSession(req, res, s);
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Ctx() ctx: RequestContext,
    @Body(new ZodPipe(loginSchema)) body: LoginInput,
    @Req() req: AppRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const s = await this.auth.login(ctx.tenant!.id, body, req.headers['user-agent']);
    return this.respondWithSession(req, res, s);
  }

  @Post('logout')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  async logout(@CurrentAuth() a: AuthContext, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(a.token);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  }

  @Get('me')
  @UseGuards(AuthGuard)
  me(@CurrentAuth() a: AuthContext) {
    return { user: toPublicUser(a.user) };
  }

  /**
   * Web: só cookie httpOnly (o JS do navegador nunca vê o token).
   * App (futuro): manda "X-Auth-Mode: token" e recebe o token no corpo para guardar no SecureStore.
   */
  private respondWithSession(req: AppRequest, res: Response, s: IssuedSession) {
    res.cookie(SESSION_COOKIE, s.token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure,
      path: '/',
      expires: s.expiresAt,
    });
    const wantsToken = req.headers['x-auth-mode'] === 'token';
    return {
      user: toPublicUser(s.user),
      ...(wantsToken ? { token: s.token, expiresAt: s.expiresAt.toISOString() } : {}),
    };
  }
}
