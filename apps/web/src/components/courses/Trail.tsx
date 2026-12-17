import Link from 'next/link';
import { formatDuration, type CourseCard, type CourseDetail, type GamificationSummary, type LeaderboardResponse, type TodayResponse } from '@plataforma/shared';
import { ProgressBar } from './ProgressBar';
import { TrailLine } from './TrailLine';

const pts = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'ponto' : 'pontos'}`;
/** Desvio lateral de cada parada: é o que faz o caminho serpentear. */
const sway = (i: number) => Math.round(Math.sin(i * 0.95 + 0.6) * 56);

export function Trail({
  course,
  mine,
  summary,
  board,
  today,
}: {
  course: CourseDetail;
  mine: CourseCard[];
  summary: GamificationSummary | null;
  board: LeaderboardResponse | null;
  today: TodayResponse | null;
}) {
  const flat = course.modules.flatMap((m) => m.lessons);
  const current = flat.find((l) => !l.completed && !l.locked) ?? null;
  const finished = flat.length > 0 && flat.every((l) => l.completed);
  const left = flat.filter((l) => !l.completed).length;
  const href = (lessonId: string) => `/cursos/${course.id}/aulas/${lessonId}`;

  // Quem está logo acima no ranking: dá um alvo concreto para o aluno.
  const ahead = board?.me ? (board.entries.find((e) => e.position === board.me!.position - 1) ?? null) : null;
  const nextBadge = summary?.achievements.filter((a) => !a.unlocked).sort((a, b) => b.current / b.target - a.current / a.target)[0] ?? null;

  let index = 0;
  return (
    <div className="journey">
      <div>
        {mine.length > 1 && (
          <nav className="coursepick" aria-label="Seus cursos">
            {mine.map((c) => (
              <Link key={c.id} href={`/?curso=${c.id}`} className={c.id === course.id ? 'on' : ''} aria-current={c.id === course.id ? 'true' : undefined}>
                {c.title}
              </Link>
            ))}
          </nav>
        )}

        {flat.length === 0 ? (
          <div className="card empty">
            <strong>{course.title}</strong>
            <p className="muted">Este curso ainda não tem aulas.</p>
          </div>
        ) : (
          <div className="trail">
            <TrailLine />
            {course.modules.map((m) =>
              m.lessons.length === 0 ? null : (
                <div key={m.id}>
                  <p className="stage-name">{m.title}</p>
                  {m.lessons.map((l) => {
                    const i = index++;
                    const isNow = current?.id === l.id;
                    const state = l.completed ? 'done' : isNow ? 'now' : l.locked ? 'locked' : '';
                    const pin = (
                      <span className="pin" data-reached={l.completed || isNow}>
                        {l.completed ? '✓' : l.locked ? '🔒' : i + 1}
                      </span>
                    );
                    return (
                      <div key={l.id} className={`node ${state}`} style={{ '--o': sway(i) } as React.CSSProperties}>
                        <div className="slot">{l.locked ? pin : <Link href={href(l.id)} aria-label={l.title}>{pin}</Link>}</div>
                        {isNow ? (
                          <div className="nowcard">
                            <span className="badge badge-now">Você está aqui</span>
                            <h2>{l.title}</h2>
                            <div className="nowcard-row">
                              <Link className="btn" href={href(l.id)}>
                                {l.durationSeconds ? `Assistir, ${formatDuration(l.durationSeconds)}` : 'Assistir aula'}
                              </Link>
                              <span className="pts">+10 pontos</span>
                            </div>
                          </div>
                        ) : (
                          <div className="node-txt">
                            {l.locked ? <b>{l.title}</b> : <Link href={href(l.id)}><b>{l.title}</b></Link>}
                            <span className="small muted">
                              {[formatDuration(l.durationSeconds), l.locked ? 'fechada' : l.isFreePreview && !course.hasAccess ? 'aula grátis' : ''].filter(Boolean).join(', ')}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ),
            )}
            <div className={`node end ${finished ? 'done' : ''}`} style={{ '--o': sway(index) } as React.CSSProperties}>
              <div className="slot">
                <span className="pin" data-reached={finished}>
                  {finished ? '★' : 'fim'}
                </span>
              </div>
              <div className="node-txt">
                <b>{finished ? 'Curso concluído' : 'Curso concluído, +50 pontos'}</b>
                <span className="small muted">{finished ? 'Você chegou ao fim desta trilha.' : `${left === 1 ? 'Falta 1 aula' : `Faltam ${left} aulas`}`}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      <aside className="today">
        {today && (
          <div className="card">
            <h3 className="card-title">
              {today.streak.current === 0 ? 'Comece sua sequência hoje' : today.streak.current === 1 ? '1 dia seguido' : `${today.streak.current} dias seguidos`}
            </h3>
            <ol className="week" aria-label="Sua semana">
              {today.streak.week.map((d) => (
                <li key={d.date} className={[d.active ? 'on' : '', d.isToday ? 'is-today' : '', d.future ? 'future' : ''].join(' ')}>
                  <span aria-hidden>{d.active ? '✓' : ''}</span>
                  <small>{d.isToday ? 'hoje' : d.label}</small>
                  <span className="sr-only">{d.active ? 'com atividade' : d.future ? 'ainda não chegou' : 'sem atividade'}</span>
                </li>
              ))}
            </ol>
            <p className="small muted" style={{ margin: '10px 0 0' }}>
              {today.streak.activeToday
                ? `Hoje já conta.${today.streak.best > today.streak.current ? ` Seu recorde é de ${today.streak.best} dias.` : today.streak.current > 1 ? ' É o seu recorde.' : ''}`
                : today.streak.current > 0
                  ? 'Conclua uma aula ou participe da comunidade hoje para não perder a sequência.'
                  : 'Uma aula, um post ou um comentário já contam o dia.'}
            </p>
          </div>
        )}
        {today && (
          <div className="card">
            <h3 className="card-title">
              Missão de hoje <span className="muted small">{today.mission.filter((m) => m.done).length} de {today.mission.length}</span>
            </h3>
            <ul className="mission">
              {today.mission.map((m) => (
                <li key={m.id} className={m.done ? 'done' : ''}>
                  <span className="check" aria-hidden>{m.done ? '✓' : ''}</span>
                  {m.done ? (
                    <span>{m.label}</span>
                  ) : (
                    <Link href={m.id === 'lesson' && current ? href(current.id) : m.id === 'lesson' ? '/cursos' : '/comunidade'}>{m.label}</Link>
                  )}
                  <b>+{m.points}</b>
                </li>
              ))}
            </ul>
          </div>
        )}
        {summary && (
          <div className="card">
            <h3 className="card-title">Nível {summary.level.number}, {summary.level.name}</h3>
            <ProgressBar value={summary.level.progressPercent} />
            <p className="small muted" style={{ margin: '10px 0 0' }}>
              {pts(summary.points)}.{' '}
              {summary.level.nextMin === null ? 'Você está no nível máximo.' : `Faltam ${summary.level.nextMin - summary.points} para ${summary.level.nextName}.`}
            </p>
          </div>
        )}
        {board?.me && ahead && (
          <div className="card">
            <h3 className="card-title">
              {ahead.points - board.me.points === 0 ? `Empatado com ${ahead.user.name.split(' ')[0]}` : `Faltam ${pts(ahead.points - board.me.points)} para passar ${ahead.user.name.split(' ')[0]}`}
            </h3>
            <div className="duel">
              <span className="small">{ahead.position}º {ahead.user.name}</span>
              <b>{ahead.points}</b>
              <span className="small">{board.me.position}º Você</span>
              <b>{board.me.points}</b>
            </div>
            <Link className="small" href="/ranking">
              Ver a liga da semana
            </Link>
          </div>
        )}
        {nextBadge && (
          <div className="card">
            <h3 className="card-title">Próxima conquista: {nextBadge.name}</h3>
            <ProgressBar value={(nextBadge.current / nextBadge.target) * 100} />
            <p className="small muted" style={{ margin: '10px 0 0' }}>
              {nextBadge.description}. {nextBadge.current} de {nextBadge.target}.
            </p>
          </div>
        )}
        <div className="card">
          <h3 className="card-title">{course.title}</h3>
          <ProgressBar value={course.progress?.percent ?? 0} label />
          <p className="small muted" style={{ margin: '10px 0 0' }}>
            {course.progress ? `${course.progress.completed} de ${course.progress.total} aulas concluídas.` : `${flat.length} aulas.`}
          </p>
        </div>
      </aside>
    </div>
  );
}
