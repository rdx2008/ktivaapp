import { z } from 'zod';

/** Subdomínios que não podem virar slug de cliente. */
export const reservedSlugs = new Set([
  'www', 'api', 'app', 'apps', 'admin', 'painel', 'clientes', 'cliente', 'mail', 'email',
  'suporte', 'ajuda', 'status', 'blog', 'docs', 'static', 'cdn', 'assets', 'dev', 'staging',
]);

const email = z.string().trim().toLowerCase().pipe(z.email('E-mail inválido'));
const password = z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres').max(128);
const personName = z.string().trim().min(2, 'Informe seu nome').max(80);

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Use pelo menos 3 caracteres')
  .max(40, 'Use no máximo 40 caracteres')
  .regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/, 'Use apenas letras minúsculas, números e hífen')
  .refine((s) => !reservedSlugs.has(s), 'Este endereço é reservado');

export const createTenantSchema = z.object({
  platformName: z.string().trim().min(2, 'Informe o nome da plataforma').max(80),
  slug: slugSchema,
  ownerName: personName,
  email,
  password,
});
export type CreateTenantInput = z.infer<typeof createTenantSchema>;

export const signupSchema = z.object({ name: personName, email, password });
export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({ email, password: z.string().min(1, 'Informe a senha') });
export type LoginInput = z.infer<typeof loginSchema>;

export const userRoles = ['owner', 'admin', 'member'] as const;
export type UserRole = (typeof userRoles)[number];

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export interface PublicTenant {
  id: string;
  slug: string;
  name: string;
  theme: import('./theme').Theme;
  /** Cliente suspenso pelo dono da plataforma: a web mostra um aviso no lugar do site. */
  suspended: boolean;
}

export type TenantContextResponse =
  | { platform: true; tenant: null; /** false = cadastro de novas plataformas fechado. */ signupOpen: boolean }
  | { platform: false; tenant: PublicTenant };
