import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@plataforma/shared';
import type { AppRequest } from '../common/request-context';
import { AuthService } from './auth.service';

export const SESSION_COOKIE = 'sid';

/** Devolve o tenant da requisição ou recusa: inexistente = 404, suspenso = 403. */
export function activeTenant(req: AppRequest) {
  const tenant = req.ctx?.tenant;
  if (!tenant) throw new NotFoundException('Plataforma não encontrada');
  if (tenant.suspendedAt) throw new ForbiddenException('Esta plataforma está suspensa');
  return tenant;
}
const ROLES_KEY = 'roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return undefined;
}

/** Token vem do header Authorization (app) ou do cookie httpOnly (web). */
export function extractToken(req: AppRequest): string | undefined {
  const auth = req.headers.authorization;
  if (auth?.startsWith('Bearer ')) return auth.slice(7).trim() || undefined;
  return readCookie(req.headers.cookie, SESSION_COOKIE);
}

/** Exige que a requisição seja de um tenant existente. */
@Injectable()
export class TenantRequiredGuard implements CanActivate {
  canActivate(ec: ExecutionContext): boolean {
    const req = ec.switchToHttp().getRequest<AppRequest>();
    activeTenant(req);
    return true;
  }
}

/** Exige tenant; se houver sessão válida, preenche req.auth. Nunca bloqueia por falta de login. */
@Injectable()
export class OptionalAuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(ec: ExecutionContext): Promise<boolean> {
    const req = ec.switchToHttp().getRequest<AppRequest>();
    const tenant = activeTenant(req);
    const token = extractToken(req);
    if (token) {
      const user = await this.auth.validate(token, tenant.id);
      if (user) req.auth = { user, token };
    }
    return true;
  }
}

/** Exige sessão válida no tenant atual; respeita @Roles(...). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(ec: ExecutionContext): Promise<boolean> {
    const req = ec.switchToHttp().getRequest<AppRequest>();
    const tenant = activeTenant(req);

    const token = extractToken(req);
    if (!token) throw new UnauthorizedException('Faça login para continuar');
    const user = await this.auth.validate(token, tenant.id);
    if (!user) throw new UnauthorizedException('Sessão expirada, faça login novamente');

    const roles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [
      ec.getHandler(),
      ec.getClass(),
    ]);
    if (roles?.length && !roles.includes(user.role)) {
      throw new ForbiddenException('Você não tem permissão para isso');
    }

    req.auth = { user, token };
    return true;
  }
}
