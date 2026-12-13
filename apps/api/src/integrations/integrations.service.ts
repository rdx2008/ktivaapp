import { BadRequestException, Inject, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  and,
  cohortMembers,
  cohorts,
  courses,
  desc,
  enrollments,
  eq,
  inArray,
  integrationProducts,
  integrations,
  pendingGrants,
  users,
  webhookEvents,
  type Database,
  type IntegrationRow,
  type UserRow,
} from '@plataforma/db';
import {
  integrationProviders,
  type AddIntegrationProductInput,
  type IntegrationInfo,
  type IntegrationProvider,
  type IntegrationsResponse,
  type WebhookResult,
} from '@plataforma/shared';
import { publicUrlForHost } from '../config';
import { DB } from '../database.module';

type Action = 'grant' | 'revoke' | 'ignore';

/** O que cada evento faz. Eventos fora da lista são registrados e ignorados. */
const ACTIONS: Record<IntegrationProvider, Record<string, Action>> = {
  hotmart: {
    PURCHASE_APPROVED: 'grant',
    PURCHASE_COMPLETE: 'grant',
    PURCHASE_REFUNDED: 'revoke',
    PURCHASE_CHARGEBACK: 'revoke',
  },
  kiwify: {
    order_approved: 'grant',
    subscription_renewed: 'grant',
    order_refunded: 'revoke',
    chargeback: 'revoke',
  },
};

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

