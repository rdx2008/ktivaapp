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

export const createPostSchema = z.object({
  body: z.string().trim().min(1, 'Escreva alguma coisa').max(5000, 'Use no máximo 5000 caracteres'),
});
export type CreatePostInput = z.infer<typeof createPostSchema>;

export const createCommentSchema = z.object({
  body: z.string().trim().min(1, 'Escreva alguma coisa').max(2000, 'Use no máximo 2000 caracteres'),
});
export type CreateCommentInput = z.infer<typeof createCommentSchema>;

export const likeSchema = z.object({ liked: z.boolean() });
export const pinSchema = z.object({ pinned: z.boolean() });

export const feedQuerySchema = z.object({
  groupId: z.uuid().optional(),
  before: z.iso.datetime().optional(),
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
  createdAt: string;
  pinned: boolean;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  canDelete: boolean;
}

export interface CommunityComment {
  id: string;
  author: PostAuthor;
  body: string;
  createdAt: string;
  canDelete: boolean;
}

export interface FeedResponse {
  /** Só na primeira página. */
  pinned: CommunityPost[];
  posts: CommunityPost[];
  /** Passe em `before` para carregar mais; null quando acabou. */
  nextCursor: string | null;
}
