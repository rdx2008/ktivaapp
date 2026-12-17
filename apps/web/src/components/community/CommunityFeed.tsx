'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import {
  POST_KIND_LABELS,
  REACTION_LABELS,
  REACTIONS_BY_KIND,
  postKinds,
  type CommunityComment,
  type CommunityGroup,
  type CommunityPost,
  type FeedResponse,
  type LikeResponse,
  type PostAuthor,
  type PostKind,
  type Reaction,
} from '@plataforma/shared';
import { clientApi } from '@/lib/client-api';

function timeAgo(iso: string): string {
  const s = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  if (s < 86400 * 7) return `há ${Math.floor(s / 86400)} d`;
  return new Date(iso).toLocaleDateString('pt-BR');
}

const KIND_PLACEHOLDER: Record<PostKind, string> = {
  post: 'Puxe uma conversa com a turma…',
  win: 'O que você conquistou? Conte com números, se tiver.',
  question: 'Qual é a sua dúvida? Diga o que já tentou.',
  tip: 'Que dica funcionou para você?',
};
const KIND_FILTER: Record<PostKind, string> = { post: 'Conversas', win: 'Vitórias', question: 'Dúvidas', tip: 'Dicas' };
const REACTION_ICON: Record<Reaction, string> = { like: '♥', clap: '👏', inspired: '✨', helped: '🙌' };

function Author({ author, when, extra }: { author: PostAuthor; when: string; extra?: React.ReactNode }) {
  const staff = author.role !== 'member';
  return (
    <div className="post-author">
      <span className="avatar" aria-hidden>
        {author.name.trim().charAt(0).toUpperCase()}
      </span>
      <div>
        <strong>{author.name}</strong> {staff && <span className="badge badge-brand">Equipe</span>}
        <div className="muted small" suppressHydrationWarning>
          {timeAgo(when)}
          {extra}
        </div>
      </div>
    </div>
  );
}

