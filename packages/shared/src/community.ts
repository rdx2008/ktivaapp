import { z } from 'zod';
import type { UserRole } from './schemas';

export const communityVisibilities = ['all', 'cohorts'] as const;
export type CommunityVisibility = (typeof communityVisibilities)[number];

const name = z.string().trim().min(2, 'Use pelo menos 2 caracteres').max(80, 'Use no máximo 80 caracteres');

export const createGroupSchema = z.object({
  name,
  description: z.string().trim().max(500).default(''),
  visibility: z.enum(communityVisibilities).default('all'),
  cohortIds: z.array(z.uuid()).max(200).default([]),
});
export type CreateGroupInput = z.infer<typeof createGroupSchema>;

export const updateGroupSchema = z
  .object({
    name,
    description: z.string().trim().max(500),
    visibility: z.enum(communityVisibilities),
    cohortIds: z.array(z.uuid()).max(200),
  })
  .partial();
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;

export const postKinds = ['post', 'win', 'question', 'tip'] as const;
export type PostKind = (typeof postKinds)[number];
export const POST_KIND_LABELS: Record<PostKind, string> = { post: 'Conversa', win: 'Vitória', question: 'Dúvida', tip: 'Dica' };

export const reactions = ['like', 'clap', 'inspired', 'helped'] as const;
export type Reaction = (typeof reactions)[number];
export const REACTION_LABELS: Record<Reaction, string> = { like: 'Curtir', clap: 'Aplausos', inspired: 'Me inspirou', helped: 'Me ajudou' };
/** Reações oferecidas na tela para cada tipo de post (a API aceita qualquer uma). */
export const REACTIONS_BY_KIND: Record<PostKind, Reaction[]> = {
  post: ['like'],
  win: ['clap', 'inspired'],
  question: ['like'],
  tip: ['helped', 'like'],
};
export const emptyReactions = (): Record<Reaction, number> => ({ like: 0, clap: 0, inspired: 0, helped: 0 });

export const createPostSchema = z.object({
  body: z.string().trim().min(1, 'Escreva alguma coisa').max(5000, 'Use no máximo 5000 caracteres'),
  kind: z.enum(postKinds).default('post'),
});
export type CreatePostInput = z.infer<typeof createPostSchema>;

export const createCommentSchema = z.object({
  body: z.string().trim().min(1, 'Escreva alguma coisa').max(2000, 'Use no máximo 2000 caracteres'),
});
export type CreateCommentInput = z.infer<typeof createCommentSchema>;

export const likeSchema = z.object({ liked: z.boolean(), reaction: z.enum(reactions).default('like') });
export type LikeInput = z.infer<typeof likeSchema>;
export const bestSchema = z.object({ best: z.boolean() });
export const pinSchema = z.object({ pinned: z.boolean() });

export const feedQuerySchema = z.object({
  groupId: z.uuid().optional(),
  before: z.iso.datetime().optional(),
  kind: z.enum(postKinds).optional(),
});
export type FeedQuery = z.infer<typeof feedQuerySchema>;

export interface CommunityGroup {
  id: string;
  name: string;
  description: string;
  visibility: CommunityVisibility;
}

export interface CommunityGroupAdmin extends CommunityGroup {
  cohortIds: string[];
  postCount: number;
}

export interface PostAuthor {
  id: string;
  name: string;
  role: UserRole;
}

export interface CommunityPost {
  id: string;
  group: { id: string; name: string };
  author: PostAuthor;
  body: string;
  kind: PostKind;
  /** Dúvida com melhor resposta marcada. */
  resolved: boolean;
  /** Quem pode marcar a melhor resposta: autor da dúvida e equipe. */
  canResolve: boolean;
  createdAt: string;
  pinned: boolean;
  /** Total de reações, de qualquer tipo. */
  likeCount: number;
  reactions: Record<Reaction, number>;
  myReaction: Reaction | null;
  commentCount: number;
  likedByMe: boolean;
  canDelete: boolean;
}

export interface CommunityComment {
  id: string;
  author: PostAuthor;
  body: string;
  /** Melhor resposta da dúvida. */
  best: boolean;
  createdAt: string;
  canDelete: boolean;
}

export interface LikeResponse {
  liked: boolean;
  likeCount: number;
  reactions: Record<Reaction, number>;
  myReaction: Reaction | null;
}

export interface FeedResponse {
  /** Só na primeira página. */
  pinned: CommunityPost[];
  posts: CommunityPost[];
  /** Passe em `before` para carregar mais; null quando acabou. */
  nextCursor: string | null;
}
