import { redirect } from 'next/navigation';
import { postKinds, type CommunityGroup, type FeedResponse, type PostKind } from '@plataforma/shared';
import { CommunityFeed } from '@/components/community/CommunityFeed';
import { TenantHeader } from '@/components/TenantHeader';
import { requireTenant } from '@/lib/guards';
import { getMe, serverApi } from '@/lib/server-api';

export const metadata = { title: 'Comunidade' };

const UUID_RE = /^[0-9a-f-]{36}$/i;

export default async function CommunityPage({ searchParams }: { searchParams: Promise<{ grupo?: string; tipo?: string }> }) {
  const t = await requireTenant();
  if (t.screen) return t.screen;
  const me = await getMe();
  if (!me) redirect('/entrar');

  const { grupo, tipo } = await searchParams;
  const kind = (postKinds as readonly string[]).includes(tipo ?? '') ? (tipo as PostKind) : null;
  const groupsRes = await serverApi<{ groups: CommunityGroup[] }>('/community/groups');
  const groups = groupsRes.data?.groups ?? [];
  // Grupo inexistente ou sem acesso: volta para "Todos".
  const selected = grupo && UUID_RE.test(grupo) && groups.some((g) => g.id === grupo) ? grupo : null;
  if (grupo && !selected) redirect('/comunidade');

  const qs = new URLSearchParams();
  if (selected) qs.set('groupId', selected);
  if (kind) qs.set('kind', kind);
  const feedRes = await serverApi<FeedResponse>(`/community/feed${qs.size ? `?${qs}` : ''}`);
  const feed = feedRes.data ?? { pinned: [], posts: [], nextCursor: null };
  const isStaff = me.role === 'owner' || me.role === 'admin';

  return (
    <>
      <TenantHeader tenant={t.tenant} me={me} />
      <main className="container">
        <CommunityFeed key={`${selected ?? 'all'}-${kind ?? 'tudo'}`} groups={groups} selectedGroupId={selected} kind={kind} initial={feed} isStaff={isStaff} />
      </main>
    </>
  );
}
