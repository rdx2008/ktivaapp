import Link from 'next/link';
import { formatDuration, type InsightsResponse } from '@plataforma/shared';
import { AdminNav } from '@/components/AdminNav';
import { TenantHeader } from '@/components/TenantHeader';
import { requireStaff } from '@/lib/guards';
import { serverApi } from '@/lib/server-api';

export const metadata = { title: 'Visão geral' };

const UUID_RE = /^[0-9a-f-]{36}$/i;
const plural = (n: number, one: string, many: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`;

export default async function AdminOverviewPage({ searchParams }: { searchParams: Promise<{ curso?: string }> }) {
  const g = await requireStaff();
  if (g.screen) return g.screen;
  const { curso } = await searchParams;
  const r = await serverApi<InsightsResponse>(`/admin/insights${curso && UUID_RE.test(curso) ? `?courseId=${curso}` : ''}`);
  const data = r.data;
  const course = data?.course ?? null;
  const top = course ? Math.max(1, ...course.lessons.map((l) => l.completed)) : 1;
  const peak = data ? Math.max(1, ...data.activity.map((a) => a.count)) : 1;
  const drop = course?.biggestDrop ?? null;

  return (
    <>
      <TenantHeader tenant={g.tenant} me={g.me} />
      <main className="container wide">
        <AdminNav active="visao" />
        {!data ? (
          <p className="card empty">Não foi possível carregar a visão geral agora.</p>
        ) : (
          <section className="pulse">
            <div className="card">
              <h2 className="card-title">Onde os alunos param</h2>
              {data.courses.length > 1 && (
                <nav className="coursepick" aria-label="Curso">
                  {data.courses.map((c) => (
                    <Link key={c.id} href={`/admin?curso=${c.id}`} className={c.id === course?.id ? 'on' : ''}>
                      {c.title}
                    </Link>
                  ))}
                </nav>
              )}
              {!course ? (
                <p className="muted">Crie e publique um curso para ver por onde os alunos passam.</p>
              ) : course.lessons.length === 0 ? (
                <p className="muted">{course.title} ainda não tem aulas.</p>
              ) : course.started === 0 ? (
                <p className="muted">Nenhum aluno abriu {course.title} ainda. O gráfico aparece quando o primeiro começar.</p>
              ) : (
                <>
                  <p className="small muted" style={{ margin: 0 }}>
                    Alunos que concluíram cada aula de {course.title}, entre {plural(course.started, 'que começou', 'que começaram')}.
                  </p>
                  <div className="drop" role="img" aria-label={`Conclusões por aula: ${course.lessons.map((l) => `aula ${l.order}, ${l.completed}`).join('; ')}`}>
                    {course.lessons.map((l) => (
                      <div
                        key={l.id}
                        className={drop?.order === l.order ? 'cliff' : ''}
                        style={{ height: `${Math.max(3, (l.completed / top) * 100)}%` }}
                        title={`Aula ${l.order}: ${l.title}. ${plural(l.completed, 'aluno concluiu', 'alunos concluíram')}`}
                      >
                        <span>{l.completed}</span>
                      </div>
                    ))}
                  </div>
                  <div className="axis" aria-hidden>
                    {course.lessons.map((l) => (
                      <span key={l.id}>{l.order}</span>
                    ))}
                  </div>
                  <p className="insight">
                    {drop ? (
                      <>
                        A aula {drop.order}, <strong>{drop.title}</strong>, perde {plural(drop.lost, 'aluno', 'alunos')} ({drop.percent}% de quem concluiu a anterior).
                        {drop.durationSeconds && drop.avgOtherSeconds && drop.durationSeconds > drop.avgOtherSeconds * 1.5 && (
                          <>
                            {' '}
                            Ela tem {formatDuration(drop.durationSeconds)}; as outras têm em média {formatDuration(drop.avgOtherSeconds)}. <strong>Vale dividir em duas.</strong>
                          </>
                        )}
                      </>
                    ) : (
                      'Nenhuma aula perde alunos em relação à anterior até agora.'
                    )}
                  </p>
                </>
              )}
            </div>

            <div className="stack">
              <div className="card">
                <h2 className="card-title">Alunos esfriando</h2>
                <p className="small muted" style={{ margin: '0 0 6px' }}>
                  {plural(data.activeLast7Days, 'ativo', 'ativos')} nos últimos 7 dias, de {plural(data.members, 'aluno', 'alunos')}.
                </p>
                {data.cold.length === 0 ? (
                  <p className="muted" style={{ margin: 0 }}>
                    {data.members === 0 ? 'Você ainda não tem alunos.' : 'Ninguém está há 7 dias ou mais sem aparecer.'}
                  </p>
                ) : (
                  <ul className="cold">
                    {data.cold.map((c) => (
                      <li key={c.id}>
                        <div>
                          <strong>{c.name}</strong>
                          <span className="small muted">
                            {[`${c.daysAway} dias sem entrar`, c.lastLessonTitle ? `parou em ${c.lastLessonTitle}` : 'não abriu nenhuma aula', c.neverPosted ? 'nunca postou' : ''].filter(Boolean).join(', ')}
                          </span>
                        </div>
                        <a className="btn btn-ghost btn-sm" href={`mailto:${c.email}`}>
                          Escrever
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="card">
                <h2 className="card-title">Atividade nas últimas 12 semanas</h2>
                <div className="heat" role="img" aria-label="Aulas concluídas, posts e comentários por dia">
                  {data.activity.map((a) => (
                    <i key={a.date} style={{ opacity: a.count ? 0.25 + (a.count / peak) * 0.75 : 0.07 }} title={`${a.date.split('-').reverse().join('/')}: ${a.count}`} />
                  ))}
                </div>
                <p className="small muted" style={{ margin: '10px 0 0' }}>
                  Cada quadrado é um dia; quanto mais forte, mais aulas concluídas, posts e comentários.
                </p>
              </div>
            </div>
          </section>
        )}
      </main>
    </>
  );
}
