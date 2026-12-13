/** Chamada do navegador para /api/* (mesma origem; o proxy do Next repassa para a API). */
export async function clientApi<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<{ ok: true; data: T } | { ok: false; message: string }> {
  try {
    const res = await fetch(`/api${path}`, {
      method: init.method ?? 'GET',
      headers: init.body !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      credentials: 'same-origin',
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = data && typeof data.message === 'string' ? data.message : 'Algo deu errado. Tente novamente.';
      return { ok: false, message: msg };
    }
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, message: 'Sem conexão com o servidor.' };
  }
}
