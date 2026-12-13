import { z } from 'zod';

export const integrationProviders = ['hotmart', 'kiwify'] as const;
export type IntegrationProvider = (typeof integrationProviders)[number];
export const providerSchema = z.enum(integrationProviders);

export const PROVIDER_LABELS: Record<IntegrationProvider, string> = { hotmart: 'Hotmart', kiwify: 'Kiwify' };

export const updateIntegrationSchema = z.object({
  /** Hotmart: hottok. Kiwify: token do webhook. null apaga. */
  secret: z.string().trim().min(4, 'Segredo muito curto').max(200).nullable(),
});
export type UpdateIntegrationInput = z.infer<typeof updateIntegrationSchema>;

export const addIntegrationProductSchema = z
  .object({
    externalProductId: z.string().trim().min(1, 'Informe o ID do produto').max(100),
    courseId: z.uuid().optional(),
    cohortId: z.uuid().optional(),
  })
  .refine((v) => Boolean(v.courseId) !== Boolean(v.cohortId), 'Escolha um curso ou uma turma');
export type AddIntegrationProductInput = z.infer<typeof addIntegrationProductSchema>;

export interface IntegrationProductItem {
  id: string;
  externalProductId: string;
  target: { type: 'course' | 'cohort'; id: string; name: string };
}

export interface IntegrationInfo {
  provider: IntegrationProvider;
  /** Endereço para colar na plataforma de vendas. */
  webhookUrl: string;
  hasSecret: boolean;
  products: IntegrationProductItem[];
}

/** granted = acesso liberado; pending = aguardando a pessoa criar a conta; revoked = acesso removido. */
export type WebhookResult = 'granted' | 'pending' | 'revoked' | 'ignored';

export interface WebhookEventItem {
  id: string;
  provider: IntegrationProvider;
  eventType: string;
  externalProductId: string | null;
  email: string | null;
  result: WebhookResult;
  message: string;
  createdAt: string;
}

export interface IntegrationsResponse {
  integrations: IntegrationInfo[];
  events: WebhookEventItem[];
}
