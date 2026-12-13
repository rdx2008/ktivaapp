import { cache } from 'react';
import { headers } from 'next/headers';
import type { PublicUser, TenantContextResponse } from '@plataforma/shared';

export const API_URL = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

export interface ApiResult<T> {
  status: number;
  data: T | null;
}

/**
 * Chamada da web (servidor) para a API, repassando o host acessado
 * (é assim que a API sabe de qual cliente é a página) e o cookie de sessão.
 */
export async function serverApi<T>(path: string): Promise<ApiResult<T>> {
  const h = await headers();
  const res = await fetch(`${API_URL}${path}`, {
    headers: {
      'x-forwarded-host': h.get('host') ?? '',
      cookie: h.get('cookie') ?? '',
    },
    cache: 'no-store',
  });
  const isJson = res.headers.get('content-type')?.includes('application/json');
  return { status: res.status, data: isJson ? ((await res.json()) as T) : null };
}

export type TenantContext =
  | TenantContextResponse
  | { platform: false; tenant: null; notFound: true }
  | { platform: false; tenant: null; apiDown: true };

/** Memoizado por requisição: layout, metadata e página compartilham a mesma chamada. */
export const getTenantContext = cache(async (): Promise<TenantContext> => {
  try {
    const r = await serverApi<TenantContextResponse>('/tenant/current');
    if (r.status === 404) return { platform: false, tenant: null, notFound: true };
    if (r.status !== 200 || !r.data) return { platform: false, tenant: null, apiDown: true };
    return r.data;
  } catch {
    return { platform: false, tenant: null, apiDown: true };
  }
});

export const getMe = cache(async (): Promise<PublicUser | null> => {
  try {
    const r = await serverApi<{ user: PublicUser }>('/auth/me');
    return r.status === 200 && r.data ? r.data.user : null;
  } catch {
    return null;
  }
});
