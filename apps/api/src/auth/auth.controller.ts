import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { loginSchema, signupSchema, type LoginInput, type SignupInput } from '@plataforma/shared';
import { config } from '../config';
import { Ctx, CurrentAuth, type AppRequest, type AuthContext, type RequestContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';
import { AuthGuard, SESSION_COOKIE, TenantRequiredGuard } from './auth.guard';
import { AuthService, toPublicUser, type IssuedSession } from './auth.service';

@Controller('auth')
@UseGuards(TenantRequiredGuard)
export class AuthController {
  constructor(private readonly auth: AuthService) {}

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
