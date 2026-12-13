import type { CSSProperties, ReactNode } from 'react';
import type { Metadata } from 'next';
import { defaultTheme, fontStylesheetUrl, themeToCssVars } from '@plataforma/shared';
import { getTenantContext } from '@/lib/server-api';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const ctx = await getTenantContext();
  if (ctx.tenant) return { title: { default: ctx.tenant.name, template: `%s · ${ctx.tenant.name}` } };
  return { title: 'Plataforma: seu app, sua comunidade, sua marca' };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const ctx = await getTenantContext();
  const theme = ctx.tenant?.theme ?? defaultTheme;
  const fontUrl = fontStylesheetUrl(theme.fontFamily);

  return (
    <html lang="pt-BR">
      <head>
        {fontUrl && (
          <>
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
            <link rel="stylesheet" href={fontUrl} />
          </>
        )}
      </head>
      <body style={themeToCssVars(theme) as CSSProperties}>{children}</body>
    </html>
  );
}
