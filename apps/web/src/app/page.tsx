import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { CatalogResponse, CourseDetail, GamificationSummary, LeaderboardResponse, TodayResponse } from '@plataforma/shared';
import { CreateTenantForm } from '@/components/CreateTenantForm';
import { EngajeLogo } from '@/components/EngajeLogo';
import { Showcase } from '@/components/courses/Showcase';
import { Trail } from '@/components/courses/Trail';
import { StatusScreen } from '@/components/StatusScreen';
import { TenantHeader } from '@/components/TenantHeader';
import { getMe, getTenantContext, serverApi } from '@/lib/server-api';

const platformDomain = process.env.PLATFORM_DOMAIN ?? 'localhost';

export default async function Home({ searchParams }: { searchParams: Promise<{ curso?: string }> }) {
  const ctx = await getTenantContext();

  if (ctx.platform) return <PlatformHome signupOpen={ctx.signupOpen} />;
  if (!ctx.tenant) {
    if ('apiDown' in ctx) {
      return <StatusScreen title="Instabilidade" text="Não conseguimos falar com o servidor. Tente de novo em instantes." />;
    }
    notFound();
  }

  const tenant = ctx.tenant;
  if (tenant.suspended) return null; // o layout já mostra o aviso de suspensão
  const [me, catalogRes] = await Promise.all([getMe(), serverApi<CatalogResponse>('/courses')]);
  const catalog: CatalogResponse = catalogRes.data ?? { continueWatching: [], courses: [] };
  const isStaff = me?.role === 'owner' || me?.role === 'admin';

  // Quem já tem algum curso abre direto na trilha: o caminho do curso e a próxima aula.
  const mine = me ? catalog.courses.filter((c) => c.hasAccess && c.lessonCount > 0) : [];
  if (me && mine.length > 0) {
    const wanted = (await searchParams).curso;
    const courseId = mine.find((c) => c.id === wanted)?.id ?? mine.find((c) => c.id === catalog.continueWatching[0]?.course.id)?.id ?? mine[0].id;
    const [courseRes, summaryRes, boardRes, todayRes] = await Promise.all([
      serverApi<{ course: CourseDetail }>(`/courses/${courseId}`),
      serverApi<GamificationSummary>('/gamification/me'),
      serverApi<LeaderboardResponse>('/gamification/leaderboard?period=week'),
      serverApi<TodayResponse>('/gamification/today'),
    ]);
    const course = courseRes.data?.course;
    if (course) {
      const next = course.modules.flatMap((m) => m.lessons).find((l) => !l.completed && !l.locked);
      return (
        <>
          <TenantHeader tenant={tenant} me={me} />
          <main className="container wide">
            <header className="page-head">
              <h1 className="page-title">{next ? `Seu próximo passo, ${me.name.split(' ')[0]}` : `Trilha concluída, ${me.name.split(' ')[0]}`}</h1>
              <p className="muted">{next ? course.title : 'Escolha outro curso para continuar.'}</p>
            </header>
            <Trail course={course} mine={mine} summary={summaryRes.data} board={boardRes.data} today={todayRes.data} />
          </main>
        </>
      );
    }
  }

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

        <Showcase catalog={catalog} me={me} isStaff={isStaff} />
      </main>
    </>
  );
}

function PlatformHome({ signupOpen }: { signupOpen: boolean }) {
  return (
    <>
      <header className="topbar">
        <div className="container">
          <Link href="/" className="brand" aria-label="Engaje.me">
            <EngajeLogo height={34} />
          </Link>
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
          {signupOpen ? (
            <CreateTenantForm platformDomain={platformDomain} />
          ) : (
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Cadastro por convite</h2>
              <p className="muted" style={{ marginBottom: 0 }}>
                No momento, novas plataformas são criadas pela nossa equipe. Fale com a gente para ter a sua.
              </p>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
