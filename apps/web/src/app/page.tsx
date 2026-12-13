import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CreateTenantForm } from '@/components/CreateTenantForm';
import { StatusScreen } from '@/components/StatusScreen';
import { TenantHeader } from '@/components/TenantHeader';
import { getMe, getTenantContext } from '@/lib/server-api';

const platformDomain = process.env.PLATFORM_DOMAIN ?? 'localhost';

export default async function Home() {
  const ctx = await getTenantContext();

  if (ctx.platform) return <PlatformHome />;
  if (!ctx.tenant) {
    if ('apiDown' in ctx) {
      return <StatusScreen title="Instabilidade" text="Não conseguimos falar com o servidor. Tente de novo em instantes." />;
    }
    notFound();
  }

  const tenant = ctx.tenant;
  const me = await getMe();

  return (
    <>
      <TenantHeader tenant={tenant} me={me} />
      <main className="container">
        <section className="hero">
          <span className="eyebrow">{me ? 'Sua área' : 'Área de membros'}</span>
          <h1>
            {me ? (
              <>
                Bom te ver, <span className="accent">{me.name.split(' ')[0]}</span>.
              </>
            ) : (
              <>
                Bem-vindo à <span className="accent">{tenant.name}</span>
              </>
            )}
          </h1>
          <p>
            {me
              ? 'Seus cursos, sua comunidade e suas conquistas vão aparecer aqui.'
              : 'Cursos, comunidade e mentorias em um só lugar.'}
          </p>
          {!me && (
            <div style={{ display: 'flex', gap: 10, marginTop: 24 }}>
              <Link className="btn" href="/cadastro">
                Criar minha conta
              </Link>
              <Link className="btn btn-ghost" href="/entrar">
                Já tenho conta
              </Link>
            </div>
          )}
        </section>

        <section style={{ paddingBottom: 72 }}>
          <h2 style={{ fontSize: '1.2rem' }}>Em breve</h2>
          <div className="grid-3">
            {[
              ['Cursos e trilhas', 'Vitrine estilo streaming com progresso e certificado.'],
              ['Comunidade', 'Feed e grupos por turma.'],
              ['Conquistas', 'Pontos, níveis e selos que liberam conteúdo.'],
            ].map(([t, d]) => (
              <div className="card" key={t}>
                <div className="placeholder-thumb" />
                <strong>{t}</strong>
                <div className="muted small">{d}</div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}

function PlatformHome() {
  return (
    <>
      <header className="topbar">
        <div className="container">
          <span className="brand">
            <span className="brand-mark" aria-hidden>
              P
            </span>
            Plataforma
          </span>
        </div>
      </header>
      <main className="container">
        <div className="hero">
          <span className="eyebrow">App próprio · Comunidade · Gamificação</span>
        </div>
        <div className="split">
          <div>
            <h1 style={{ fontSize: 'clamp(2rem, 5vw, 3.2rem)', lineHeight: 1.1, margin: '0 0 16px', letterSpacing: '-0.02em' }}>
              Sua área de membros, comunidade e cursos com <span className="accent">a sua marca</span>.
            </h1>
            <p className="muted" style={{ fontSize: '1.1rem', marginTop: 0 }}>
              Troque o grupo de WhatsApp, a área de membros genérica e o Google Drive por uma plataforma única, no
              seu endereço e com as suas cores.
            </p>
            <div className="features">
              {[
                ['Sua marca', 'Cores, fontes, logo e endereço próprios.'],
                ['Cursos', 'Vitrine estilo streaming.'],
                ['Comunidade', 'Feed e grupos por turma.'],
                ['Gamificação', 'Pontos, níveis e conquistas.'],
              ].map(([t, d]) => (
                <div className="feature" key={t}>
                  <strong>{t}</strong>
                  <small>{d}</small>
                </div>
              ))}
            </div>
          </div>
          <CreateTenantForm platformDomain={platformDomain} />
        </div>
      </main>
    </>
  );
}
