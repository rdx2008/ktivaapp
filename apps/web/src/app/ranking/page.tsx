import Link from 'next/link';
import { redirect } from 'next/navigation';
import { POINTS, POINT_LABELS, type ActivityStats, type GamificationSummary, type LeaderboardResponse } from '@plataforma/shared';
import { ProgressBar } from '@/components/courses/ProgressBar';
import { TenantHeader } from '@/components/TenantHeader';
import { requireTenant } from '@/lib/guards';
import { getMe, serverApi } from '@/lib/server-api';

export const metadata = { title: 'Ranking' };

const METRICS = Object.keys(POINTS) as (keyof ActivityStats)[];
const pts = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'ponto' : 'pontos'}`;

export default async function RankingPage({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  const t = await requireTenant();
  if (t.screen) return t.screen;
  const me = await getMe();
  if (!me) redirect('/entrar');

  const wanted = (await searchParams).periodo;
  const period = wanted === '30d' ? '30d' : wanted === 'geral' ? 'all' : 'week';
  const [summaryRes, boardRes] = await Promise.all([
    serverApi<GamificationSummary>('/gamification/me'),
    serverApi<LeaderboardResponse>(`/gamification/leaderboard?period=${period}`),
  ]);
  const summary = summaryRes.data;
  const board = boardRes.data;
  const isStaff = me.role === 'owner' || me.role === 'admin';
  const unlocked = summary?.achievements.filter((a) => a.unlocked).length ?? 0;
  const meOutsideTop = board?.me && !board.entries.some((e) => e.isMe) ? board.me : null;

  return (
    <>
      <TenantHeader tenant={t.tenant} me={me} />
      <main className="container ranking">
        {!summary || !board ? (
          <p className="empty">Não foi possível carregar o ranking agora. Tente de novo em instantes.</p>
        ) : (
          <>
            <section className="card level-card">
              <div className="level-badge" aria-hidden>
                {summary.level.number}
              </div>
              <div className="level-main">
                <p className="eyebrow">Nível {summary.level.number}</p>
                <h1>{summary.level.name}</h1>
                <p className="level-points">{pts(summary.points)}</p>
                <ProgressBar value={summary.level.progressPercent} />
                <p className="muted small">
                  {summary.level.nextMin === null
                    ? 'Você chegou ao nível máximo.'
                    : `Faltam ${pts(summary.level.nextMin - summary.points)} para ${summary.level.nextName}.`}
                </p>
              </div>
            </section>

            <div className="ranking-grid">
              <section className="card">
                <div className="section-head">
                  <h2 className="card-title">{period === 'week' ? 'Liga da semana' : 'Ranking'}</h2>
                  <nav className="tabs ranking-tabs" aria-label="Período">
                    <Link href="/ranking" className={`tab ${period === 'week' ? 'active' : ''}`}>
                      Semana
                    </Link>
                    <Link href="/ranking?periodo=30d" className={`tab ${period === '30d' ? 'active' : ''}`}>
                      30 dias
                    </Link>
                    <Link href="/ranking?periodo=geral" className={`tab ${period === 'all' ? 'active' : ''}`}>
                      Geral
                    </Link>
                  </nav>
                </div>
                {board.week && (
                  <p className="league-head small muted">
                    <span>Todo mundo recomeça do zero na segunda. Os 3 primeiros formam o pódio.</span>
                    <strong>
                      {board.week.daysLeft === 0 ? 'Termina hoje, às 23h59' : board.week.daysLeft === 1 ? 'Falta 1 dia' : `Faltam ${board.week.daysLeft} dias`}
                    </strong>
                  </p>
                )}
                {board.entries.length === 0 ? (
                  <p className="empty">
                    {period === 'week'
                      ? 'Ninguém pontuou esta semana. Conclua uma aula e saia na frente.'
                      : period === '30d'
                        ? 'Ninguém pontuou nos últimos 30 dias.'
                        : 'Ninguém pontuou ainda. Conclua uma aula ou publique na comunidade.'}
                  </p>
                ) : (
                  <ol className="rank-list">
                    {board.entries.flatMap((e) => [
                      period === 'week' && e.position === 4 ? (
                        <li key="corte" className="rank-cut" aria-hidden>
                          pódio acima desta linha
                        </li>
                      ) : null,
                      <li key={e.user.id} className={`rank-row ${e.isMe ? 'is-me' : ''}`}>
                        <span className={`rank-pos ${e.position <= 3 ? 'top' : ''}`}>{e.position}º</span>
                        <span className="rank-name">
                          {e.user.name}
                          {e.isMe && <span className="badge">você</span>}
                        </span>
                        <span className="muted small rank-level">{e.levelName}</span>
                        <strong className="rank-points">{e.points.toLocaleString('pt-BR')}</strong>
                      </li>,
                    ])}
                    {meOutsideTop && (
                      <li className="rank-row is-me rank-gap">
                        <span className="rank-pos">{meOutsideTop.position}º</span>
                        <span className="rank-name">
                          {meOutsideTop.user.name}
                          <span className="badge">você</span>
                        </span>
                        <span className="muted small rank-level">{meOutsideTop.levelName}</span>
                        <strong className="rank-points">{meOutsideTop.points.toLocaleString('pt-BR')}</strong>
                      </li>
                    )}
                  </ol>
                )}
                {isStaff && <p className="muted small">A equipe (dono e administradores) não aparece no ranking.</p>}
              </section>

              <div className="stack">
                {board.week && board.week.lastPodium.length > 0 && (
                  <section className="card">
                    <h2 className="card-title">Pódio da semana passada</h2>
                    <ol className="last-podium">
                      {board.week.lastPodium.map((w) => (
                        <li key={w.position}>
                          <span className="rank-pos top">{w.position}º</span>
                          <span>{w.name}</span>
                          <strong>{w.points.toLocaleString('pt-BR')}</strong>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}
                <section className="card">
                  <h2 className="card-title">
                    Conquistas <span className="muted small">{unlocked} de {summary.achievements.length}</span>
                  </h2>
                  <ul className="achievements">
                    {summary.achievements.map((a) => (
                      <li key={a.id} className={`achievement ${a.unlocked ? 'unlocked' : ''}`}>
                        <span className="achievement-icon" aria-hidden>
                          {a.unlocked ? '★' : '☆'}
                        </span>
                        <div>
                          <strong>{a.name}</strong>
                          <p className="muted small">{a.description}</p>
                        </div>
                        <span className="muted small">
                          {a.unlocked ? 'Feito' : `${a.current}/${a.target}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="card">
                  <h2 className="card-title">Como ganhar pontos</h2>
                  <ul className="points-table">
                    {METRICS.map((m) => (
                      <li key={m}>
                        <span>{POINT_LABELS[m]}</span>
                        <span className="muted small">você tem {summary.stats[m]}</span>
                        <strong>+{POINTS[m]}</strong>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </div>
          </>
        )}
      </main>
    </>
  );
}