/** Lê só o que interessa do corpo, aceitando as variações de nome de cada plataforma. */
export function parseWebhook(provider: IntegrationProvider, body: unknown) {
  const b = obj(body);
  if (provider === 'hotmart') {
    const data = obj(b.data);
    return {
      eventType: str(b.event) ?? 'desconhecido',
      productId: str(obj(data.product).id),
      email: str(obj(data.buyer).email) ?? str(obj(data.subscriber).email),
    };
  }
  const product = obj(b.Product ?? b.product);
  const customer = obj(b.Customer ?? b.customer);
  return {
    eventType: str(b.webhook_event_type) ?? 'desconhecido',
    productId: str(product.product_id) ?? str(product.id) ?? str(b.product_id),
    email: str(customer.email),
  };
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

@Injectable()
export class IntegrationsService {
  constructor(@Inject(DB) private readonly db: Database) {}

  /* ═════════════════════════════ PAINEL ═════════════════════════════ */

  async overview(tenantId: string, host: string): Promise<IntegrationsResponse> {
    const rows = await Promise.all(integrationProviders.map((p) => this.ensure(tenantId, p)));
    const [products, events] = await Promise.all([
      this.db
        .select({ p: integrationProducts, courseTitle: courses.title, cohortName: cohorts.name })
        .from(integrationProducts)
        .leftJoin(courses, eq(integrationProducts.courseId, courses.id))
        .leftJoin(cohorts, eq(integrationProducts.cohortId, cohorts.id))
        .where(eq(integrationProducts.tenantId, tenantId))
        .orderBy(integrationProducts.createdAt),
      this.db.select().from(webhookEvents).where(eq(webhookEvents.tenantId, tenantId)).orderBy(desc(webhookEvents.createdAt)).limit(30),
    ]);
    const infos: IntegrationInfo[] = rows.map((i) => ({
      provider: i.provider,
      webhookUrl: `${publicUrlForHost(host)}/api/webhooks/${i.provider}/${i.urlKey}`,
      hasSecret: Boolean(i.secret),
      products: products
        .filter(({ p }) => p.provider === i.provider)
        .map(({ p, courseTitle, cohortName }) => ({
          id: p.id,
          externalProductId: p.externalProductId,
          target: p.courseId
            ? { type: 'course' as const, id: p.courseId, name: courseTitle ?? '' }
            : { type: 'cohort' as const, id: p.cohortId!, name: cohortName ?? '' },
        })),
    }));
    return {
      integrations: infos,
      events: events.map((e) => ({
        id: e.id,
        provider: e.provider,
        eventType: e.eventType,
        externalProductId: e.externalProductId,
        email: e.email,
        result: e.result as WebhookResult,
        message: e.message,
        createdAt: e.createdAt.toISOString(),
      })),
    };
  }

  async setSecret(tenantId: string, provider: IntegrationProvider, secret: string | null) {
    const i = await this.ensure(tenantId, provider);
    await this.db.update(integrations).set({ secret }).where(eq(integrations.id, i.id));
  }

  /** Troca a chave da URL: o endereço antigo para de funcionar na hora. */
  async rotateKey(tenantId: string, provider: IntegrationProvider) {
    const i = await this.ensure(tenantId, provider);
    await this.db.update(integrations).set({ urlKey: newKey() }).where(eq(integrations.id, i.id));
  }

  async addProduct(tenantId: string, provider: IntegrationProvider, input: AddIntegrationProductInput) {
    if (input.courseId) {
      const [c] = await this.db.select({ id: courses.id }).from(courses).where(and(eq(courses.tenantId, tenantId), eq(courses.id, input.courseId)));
      if (!c) throw new BadRequestException('Curso não encontrado');
    } else {
      const [c] = await this.db.select({ id: cohorts.id }).from(cohorts).where(and(eq(cohorts.tenantId, tenantId), eq(cohorts.id, input.cohortId!)));
      if (!c) throw new BadRequestException('Turma não encontrada');
    }
    const existing = await this.mappings(tenantId, provider, input.externalProductId);
    if (existing.some((m) => (m.courseId ?? null) === (input.courseId ?? null) && (m.cohortId ?? null) === (input.cohortId ?? null))) {
      throw new BadRequestException('Este produto já libera esse curso ou turma');
    }
    await this.db.insert(integrationProducts).values({
      tenantId,
      provider,
      externalProductId: input.externalProductId,
      courseId: input.courseId ?? null,
      cohortId: input.cohortId ?? null,
    });
  }

  async removeProduct(tenantId: string, id: string) {
    const r = await this.db
      .delete(integrationProducts)
      .where(and(eq(integrationProducts.tenantId, tenantId), eq(integrationProducts.id, id)))
      .returning({ id: integrationProducts.id });
    if (!r.length) throw new NotFoundException('Vínculo não encontrado');
  }

  /* ═════════════════════════════ WEBHOOK ═════════════════════════════ */

  async receive(
    tenantId: string,
    provider: IntegrationProvider,
    urlKey: string,
    req: { body: unknown; rawBody?: Buffer; hottok?: string; signature?: string },
  ): Promise<{ result: WebhookResult; message: string }> {
    const [i] = await this.db
      .select()
      .from(integrations)
      .where(and(eq(integrations.tenantId, tenantId), eq(integrations.provider, provider)))
      .limit(1);
    if (!i || !safeEqual(i.urlKey, urlKey)) throw new NotFoundException('Webhook não encontrado');
    this.checkSecret(i, req);

    const { eventType, productId, email: rawEmail } = parseWebhook(provider, req.body);
    const email = rawEmail?.toLowerCase() ?? null;
    const action = ACTIONS[provider][eventType] ?? 'ignore';

    let out: { result: WebhookResult; message: string };
    if (action === 'ignore') out = { result: 'ignored', message: 'Evento sem ação configurada' };
    else if (!productId || !email) out = { result: 'ignored', message: 'Evento sem produto ou e-mail do comprador' };
    else if (action === 'grant') out = await this.grant(tenantId, provider, productId, email);
    else out = await this.revoke(tenantId, provider, productId, email);

    await this.db.insert(webhookEvents).values({
      tenantId,
      provider,
      eventType: eventType.slice(0, 80),
      externalProductId: productId?.slice(0, 100) ?? null,
      email: email?.slice(0, 200) ?? null,
      result: out.result,
      message: out.message,
    });
    return out;
  }

  /** Chamado no cadastro: libera o que a pessoa comprou antes de ter conta. */
  async applyPending(tenantId: string, user: UserRow): Promise<void> {
    const pending = await this.db
      .select()
      .from(pendingGrants)
      .where(and(eq(pendingGrants.tenantId, tenantId), eq(pendingGrants.email, user.email)));
    for (const p of pending) {
      await this.giveAccess(tenantId, p.provider, p.externalProductId, user.id);
    }
    if (pending.length) {
      await this.db.delete(pendingGrants).where(and(eq(pendingGrants.tenantId, tenantId), eq(pendingGrants.email, user.email)));
    }
  }

  /* ═════════════════════════════ helpers ═════════════════════════════ */

  private checkSecret(i: IntegrationRow, req: { rawBody?: Buffer; hottok?: string; signature?: string }) {
    if (!i.secret) return; // sem segredo cadastrado, a chave da URL é a única conferência
    if (i.provider === 'hotmart') {
      if (!req.hottok || !safeEqual(req.hottok, i.secret)) throw new UnauthorizedException('Hottok inválido');
      return;
    }
    // Kiwify: HMAC-SHA1 do corpo exatamente como chegou, em hexadecimal, no parâmetro ?signature=
    const expected = createHmac('sha1', i.secret).update(req.rawBody ?? Buffer.alloc(0)).digest('hex');
    if (!req.signature || !safeEqual(req.signature.toLowerCase(), expected)) throw new UnauthorizedException('Assinatura inválida');
  }

  private async grant(tenantId: string, provider: IntegrationProvider, productId: string, email: string) {
    const maps = await this.mappings(tenantId, provider, productId);
    if (!maps.length) return { result: 'ignored' as const, message: 'Produto não vinculado a curso ou turma' };
    const [user] = await this.db.select({ id: users.id }).from(users).where(and(eq(users.tenantId, tenantId), eq(users.email, email))).limit(1);
    if (!user) {
      await this.db.insert(pendingGrants).values({ tenantId, email, provider, externalProductId: productId }).onConflictDoNothing();
      return { result: 'pending' as const, message: 'Comprador ainda sem conta: acesso liberado quando se cadastrar com este e-mail' };
    }
    await this.giveAccess(tenantId, provider, productId, user.id);
    return { result: 'granted' as const, message: 'Acesso liberado' };
  }

  private async revoke(tenantId: string, provider: IntegrationProvider, productId: string, email: string) {
    await this.db
      .delete(pendingGrants)
      .where(
        and(
          eq(pendingGrants.tenantId, tenantId),
          eq(pendingGrants.email, email),
          eq(pendingGrants.provider, provider),
          eq(pendingGrants.externalProductId, productId),
        ),
      );
    const maps = await this.mappings(tenantId, provider, productId);
    const [user] = await this.db.select({ id: users.id }).from(users).where(and(eq(users.tenantId, tenantId), eq(users.email, email))).limit(1);
    if (user && maps.length) {
      const courseIds = maps.flatMap((m) => (m.courseId ? [m.courseId] : []));
      const cohortIds = maps.flatMap((m) => (m.cohortId ? [m.cohortId] : []));
      // Só remove o que veio desta plataforma: matrícula manual do dono continua valendo.
      if (courseIds.length) {
        await this.db
          .delete(enrollments)
          .where(and(eq(enrollments.userId, user.id), eq(enrollments.source, provider), inArray(enrollments.courseId, courseIds)));
      }
      if (cohortIds.length) {
        await this.db
          .delete(cohortMembers)
          .where(and(eq(cohortMembers.userId, user.id), eq(cohortMembers.source, provider), inArray(cohortMembers.cohortId, cohortIds)));
      }
    }
    return { result: 'revoked' as const, message: 'Acesso removido' };
  }

  private async giveAccess(tenantId: string, provider: IntegrationProvider, productId: string, userId: string) {
    for (const m of await this.mappings(tenantId, provider, productId)) {
      if (m.courseId) {
        await this.db.insert(enrollments).values({ tenantId, courseId: m.courseId, userId, source: provider }).onConflictDoNothing();
      } else if (m.cohortId) {
        await this.db.insert(cohortMembers).values({ tenantId, cohortId: m.cohortId, userId, source: provider }).onConflictDoNothing();
      }
    }
  }

  private mappings(tenantId: string, provider: IntegrationProvider, productId: string) {
    return this.db
      .select()
      .from(integrationProducts)
      .where(
        and(
          eq(integrationProducts.tenantId, tenantId),
          eq(integrationProducts.provider, provider),
          eq(integrationProducts.externalProductId, productId),
        ),
      );
  }

  private async ensure(tenantId: string, provider: IntegrationProvider): Promise<IntegrationRow> {
    await this.db.insert(integrations).values({ tenantId, provider, urlKey: newKey() }).onConflictDoNothing();
    const [i] = await this.db.select().from(integrations).where(and(eq(integrations.tenantId, tenantId), eq(integrations.provider, provider))).limit(1);
    return i;
  }
}

const newKey = () => randomBytes(24).toString('base64url');
