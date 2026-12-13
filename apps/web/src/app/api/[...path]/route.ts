import { NextResponse, type NextRequest } from 'next/server';
import { API_URL } from '@/lib/server-api';

/**
 * Proxy /api/* -> API. O navegador fala só com o domínio do cliente
 * (funciona igual em subdomínio e em domínio próprio, sem CORS e com cookie host-only).
 */
const FORWARD_REQUEST_HEADERS = ['content-type', 'cookie', 'authorization', 'user-agent', 'accept', 'accept-language', 'x-hotmart-hottok'];
const DROP_RESPONSE_HEADERS = new Set(['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'set-cookie']);

async function proxy(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const target = `${API_URL}/${path.map(encodeURIComponent).join('/')}${req.nextUrl.search}`;

  const headers = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const v = req.headers.get(name);
    if (v) headers.set(name, v);
  }
  // Só o Host real (definido pelo navegador/Traefik) decide o tenant.
  headers.set('x-forwarded-host', req.headers.get('host') ?? '');

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: req.method,
      headers,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.arrayBuffer(),
      redirect: 'manual',
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json({ message: 'API indisponível' }, { status: 502 });
  }

  const out = new Headers();
  upstream.headers.forEach((value, key) => {
    if (!DROP_RESPONSE_HEADERS.has(key)) out.set(key, value);
  });
  for (const c of upstream.headers.getSetCookie()) out.append('set-cookie', c);

  return new NextResponse(upstream.body, { status: upstream.status, headers: out });
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE };
