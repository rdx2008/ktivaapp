import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  cohortMembers,
  cohorts,
  communityGroupCohorts,
  communityGroups,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  or,
  postComments,
  postLikes,
  posts,
  sql,
  users,
  type CommunityGroupRow,
  type Database,
  type PostRow,
  type UserRow,
} from '@plataforma/db';
import {
  emptyReactions,
  reactions as REACTIONS,
  type LikeResponse,
  type PostKind,
  type Reaction,
} from '@plataforma/shared';
import type {
  CommunityComment,
  CommunityGroup,
  CommunityGroupAdmin,
  CommunityPost,
  CreateGroupInput,
  FeedQuery,
  FeedResponse,
  PostAuthor,
  UpdateGroupInput,
} from '@plataforma/shared';
import { DB } from '../database.module';

const PAGE_SIZE = 20;
const isStaff = (u: UserRow) => u.role === 'owner' || u.role === 'admin';

const isReaction = (v: string): v is Reaction => (REACTIONS as readonly string[]).includes(v);

type PostWithAuthor = { p: PostRow; author: PostAuthor };

@Injectable()
export class CommunityService {
  constructor(@Inject(DB) private readonly db: Database) {}

  /* ═════════════════════════════ ADMIN ═════════════════════════════ */

  async listAdminGroups(tenantId: string): Promise<CommunityGroupAdmin[]> {
    const [groups, links, counts] = await Promise.all([
      this.allGroups(tenantId),
      this.db
        .select({ groupId: communityGroupCohorts.groupId, cohortId: communityGroupCohorts.cohortId })
        .from(communityGroupCohorts)
        .where(eq(communityGroupCohorts.tenantId, tenantId)),
      this.db
        .select({ groupId: posts.groupId, n: count() })
        .from(posts)
        .where(eq(posts.tenantId, tenantId))
        .groupBy(posts.groupId),
    ]);
    const postCount = new Map(counts.map((c) => [c.groupId, Number(c.n)]));
    return groups.map((g) => ({
      ...this.toGroup(g),
      cohortIds: links.filter((l) => l.groupId === g.id).map((l) => l.cohortId),
      postCount: postCount.get(g.id) ?? 0,
    }));
  }

  async createGroup(tenantId: string, input: CreateGroupInput) {
    const cohortIds = await this.validCohortIds(tenantId, input.visibility === 'cohorts' ? input.cohortIds : []);
    const [r] = await this.db
      .select({ max: sql<number | null>`max(${communityGroups.position})` })
      .from(communityGroups)
      .where(eq(communityGroups.tenantId, tenantId));
    await this.db.transaction(async (tx) => {
      const [g] = await tx
        .insert(communityGroups)
        .values({
          tenantId,
          name: input.name,
          description: input.description,
          visibility: input.visibility,
          position: r?.max == null ? 0 : Number(r.max) + 1,
        })
        .returning({ id: communityGroups.id });
      if (cohortIds.length) {
        await tx.insert(communityGroupCohorts).values(cohortIds.map((cohortId) => ({ tenantId, groupId: g.id, cohortId })));
      }
    });
    return this.listAdminGroups(tenantId);
  }

  async updateGroup(tenantId: string, groupId: string, input: UpdateGroupInput) {
    const group = await this.groupRow(tenantId, groupId);
    const visibility = input.visibility ?? group.visibility;
    const { cohortIds: rawCohortIds, ...fields } = input;
    // Grupo aberto não guarda vínculo com turmas.
    const newCohortIds =
      visibility === 'all' ? [] : rawCohortIds !== undefined ? await this.validCohortIds(tenantId, rawCohortIds) : undefined;

    await this.db.transaction(async (tx) => {
      await tx
        .update(communityGroups)
        .set({ ...fields, updatedAt: new Date() })
        .where(and(eq(communityGroups.tenantId, tenantId), eq(communityGroups.id, groupId)));
      if (newCohortIds !== undefined) {
        await tx
          .delete(communityGroupCohorts)
          .where(and(eq(communityGroupCohorts.tenantId, tenantId), eq(communityGroupCohorts.groupId, groupId)));
        if (newCohortIds.length) {
          await tx
            .insert(communityGroupCohorts)
            .values(newCohortIds.map((cohortId) => ({ tenantId, groupId, cohortId })));
        }
      }
    });
    return this.listAdminGroups(tenantId);
  }

