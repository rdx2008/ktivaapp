import { z } from 'zod';

export const platformLoginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Informe o e-mail'),
  password: z.string().min(1, 'Informe a senha'),
});
export type PlatformLoginInput = z.infer<typeof platformLoginSchema>;

export const platformSettingsSchema = z.object({ signupOpen: z.boolean() });
export type PlatformSettings = z.infer<typeof platformSettingsSchema>;

export const suspendTenantSchema = z.object({ suspended: z.boolean() });

export interface PlatformTenantItem {
  id: string;
  name: string;
  slug: string;
  /** Endereço completo do site do cliente. */
  url: string;
  owner: { name: string; email: string } | null;
  memberCount: number;
  courseCount: number;
  postCount: number;
  suspended: boolean;
  createdAt: string;
}

export interface PlatformOverview {
  adminEmail: string;
  settings: PlatformSettings;
  tenants: PlatformTenantItem[];
}
