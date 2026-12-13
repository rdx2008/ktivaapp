import { redirect } from 'next/navigation';
import type { CommunityGroup, FeedResponse } from '@plataforma/shared';
import { CommunityFeed } from '@/components/community/CommunityFeed';
import { TenantHeader } from '@/components/TenantHeader';
import { requireTenant } from '@/lib/guards';
import { getMe, serverApi } from '@/lib/server-api';

export const metadata = { title: 'Comunidade' };

const UUID_RE = /^[0-9a-f-]{36}$/i;

export default async function CommunityPage({ searchParams }: { searchParams: Promise<{ grupo?: string }> }) {
  const t = await requireTenant();
  if (t.screen) return t.screen;
  const me = await getMe();
  if (!me) redirect('/entrar');

  const { grupo } = await searchParams;
  const groupsRes = await serverApi<{ groups: CommunityGroup[] }>('/community/groups');
  const groups = groupsRes.data?.groups ?? [];
  // Grupo inexistente ou sem acesso: volta para "Todos".
  const selected = grupo && UUID_RE.test(grupo) && groups.some((g) => g.id === grupo) ? grupo : null;
  if (grupo && !selected) redirect('/comunidade');

  const feedRes = await serverApi<FeedResponse>(`/community/feed${selected ? `?groupId=${selected}` : ''}`);
  const feed = feedRes.data ?? { pinned: [], posts: [], nextCursor: null };
  const isStaff = me.role === 'owner' || me.role === 'admin';

  return (
    <>
      <TenantHeader tenant={t.tenant} me={me} />
      <main className="container">
        <CommunityFeed key={selected ?? 'all'} groups={groups} selectedGroupId={selected} initial={feed} isStaff={isStaff} />
      </main>
    </>
  );
}