export function CommunityFeed({
  groups,
  selectedGroupId,
  kind,
  initial,
  isStaff,
}: {
  groups: CommunityGroup[];
  selectedGroupId: string | null;
  kind: PostKind | null;
  initial: FeedResponse;
  isStaff: boolean;
}) {
  const [pinned, setPinned] = useState(initial.pinned);
  const [posts, setPosts] = useState(initial.posts);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selected = groups.find((g) => g.id === selectedGroupId) ?? null;

  const patch = (id: string, fn: (p: CommunityPost) => CommunityPost) => {
    setPosts((list) => list.map((p) => (p.id === id ? fn(p) : p)));
    setPinned((list) => list.map((p) => (p.id === id ? fn(p) : p)));
  };

  async function loadMore() {
    if (!cursor) return;
    setLoadingMore(true);
    const qs = new URLSearchParams({ before: cursor });
    if (selectedGroupId) qs.set('groupId', selectedGroupId);
    if (kind) qs.set('kind', kind);
    const r = await clientApi<FeedResponse>(`/community/feed?${qs}`);
    setLoadingMore(false);
    if (!r.ok) return setError(r.message);
    setPosts((list) => [...list, ...r.data.posts]);
    setCursor(r.data.nextCursor);
  }

  /** Clicar na reação que já é a sua tira; clicar em outra troca. */
  async function react(p: CommunityPost, reaction: Reaction) {
    const liked = p.myReaction !== reaction;
    const r = await clientApi<LikeResponse>(`/community/posts/${p.id}/like`, { method: 'PUT', body: { liked, reaction } });
    if (!r.ok) return setError(r.message);
    patch(p.id, (x) => ({ ...x, likedByMe: r.data.liked, likeCount: r.data.likeCount, reactions: r.data.reactions, myReaction: r.data.myReaction }));
  }

  const kindHref = (k: PostKind | null) => {
    const qs = new URLSearchParams();
    if (selectedGroupId) qs.set('grupo', selectedGroupId);
    if (k) qs.set('tipo', k);
    return `/comunidade${qs.size ? `?${qs}` : ''}`;
  };

  async function togglePin(p: CommunityPost) {
    const r = await clientApi(`/community/posts/${p.id}/pin`, { method: 'PUT', body: { pinned: !p.pinned } });
    if (!r.ok) return setError(r.message);
    const updated = { ...p, pinned: !p.pinned };
    if (updated.pinned) {
      setPosts((l) => l.filter((x) => x.id !== p.id));
      setPinned((l) => [updated, ...l]);
    } else {
      setPinned((l) => l.filter((x) => x.id !== p.id));
      setPosts((l) => [...l, updated].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    }
  }

  async function remove(p: CommunityPost) {
    if (!confirm('Apagar este post? Os comentários também serão apagados.')) return;
    const r = await clientApi(`/community/posts/${p.id}`, { method: 'DELETE' });
    if (!r.ok) return setError(r.message);
    setPosts((l) => l.filter((x) => x.id !== p.id));
    setPinned((l) => l.filter((x) => x.id !== p.id));
  }

  const empty = pinned.length === 0 && posts.length === 0;

  return (
    <div className="community">
      <aside className="community-side">
        <span className="eyebrow">Grupos</span>
        <nav>
          <Link href="/comunidade" className={`group-link${!selectedGroupId ? ' active' : ''}`}>
            Todos
          </Link>
          {groups.map((g) => (
            <Link
              key={g.id}
              href={`/comunidade?grupo=${g.id}`}
              className={`group-link${g.id === selectedGroupId ? ' active' : ''}`}
            >
              <span>{g.name}</span>
              {g.visibility === 'cohorts' && (
                <span title="Só para turmas" aria-label="Só para turmas">
                  🔒
                </span>
              )}
            </Link>
          ))}
        </nav>
        {isStaff && (
          <Link href="/admin/comunidade" className="link-btn" style={{ display: 'inline-block', marginTop: 12 }}>
            Gerenciar grupos
          </Link>
        )}
      </aside>

      <section className="community-main">
        <div>
          <h1 style={{ margin: 0 }}>{selected ? selected.name : 'Comunidade'}</h1>
          {selected?.description && (
            <p className="muted" style={{ margin: '4px 0 0' }}>
              {selected.description}
            </p>
          )}
        </div>

        {groups.length === 0 ? (
          <div className="card empty">
            <strong>A comunidade ainda não tem grupos</strong>
            <p className="muted">
              {isStaff ? 'Crie o primeiro grupo no painel.' : 'Volte em breve.'}
            </p>
            {isStaff && (
              <Link className="btn" href="/admin/comunidade">
                Criar grupo
              </Link>
            )}
          </div>
        ) : (
          <>
            <Composer
              groups={groups}
              fixedGroupId={selectedGroupId}
              initialKind={kind ?? 'post'}
              onPosted={(p) => (kind && p.kind !== kind ? undefined : setPosts((l) => [p, ...l]))}
            />
            <nav className="kind-filter" aria-label="Tipo de post">
              <Link href={kindHref(null)} className={kind ? '' : 'on'} aria-current={kind ? undefined : 'true'}>
                Tudo
              </Link>
              {postKinds.filter((k) => k !== 'post').map((k) => (
                <Link key={k} href={kindHref(k)} className={kind === k ? 'on' : ''} aria-current={kind === k ? 'true' : undefined}>
                  {KIND_FILTER[k]}
                </Link>
              ))}
            </nav>
            {error && (
              <div className="alert" role="alert">
                {error}
              </div>
            )}
            {empty && (
              <div className="card empty">
                <strong>{kind ? `Nenhum post em ${KIND_FILTER[kind]}` : 'Ninguém postou ainda'}</strong>
                <p className="muted">{kind ? 'Escolha o tipo acima e publique o primeiro.' : 'Seja a primeira pessoa a puxar conversa.'}</p>
              </div>
            )}
            {[...pinned, ...posts].map((p) => (
              <PostCard
                key={p.id}
                post={p}
                showGroup={!selectedGroupId}
                isStaff={isStaff}
                onReact={(reaction) => react(p, reaction)}
                onResolved={(resolved) => patch(p.id, (x) => ({ ...x, resolved }))}
                onPin={() => togglePin(p)}
                onDelete={() => remove(p)}
                onCommentCount={(n) => patch(p.id, (x) => ({ ...x, commentCount: n }))}
              />
            ))}
            {cursor && (
              <button className="btn btn-ghost" onClick={loadMore} disabled={loadingMore} style={{ justifySelf: 'center' }}>
                {loadingMore ? 'Carregando…' : 'Carregar mais'}
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function Composer({
  groups,
  fixedGroupId,
  initialKind,
  onPosted,
}: {
  groups: CommunityGroup[];
  fixedGroupId: string | null;
  initialKind: PostKind;
  onPosted: (p: CommunityPost) => void;
}) {
  const [body, setBody] = useState('');
  const [kind, setKind] = useState<PostKind>(initialKind);
  const [groupId, setGroupId] = useState(fixedGroupId ?? groups[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setError(null);
    const r = await clientApi<{ post: CommunityPost }>(`/community/groups/${fixedGroupId ?? groupId}/posts`, {
      method: 'POST',
      body: { body, kind },
    });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setBody('');
    onPosted(r.data.post);
  }

  return (
    <form className="card composer" onSubmit={submit}>
      <div className="kind-pick" role="radiogroup" aria-label="Tipo de post">
        {postKinds.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={`kind-chip kind-${k}${kind === k ? ' on' : ''}`} onClick={() => setKind(k)}>
            {POST_KIND_LABELS[k]}
          </button>
        ))}
      </div>
      <textarea
        className="input textarea"
        rows={3}
        maxLength={5000}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={KIND_PLACEHOLDER[kind]}
        aria-label="Escrever post"
      />
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      <div className="composer-foot">
        {!fixedGroupId && groups.length > 1 ? (
          <label className="composer-group">
            <span className="muted small">Postar em</span>
            <select className="select" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <span />
        )}
        <button className="btn" disabled={busy || !body.trim()}>
          {busy ? 'Publicando…' : 'Publicar'}
        </button>
      </div>
    </form>
  );
}

function PostCard({
  post,
  showGroup,
  isStaff,
  onReact,
  onResolved,
  onPin,
  onDelete,
  onCommentCount,
}: {
  post: CommunityPost;
  showGroup: boolean;
  isStaff: boolean;
  onReact: (reaction: Reaction) => void;
  onResolved: (resolved: boolean) => void;
  onPin: () => void;
  onDelete: () => void;
  onCommentCount: (n: number) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <article className={`card post${post.pinned ? ' pinned' : ''}`}>
      {post.pinned && <span className="pin-flag">📌 Fixado</span>}
      {post.kind !== 'post' && (
        <div className="post-tags">
          <span className={`kind-chip kind-${post.kind} on`}>{POST_KIND_LABELS[post.kind]}</span>
          {post.kind === 'question' && <span className={`badge${post.resolved ? ' badge-solved' : ''}`}>{post.resolved ? 'Resolvida' : 'Sem melhor resposta'}</span>}
        </div>
      )}
      <Author
        author={post.author}
        when={post.createdAt}
        extra={
          showGroup ? (
            <>
              {' · em '}
              <Link href={`/comunidade?grupo=${post.group.id}`}>{post.group.name}</Link>
            </>
          ) : null
        }
      />
      <p className="post-body">{post.body}</p>
      <div className="post-actions">
        {REACTIONS_BY_KIND[post.kind].map((rx) => (
          <button key={rx} className={`pill${post.myReaction === rx ? ' on' : ''}`} onClick={() => onReact(rx)} aria-pressed={post.myReaction === rx} aria-label={`${REACTION_LABELS[rx]}${post.reactions[rx] ? `, ${post.reactions[rx]}` : ''}`}>
            <span aria-hidden>{rx === 'like' && post.myReaction !== 'like' ? '♡' : REACTION_ICON[rx]}</span> {post.reactions[rx] || ''}{' '}
            <span className="pill-label">{REACTION_LABELS[rx]}</span>
          </button>
        ))}
        <button className="pill" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`${post.kind === 'question' ? 'Respostas' : 'Comentários'}${post.commentCount ? `, ${post.commentCount}` : ''}`}>
          💬 {post.commentCount || ''} <span className="pill-label">{post.kind === 'question' ? 'Responder' : 'Comentar'}</span>
        </button>
        <span style={{ flex: 1 }} />
        {isStaff && (
          <button className="link-btn" onClick={onPin}>
            {post.pinned ? 'Desafixar' : 'Fixar'}
          </button>
        )}
        {post.canDelete && (
          <button className="link-btn danger" onClick={onDelete}>
            Apagar
          </button>
        )}
      </div>
      {open && <Comments postId={post.id} onCount={onCommentCount} canResolve={post.canResolve} isQuestion={post.kind === 'question'} onResolved={onResolved} />}
    </article>
  );
}

function Comments({
  postId,
  onCount,
  canResolve,
  isQuestion,
  onResolved,
}: {
  postId: string;
  onCount: (n: number) => void;
  canResolve: boolean;
  isQuestion: boolean;
  onResolved: (resolved: boolean) => void;
}) {
  const [items, setItems] = useState<CommunityComment[] | null>(null);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Carrega os comentários quando o bloco abre.
  useEffect(() => {
    let alive = true;
    void clientApi<{ comments: CommunityComment[] }>(`/community/posts/${postId}/comments`).then((r) => {
      if (!alive) return;
      if (r.ok) setItems(r.data.comments);
      else setError(r.message);
    });
    return () => {
      alive = false;
    };
  }, [postId]);

  const apply = (list: CommunityComment[]) => {
    setItems(list);
    onCount(list.length);
    if (isQuestion) onResolved(list.some((c) => c.best));
  };

  async function markBest(c: CommunityComment) {
    const r = await clientApi<{ comments: CommunityComment[] }>(`/community/comments/${c.id}/best`, { method: 'PUT', body: { best: !c.best } });
    if (r.ok) apply(r.data.comments);
    else setError(r.message);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setError(null);
    const r = await clientApi<{ comments: CommunityComment[] }>(`/community/posts/${postId}/comments`, {
      method: 'POST',
      body: { body },
    });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setBody('');
    apply(r.data.comments);
  }

  async function remove(id: string) {
    if (!confirm('Apagar este comentário?')) return;
    const r = await clientApi<{ comments: CommunityComment[] }>(`/community/comments/${id}`, { method: 'DELETE' });
    if (r.ok) apply(r.data.comments);
    else setError(r.message);
  }

  return (
    <div className="comments">
      {items === null && !error && <p className="muted small">Carregando comentários…</p>}
      {items?.map((c) => (
        <div key={c.id} className={`comment${c.best ? ' best' : ''}`}>
          {c.best && <span className="badge badge-solved">Melhor resposta</span>}
          <Author author={c.author} when={c.createdAt} />
          <p className="post-body">{c.body}</p>
          {canResolve && (
            <button className="link-btn" onClick={() => markBest(c)}>
              {c.best ? 'Desmarcar melhor resposta' : 'Marcar como melhor resposta'}
            </button>
          )}{' '}
          {c.canDelete && (
            <button className="link-btn danger" onClick={() => remove(c.id)}>
              Apagar
            </button>
          )}
        </div>
      ))}
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      <form className="inline-add" onSubmit={submit}>
        <input
          className="input"
          value={body}
          maxLength={2000}
          onChange={(e) => setBody(e.target.value)}
          placeholder={isQuestion ? 'Escreva uma resposta…' : 'Escreva um comentário…'}
          aria-label={isQuestion ? 'Escrever resposta' : 'Escrever comentário'}
        />
        <button className="btn btn-ghost" disabled={busy || !body.trim()}>
          Enviar
        </button>
      </form>
    </div>
  );
}