  async deleteGroup(tenantId: string, groupId: string) {
    const r = await this.db
      .delete(communityGroups)
      .where(and(eq(communityGroups.tenantId, tenantId), eq(communityGroups.id, groupId)))
      .returning({ id: communityGroups.id });
    if (!r.length) throw new NotFoundException('Grupo não encontrado');
    return this.listAdminGroups(tenantId);
  }

  /* ═════════════════════════════ MEMBROS ═════════════════════════════ */

  async groupsFor(tenantId: string, user: UserRow): Promise<CommunityGroup[]> {
    return (await this.accessibleGroups(tenantId, user)).map((g) => this.toGroup(g));
  }

  async feed(tenantId: string, user: UserRow, query: FeedQuery): Promise<FeedResponse> {
    const groups = await this.accessibleGroups(tenantId, user);
    if (query.groupId && !groups.some((g) => g.id === query.groupId)) {
      throw new NotFoundException('Grupo não encontrado');
    }
    const scope = query.groupId ? [query.groupId] : groups.map((g) => g.id);
    if (!scope.length) return { pinned: [], posts: [], nextCursor: null };

    const inScope = and(eq(posts.tenantId, tenantId), inArray(posts.groupId, scope), query.kind ? eq(posts.kind, query.kind) : undefined);
    const [regular, pinned] = await Promise.all([
      this.selectPosts(
        and(inScope, isNull(posts.pinnedAt), query.before ? lt(posts.createdAt, new Date(query.before)) : undefined),
        PAGE_SIZE + 1,
        desc(posts.createdAt),
      ),
      query.before ? Promise.resolve([]) : this.selectPosts(and(inScope, isNotNull(posts.pinnedAt)), 20, desc(posts.pinnedAt)),
    ]);

    const hasMore = regular.length > PAGE_SIZE;
    const page = hasMore ? regular.slice(0, PAGE_SIZE) : regular;
    const hydrated = await this.hydrate(tenantId, user, [...pinned, ...page], groups);
    return {
      pinned: hydrated.slice(0, pinned.length),
      posts: hydrated.slice(pinned.length),
      nextCursor: hasMore ? page[page.length - 1].p.createdAt.toISOString() : null,
    };
  }

  async createPost(tenantId: string, user: UserRow, groupId: string, body: string, kind: PostKind = 'post'): Promise<CommunityPost> {
    const groups = await this.accessibleGroups(tenantId, user);
    if (!groups.some((g) => g.id === groupId)) throw new NotFoundException('Grupo não encontrado');
    const [p] = await this.db.insert(posts).values({ tenantId, groupId, authorId: user.id, body, kind }).returning();
    const [post] = await this.hydrate(
      tenantId,
      user,
      [{ p, author: { id: user.id, name: user.name, role: user.role } }],
      groups,
    );
    return post;
  }

  async deletePost(tenantId: string, user: UserRow, postId: string) {
    const { post } = await this.accessiblePost(tenantId, user, postId);
    if (post.authorId !== user.id && !isStaff(user)) throw new ForbiddenException('Você só pode apagar seus próprios posts');
    await this.db.delete(posts).where(and(eq(posts.tenantId, tenantId), eq(posts.id, postId)));
  }

  /** Uma reação por pessoa em cada post; reagir de novo com outro tipo troca a reação. */
  async setLike(tenantId: string, user: UserRow, postId: string, liked: boolean, reaction: Reaction = 'like'): Promise<LikeResponse> {
    await this.accessiblePost(tenantId, user, postId);
    if (liked) {
      await this.db
        .insert(postLikes)
        .values({ tenantId, postId, userId: user.id, reaction })
        .onConflictDoUpdate({ target: [postLikes.postId, postLikes.userId], set: { reaction } });
    } else {
      await this.db.delete(postLikes).where(and(eq(postLikes.postId, postId), eq(postLikes.userId, user.id)));
    }
    const rows = await this.db
      .select({ reaction: postLikes.reaction, n: count() })
      .from(postLikes)
      .where(eq(postLikes.postId, postId))
      .groupBy(postLikes.reaction);
    const totals = emptyReactions();
    for (const r of rows) if (isReaction(r.reaction)) totals[r.reaction] += Number(r.n);
    return { liked, likeCount: rows.reduce((s, r) => s + Number(r.n), 0), reactions: totals, myReaction: liked ? reaction : null };
  }

  /** Melhor resposta: só em dúvidas, marcada pelo autor da dúvida ou pela equipe. */
  async setBest(tenantId: string, user: UserRow, commentId: string, best: boolean) {
    const [c] = await this.db
      .select()
      .from(postComments)
      .where(and(eq(postComments.tenantId, tenantId), eq(postComments.id, commentId)))
      .limit(1);
    if (!c) throw new NotFoundException('Comentário não encontrado');
    const { post } = await this.accessiblePost(tenantId, user, c.postId);
    if (post.kind !== 'question') throw new BadRequestException('Só dúvidas têm melhor resposta');
    if (post.authorId !== user.id && !isStaff(user)) {
      throw new ForbiddenException('Só quem fez a pergunta ou a equipe escolhe a melhor resposta');
    }
    await this.db.transaction(async (tx) => {
      await tx.update(postComments).set({ bestAt: null }).where(and(eq(postComments.postId, c.postId), isNotNull(postComments.bestAt)));
      if (best) await tx.update(postComments).set({ bestAt: new Date() }).where(eq(postComments.id, commentId));
    });
    return this.listComments(tenantId, user, c.postId);
  }

  async setPinned(tenantId: string, user: UserRow, postId: string, pinned: boolean) {
    await this.accessiblePost(tenantId, user, postId);
    await this.db
      .update(posts)
      .set({ pinnedAt: pinned ? new Date() : null })
      .where(and(eq(posts.tenantId, tenantId), eq(posts.id, postId)));
    return { pinned };
  }

  async listComments(tenantId: string, user: UserRow, postId: string): Promise<CommunityComment[]> {
    await this.accessiblePost(tenantId, user, postId);
    const rows = await this.db
      .select({ c: postComments, author: { id: users.id, name: users.name, role: users.role } })
      .from(postComments)
      .innerJoin(users, eq(postComments.authorId, users.id))
      .where(and(eq(postComments.tenantId, tenantId), eq(postComments.postId, postId)))
      .orderBy(asc(postComments.createdAt))
      .limit(500);
    // A melhor resposta sobe para o topo; o resto fica em ordem de chegada.
    rows.sort((x, y) => Number(y.c.bestAt !== null) - Number(x.c.bestAt !== null));
    return rows.map(({ c, author }) => ({
      id: c.id,
      author,
      body: c.body,
      best: c.bestAt !== null,
      createdAt: c.createdAt.toISOString(),
      canDelete: c.authorId === user.id || isStaff(user),
    }));
  }

  async createComment(tenantId: string, user: UserRow, postId: string, body: string) {
    await this.accessiblePost(tenantId, user, postId);
    await this.db.insert(postComments).values({ tenantId, postId, authorId: user.id, body });
    return this.listComments(tenantId, user, postId);
  }

  async deleteComment(tenantId: string, user: UserRow, commentId: string) {
    const [c] = await this.db
      .select()
      .from(postComments)
      .where(and(eq(postComments.tenantId, tenantId), eq(postComments.id, commentId)))
      .limit(1);
    if (!c) throw new NotFoundException('Comentário não encontrado');
    await this.accessiblePost(tenantId, user, c.postId);
    if (c.authorId !== user.id && !isStaff(user)) {
      throw new ForbiddenException('Você só pode apagar seus próprios comentários');
    }
    await this.db.delete(postComments).where(eq(postComments.id, commentId));
    return this.listComments(tenantId, user, c.postId);
  }

  /* ═════════════════════════════ helpers ═════════════════════════════ */

  private toGroup(g: CommunityGroupRow): CommunityGroup {
    return { id: g.id, name: g.name, description: g.description, visibility: g.visibility };
  }

  private allGroups(tenantId: string) {
    return this.db
      .select()
      .from(communityGroups)
      .where(eq(communityGroups.tenantId, tenantId))
      .orderBy(asc(communityGroups.position), asc(communityGroups.createdAt));
  }

  /** Equipe vê tudo; aluno vê grupos abertos e os das turmas em que está. */
  private async accessibleGroups(tenantId: string, user: UserRow): Promise<CommunityGroupRow[]> {
    const all = await this.allGroups(tenantId);
    if (isStaff(user) || !all.some((g) => g.visibility === 'cohorts')) return all;
    const rows = await this.db
      .select({ groupId: communityGroupCohorts.groupId })
      .from(communityGroupCohorts)
      .innerJoin(cohortMembers, eq(communityGroupCohorts.cohortId, cohortMembers.cohortId))
      .where(
        and(
          eq(communityGroupCohorts.tenantId, tenantId),
          eq(cohortMembers.userId, user.id),
          or(isNull(cohortMembers.expiresAt), gt(cohortMembers.expiresAt, new Date())),
        ),
      );
    const allowed = new Set(rows.map((r) => r.groupId));
    return all.filter((g) => g.visibility === 'all' || allowed.has(g.id));
  }

