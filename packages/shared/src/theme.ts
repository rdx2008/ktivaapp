import { z } from 'zod';

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use uma cor no formato #RRGGBB');

export const fontFamilies = ['Inter', 'Poppins', 'Montserrat', 'Lora', 'System'] as const;

/**
 * Tema do tenant guardado como DADO (jsonb), não como CSS.
 * A web converte em variáveis CSS; o app (fase futura) converte em StyleSheet
 * e usa os mesmos valores para ícone/splash no build.
 */
export const themeSchema = z.object({
  primary: hex,
  primaryContrast: hex,
  background: hex,
  surface: hex,
  text: hex,
  mutedText: hex,
  radius: z.number().int().min(0).max(32),
  fontFamily: z.enum(fontFamilies),
  logoUrl: z.url().nullable(),
});

export type Theme = z.infer<typeof themeSchema>;

export const updateThemeSchema = themeSchema.partial();
export type UpdateThemeInput = z.infer<typeof updateThemeSchema>;

export const defaultTheme: Theme = {
  primary: '#6D28D9',
  primaryContrast: '#FFFFFF',
  background: '#0B0B10',
  surface: '#16161F',
  text: '#F4F4F6',
  mutedText: '#A1A1AA',
  radius: 12,
  fontFamily: 'Inter',
  logoUrl: null,
};

/** Mescla o que está salvo com o padrão; valores inválidos caem no padrão. */
export function resolveTheme(raw: unknown): Theme {
  const stored = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const merged: Record<string, unknown> = { ...defaultTheme };
  for (const key of Object.keys(themeSchema.shape) as (keyof Theme)[]) {
    if (!(key in stored)) continue;
    const field = themeSchema.shape[key].safeParse(stored[key]);
    if (field.success) merged[key] = field.data;
  }
  return merged as Theme;
}

const fontStacks: Record<Theme['fontFamily'], string> = {
  Inter: "'Inter', system-ui, sans-serif",
  Poppins: "'Poppins', system-ui, sans-serif",
  Montserrat: "'Montserrat', system-ui, sans-serif",
  Lora: "'Lora', Georgia, serif",
  System: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
};

export function fontStylesheetUrl(font: Theme['fontFamily']): string | null {
  if (font === 'System') return null;
  return `https://fonts.googleapis.com/css2?family=${font}:wght@400;500;600;700&display=swap`;
}

export function themeToCssVars(theme: Theme): Record<string, string> {
  return {
    '--color-primary': theme.primary,
    '--color-primary-contrast': theme.primaryContrast,
    '--color-bg': theme.background,
    '--color-surface': theme.surface,
    '--color-text': theme.text,
    '--color-muted': theme.mutedText,
    '--radius': `${theme.radius}px`,
    '--font-family': fontStacks[theme.fontFamily],
  };
}
