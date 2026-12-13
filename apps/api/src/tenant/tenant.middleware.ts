import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Response } from 'express';
import { config } from '../config';
import type { AppRequest, RequestContext } from '../common/request-context';
import { TenantService } from './tenant.service';

function firstHeader(v: string | string[] | undefined): string | undefined {
  const s = Array.isArray(v) ? v[0] : v;
  return s?.split(',')[0]?.trim() || undefined;
}

/** "Joao.Localhost:3000" -> "joao.localhost" */
export function normalizeHost(raw: string | undefined): string {
  if (!raw) return '';
  let h = raw.trim().toLowerCase();
  if (h.startsWith('[')) return h.slice(0, h.indexOf(']') + 1); // IPv6
  const colon = h.lastIndexOf(':');
  if (colon !== -1) h = h.slice(0, colon);
  return h.replace(/\.$/, '');
}

/**
 * Descobre de qual cliente (tenant) é a requisição:
 *  1. Header X-Tenant-Id  -> apps nativos (fase futura) mandam o id embutido no build
 *  2. X-Forwarded-Host / Host -> web (subdomínio ou domínio próprio)
 */
@Injectable()
export class TenantMiddleware implements NestMiddleware {
  constructor(private readonly tenants: TenantService) {}

  async use(req: AppRequest, _res: Response, next: NextFunction) {
    try {
      req.ctx = await this.resolve(req);
      next();
    } catch (err) {
      next(err);
    }
  }

  private async resolve(req: AppRequest): Promise<RequestContext> {
    const host = normalizeHost(firstHeader(req.headers['x-forwarded-host']) ?? req.headers.host);

    const tenantId = firstHeader(req.headers['x-tenant-id']);
    if (tenantId) {
      return { host, isPlatform: false, tenant: await this.tenants.findById(tenantId) };
    }

    const root = config.platformDomain;
    if (host === root || host === `www.${root}`) {
      return { host, isPlatform: true, tenant: null };
    }

    return { host, isPlatform: false, tenant: await this.tenants.findByHostname(host) };
  }
}
