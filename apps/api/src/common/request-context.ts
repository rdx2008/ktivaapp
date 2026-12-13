import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { TenantRow, UserRow } from '@plataforma/db';

export interface RequestContext {
  /** Hostname que o visitante acessou (sem porta). */
  host: string;
  /** true quando é o domínio raiz da plataforma (cadastro de novos clientes). */
  isPlatform: boolean;
  tenant: TenantRow | null;
}

export interface AuthContext {
  user: UserRow;
  token: string;
}

export type AppRequest = Request & { ctx?: RequestContext; auth?: AuthContext };

export const Ctx = createParamDecorator((_: unknown, ec: ExecutionContext): RequestContext => {
  const req = ec.switchToHttp().getRequest<AppRequest>();
  if (!req.ctx) throw new Error('TenantMiddleware não executou');
  return req.ctx;
});

/** Usuário logado ou null (use junto com OptionalAuthGuard). */
export const MaybeUser = createParamDecorator((_: unknown, ec: ExecutionContext): UserRow | null => {
  return ec.switchToHttp().getRequest<AppRequest>().auth?.user ?? null;
});

export const CurrentAuth =createParamDecorator((_: unknown, ec: ExecutionContext): AuthContext => {
  const req = ec.switchToHttp().getRequest<AppRequest>();
  if (!req.auth) throw new Error('AuthGuard não executou');
  return req.auth;
});