  /** 404 (e não 403) para não revelar que o post existe num grupo fechado. */
  private async accessiblePost(tenantId: string, user: UserRow, postId: string) {
    const [post] = await this.db
      .select()
      .from(posts)
      .where(and(eq(posts.tenantId, tenantId), eq(posts.id, postId)))
      .limit(1);
    if (!post) throw new NotFoundException('Post não encontrado');
    const groups = await this.accessibleGroups(tenantId, user);
    if (!groups.some((g) => g.id === post.groupId)) throw new NotFoundException('Post não encontrado');
    return { post, groups };
  }

  private selectPosts(
    where: ReturnType<typeof and>,
    limit: number,
    order: ReturnType<typeof desc>,
  ): Promise<PostWithAuthor[]> {
    return this.db
      .select({ p: posts, author: { id: users.id, name: users.name, role: users.role } })
      .from(posts)
      .innerJoin(users, eq(posts.authorId, users.id))
      .where(where)
      .orderBy(order)
      .limit(limit);
  }

  private async hydrate(
    tenantId: string,
    user: UserRow,
    rows: PostWithAuthor[],
    groups: CommunityGroupRow[],
  ): Promise<CommunityPost[]> {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.p.id);
    const [likes, comments, mine, solved] = await Promise.all([
      this.db
        .select({ postId: postLikes.postId, reaction: postLikes.reaction, n: count() })
        .from(postLikes)
        .where(inArray(postLikes.postId, ids))
        .groupBy(postLikes.postId, postLikes.reaction),
      this.db
        .select({ postId: postComments.postId, n: count() })
        .from(postComments)
        .where(inArray(postComments.postId, ids))
        .groupBy(postComments.postId),
      this.db
        .select({ postId: postLikes.postId, reaction: postLikes.reaction })
        .from(postLikes)
        .where(and(inArray(postLikes.postId, ids), eq(postLikes.userId, user.id))),
      this.db
        .select({ postId: postComments.postId })
        .from(postComments)
        .where(and(inArray(postComments.postId, ids), isNotNull(postComments.bestAt))),
    ]);
    const reactionsOf = new Map<string, Record<Reaction, number>>();
    const likeCount = new Map<string, number>();
    for (const l of likes) {
      likeCount.set(l.postId, (likeCount.get(l.postId) ?? 0) + Number(l.n));
      if (!isReaction(l.reaction)) continue;
      let r = reactionsOf.get(l.postId);
      if (!r) reactionsOf.set(l.postId, (r = emptyReactions()));
      r[l.reaction] += Number(l.n);
    }
    const myReaction = new Map(mine.map((m) => [m.postId, isReaction(m.reaction) ? m.reaction : ('like' as Reaction)]));
    const resolved = new Set(solved.map((s) => s.postId));
    const commentCount = new Map(comments.map((c) => [c.postId, Number(c.n)]));
    const groupName = new Map(groups.map((g) => [g.id, g.name]));

    return rows.map(({ p, author }) => ({
      id: p.id,
      group: { id: p.groupId, name: groupName.get(p.groupId) ?? '' },
      author,
      body: p.body,
      kind: p.kind,
      resolved: resolved.has(p.id),
      canResolve: p.kind === 'question' && (p.authorId === user.id || isStaff(user)),
      createdAt: p.createdAt.toISOString(),
      pinned: p.pinnedAt !== null,
      likeCount: likeCount.get(p.id) ?? 0,
      commentCount: commentCount.get(p.id) ?? 0,
      reactions: reactionsOf.get(p.id) ?? emptyReactions(),
      myReaction: myReaction.get(p.id) ?? null,
      likedByMe: myReaction.has(p.id),
      canDelete: p.authorId === user.id || isStaff(user),
    }));
  }

  private async groupRow(tenantId: string, id: string) {
    const [g] = await this.db
      .select()
      .from(communityGroups)
      .where(and(eq(communityGroups.tenantId, tenantId), eq(communityGroups.id, id)))
      .limit(1);
    if (!g) throw new NotFoundException('Grupo não encontrado');
    return g;
  }

  private async validCohortIds(tenantId: string, ids: string[]): Promise<string[]> {
    const unique = [...new Set(ids)];
    if (!unique.length) return [];
    const found = await this.db
      .select({ id: cohorts.id })
      .from(cohorts)
      .where(and(eq(cohorts.tenantId, tenantId), inArray(cohorts.id, unique)));
    if (found.length !== unique.length) {
      throw new BadRequestException('Uma das turmas não existe mais. Recarregue a página e tente de novo.');
    }
    return unique;
  }
}
