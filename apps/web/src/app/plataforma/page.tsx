import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { PlatformOverview } from '@plataforma/shared';
import { EngajeLogo } from '@/components/EngajeLogo';
import { PlatformAdmin } from '@/components/platform/PlatformAdmin';
import { PlatformLogin } from '@/components/platform/PlatformLogin';
import { StatusScreen } from '@/components/StatusScreen';
import { getTenantContext, serverApi } from '@/lib/server-api';

export const metadata = { title: 'Painel da plataforma', robots: { index: false } };

const platformDomain = process.env.PLATFORM_DOMAIN ?? 'localhost';

/** Painel do dono da plataforma: só existe no domínio principal. */
export default async function PlatformAdminPage() {
  const ctx = await getTenantContext();
  if (!ctx.platform) {
    if ('apiDown' in ctx) return <StatusScreen title="Instabilidade" text="Não conseguimos falar com o servidor. Tente de novo em instantes." />;
    notFound();
  }
  const r = await serverApi<PlatformOverview>('/platform/admin/overview');

  return (
    <>
      <header className="topbar">
        <div className="container">
          <Link href="/" className="brand" aria-label="Engaje.me">
            <EngajeLogo height={34} />
          </Link>
        </div>
      </header>
      {r.status === 200 && r.data ? (
        <main className="container">
          <PlatformAdmin initial={r.data} platformDomain={platformDomain} />
        </main>
      ) : (
        <main className="auth-wrap">
          <PlatformLogin />
        </main>
      )}
    </>
  );
}
