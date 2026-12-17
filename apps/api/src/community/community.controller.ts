import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import {
  bestSchema,
  createCommentSchema,
  createGroupSchema,
  createPostSchema,
  feedQuerySchema,
  likeSchema,
  pinSchema,
  updateGroupSchema,
  type CreateCommentInput,
  type CreateGroupInput,
  type CreatePostInput,
  type FeedQuery,
  type LikeInput,
  type UpdateGroupInput,
} from '@plataforma/shared';
import { AuthGuard, Roles } from '../auth/auth.guard';
import { Ctx, CurrentAuth, type AuthContext, type RequestContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';
import { CommunityService } from './community.service';

const Id = () => new ParseUUIDPipe({ version: '4' });

/** Comunidade: só para membros logados. O acesso a cada grupo é decidido no serviço. */
@Controller('community')
@UseGuards(AuthGuard)
export class CommunityController {
  constructor(private readonly community: CommunityService) {}

  @Get('groups')
  async groups(@Ctx() ctx: RequestContext, @CurrentAuth() a: AuthContext) {
    return { groups: await this.community.groupsFor(ctx.tenant!.id, a.user) };
  }

  @Get('feed')
  feed(@Ctx() ctx: RequestContext, @CurrentAuth() a: AuthContext, @Query(new ZodPipe(feedQuerySchema)) q: FeedQuery) {
    return this.community.feed(ctx.tenant!.id, a.user, q);
  }

  @Post('groups/:id/posts')
  async createPost(
    @Ctx() ctx: RequestContext,
    @CurrentAuth() a: AuthContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(createPostSchema)) body: CreatePostInput,
  ) {
    return { post: await this.community.createPost(ctx.tenant!.id, a.user, id, body.body, body.kind) };
  }

  @Delete('posts/:id')
  @HttpCode(200)
  async deletePost(@Ctx() ctx: RequestContext, @CurrentAuth() a: AuthContext, @Param('id', Id()) id: string) {
    await this.community.deletePost(ctx.tenant!.id, a.user, id);
    return { ok: true };
  }

  @Put('posts/:id/like')
  like(
    @Ctx() ctx: RequestContext,
    @CurrentAuth() a: AuthContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(likeSchema)) body: LikeInput,
  ) {
    return this.community.setLike(ctx.tenant!.id, a.user, id, body.liked, body.reaction);
  }

  @Put('posts/:id/pin')
  @Roles('owner', 'admin')
  pin(
    @Ctx() ctx: RequestContext,
    @CurrentAuth() a: AuthContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(pinSchema)) body: { pinned: boolean },
  ) {
    return this.community.setPinned(ctx.tenant!.id, a.user, id, body.pinned);
  }

  @Get('posts/:id/comments')
  async comments(@Ctx() ctx: RequestContext, @CurrentAuth() a: AuthContext, @Param('id', Id()) id: string) {
    return { comments: await this.community.listComments(ctx.tenant!.id, a.user, id) };
  }

  @Post('posts/:id/comments')
  async createComment(
    @Ctx() ctx: RequestContext,
    @CurrentAuth() a: AuthContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(createCommentSchema)) body: CreateCommentInput,
  ) {
    return { comments: await this.community.createComment(ctx.tenant!.id, a.user, id, body.body) };
  }

  @Put('comments/:id/best')
  async best(
    @Ctx() ctx: RequestContext,
    @CurrentAuth() a: AuthContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(bestSchema)) body: { best: boolean },
  ) {
    return { comments: await this.community.setBest(ctx.tenant!.id, a.user, id, body.best) };
  }

  @Delete('comments/:id')
  async deleteComment(@Ctx() ctx: RequestContext, @CurrentAuth() a: AuthContext, @Param('id', Id()) id: string) {
    return { comments: await this.community.deleteComment(ctx.tenant!.id, a.user, id) };
  }
}

/** Gestão dos grupos: dono e administradores. */
@Controller('admin/community')
@UseGuards(AuthGuard)
@Roles('owner', 'admin')
export class CommunityAdminController {
  constructor(private readonly community: CommunityService) {}

  @Get('groups')
  async list(@Ctx() ctx: RequestContext) {
    return { groups: await this.community.listAdminGroups(ctx.tenant!.id) };
  }

  @Post('groups')
  async create(@Ctx() ctx: RequestContext, @Body(new ZodPipe(createGroupSchema)) body: CreateGroupInput) {
    return { groups: await this.community.createGroup(ctx.tenant!.id, body) };
  }

  @Patch('groups/:id')
  async update(
    @Ctx() ctx: RequestContext,
    @Param('id', Id()) id: string,
    @Body(new ZodPipe(updateGroupSchema)) body: UpdateGroupInput,
  ) {
    return { groups: await this.community.updateGroup(ctx.tenant!.id, id, body) };
  }

  @Delete('groups/:id')
  async remove(@Ctx() ctx: RequestContext, @Param('id', Id()) id: string) {
    return { groups: await this.community.deleteGroup(ctx.tenant!.id, id) };
  }
}
