import type { CSSProperties, ReactNode } from 'react';
import type { Metadata } from 'next';
import { defaultTheme, fontStylesheetUrl, themeToCssVars, type Theme } from '@plataforma/shared';
import { StatusScreen } from '@/components/StatusScreen';
import { getTenantContext } from '@/lib/server-api';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const ctx = await getTenantContext();
  if (ctx.tenant) return { title: { default: ctx.tenant.name, template: `%s · ${ctx.tenant.name}` } };
  // A marca Engaje.me só aparece no domínio principal; os sites dos clientes são white-label.
  if (ctx.platform) {
    return {
      title: 'Engaje.me: cursos, comunidade e gamificação com a sua marca',
      description:
        'Troque a área de membros genérica, o grupo de WhatsApp e o Drive por uma plataforma com a sua marca.',
      icons: { icon: '/engajeme-icone.svg' },
    };
  }
  return { title: 'Página não encontrada' };
}

/** Identidade do Engaje.me, usada só no domínio principal. */
const platformTheme: Theme = {
  ...defaultTheme,
  primary: '#FF5A3C',
  primaryContrast: '#14121F',
  background: '#14121F',
  surface: '#1E1B2C',
  fontFamily: 'Poppins',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const ctx = await getTenantContext();
  const theme = ctx.tenant?.theme ?? (ctx.platform ? platformTheme : defaultTheme);
  const fontUrl = fontStylesheetUrl(theme.fontFamily);

  return (
    <html lang="pt-BR">
      <head>
        {ctx.tenant && (
          <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&display=swap" />
        )}
        {fontUrl && (
          <>
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
            <link rel="stylesheet" href={fontUrl} />
          </>
        )}
      </head>
      <body
        style={{ ...themeToCssVars(theme), ...(ctx.tenant ? { '--font-display': "'Bricolage Grotesque', var(--font-family)" } : {}) } as CSSProperties}
      >
        {/* Cliente suspenso pelo dono da plataforma: nenhuma página dele abre. */}
        {ctx.tenant?.suspended ? (
          <StatusScreen title="Plataforma indisponível" text="Este endereço está temporariamente fora do ar. Fale com o responsável pela plataforma." />
        ) : (
          children
        )}
      </body>
    </html>
  );
}
