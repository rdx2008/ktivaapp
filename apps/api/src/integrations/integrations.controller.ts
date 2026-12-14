import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
  type RawBodyRequest,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  addIntegrationProductSchema,
  providerSchema,
  updateIntegrationSchema,
  type AddIntegrationProductInput,
  type IntegrationProvider,
  type UpdateIntegrationInput,
} from '@plataforma/shared';
import { AuthGuard, Roles } from '../auth/auth.guard';
import { Ctx, type RequestContext } from '../common/request-context';
import { ZodPipe } from '../common/zod.pipe';
import { IntegrationsService } from './integrations.service';

const Provider = () => new ZodPipe(providerSchema);

/** Configuração das integrações: só dono e administradores. */
@Controller('admin')
@UseGuards(AuthGuard)
@Roles('owner', 'admin')
export class IntegrationsAdminController {
  constructor(private readonly integrations: IntegrationsService) {}

  @Get('integrations')
  overview(@Ctx() ctx: RequestContext) {
    return this.integrations.overview(ctx.tenant!.id, ctx.host);
  }

  @Put('integrations/:provider')
  async update(
    @Ctx() ctx: RequestContext,
    @Param('provider', Provider()) provider: IntegrationProvider,
    @Body(new ZodPipe(updateIntegrationSchema)) body: UpdateIntegrationInput,
  ) {
    await this.integrations.setSecret(ctx.tenant!.id, provider, body.secret);
    return this.integrations.overview(ctx.tenant!.id, ctx.host);
  }

  @Post('integrations/:provider/rotate-key')
  @HttpCode(200)
  async rotate(@Ctx() ctx: RequestContext, @Param('provider', Provider()) provider: IntegrationProvider) {
    await this.integrations.rotateKey(ctx.tenant!.id, provider);
    return this.integrations.overview(ctx.tenant!.id, ctx.host);
  }

  @Post('integrations/:provider/products')
  @HttpCode(200)
  async addProduct(
    @Ctx() ctx: RequestContext,
    @Param('provider', Provider()) provider: IntegrationProvider,
    @Body(new ZodPipe(addIntegrationProductSchema)) body: AddIntegrationProductInput,
  ) {
    await this.integrations.addProduct(ctx.tenant!.id, provider, body);
    return this.integrations.overview(ctx.tenant!.id, ctx.host);
  }

  @Delete('integration-products/:id')
  @HttpCode(200)
  async removeProduct(@Ctx() ctx: RequestContext, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    await this.integrations.removeProduct(ctx.tenant!.id, id);
    return this.integrations.overview(ctx.tenant!.id, ctx.host);
  }
}

/** Entrada pública dos webhooks. Quem autentica é a chave da URL e, se cadastrado, o segredo. */
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly integrations: IntegrationsService) {}

  @Post(':provider/:key')
  @HttpCode(200)
  async receive(
    @Ctx() ctx: RequestContext,
    @Param('provider', Provider()) provider: IntegrationProvider,
    @Param('key') key: string,
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-hotmart-hottok') hottok?: string,
    @Query('signature') signature?: string,
  ) {
    if (!ctx.tenant || ctx.tenant.suspendedAt) throw new NotFoundException('Webhook não encontrado');
    const out = await this.integrations.receive(ctx.tenant.id, provider, key, {
      body: req.body,
      rawBody: req.rawBody,
      hottok,
      signature: typeof signature === 'string' ? signature : undefined,
    });
    return { ok: true, ...out };
  }
}
