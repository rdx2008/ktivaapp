'use client';

import { useRef, useState, type FormEvent } from 'react';
import { formatTimestamp, parseTimestamp, type LessonMoment } from '@plataforma/shared';
import { clientApi } from '@/lib/client-api';
import { playerAbilities, VideoPlayer, type PlayerControl } from '@/components/VideoPlayer';

/** O vídeo da aula e, logo abaixo, os momentos que a turma marcou nele. */
export function LessonStage({
  lessonId,
  title,
  videoUrl,
  durationSeconds,
  initialMoments,
  canPost,
}: {
  lessonId: string;
  title: string;
  videoUrl: string | null;
  durationSeconds: number | null;
  initialMoments: LessonMoment[];
  canPost: boolean;
}) {
  const control = useRef<PlayerControl>(null);
  const can = playerAbilities(videoUrl);
  const [moments, setMoments] = useState(initialMoments);
  const [time, setTime] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const useVideoTime = () => {
    const t = control.current?.currentTime();
    if (t != null) setTime(formatTimestamp(t));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    // Sem tempo digitado, vale o ponto em que o vídeo está (quando o player deixa ler).
    const seconds = time.trim() ? parseTimestamp(time) : (control.current?.currentTime() ?? null);
    if (seconds === null) return setError('Informe o tempo do vídeo, como 4:10.');
    setBusy(true);
    setError(null);
    const r = await clientApi<{ moments: LessonMoment[] }>(`/lessons/${lessonId}/moments`, { method: 'POST', body: { seconds, body } });
    setBusy(false);
    if (!r.ok) return setError(r.message);
    setMoments(r.data.moments);
    setBody('');
    setTime('');
  }

  async function remove(m: LessonMoment) {
    if (!confirm('Apagar este momento?')) return;
    const r = await clientApi<{ moments: LessonMoment[] }>(`/moments/${m.id}`, { method: 'DELETE' });
    if (r.ok) setMoments(r.data.moments);
    else setError(r.message);
  }

  const jump = (m: LessonMoment) => control.current?.seek(m.seconds);
  const span = durationSeconds && durationSeconds > 0 ? durationSeconds : null;

  return (
    <>
      <VideoPlayer url={videoUrl} title={title} control={control} />
      {videoUrl && (
        <section className="card moments" aria-labelledby="moments-title">
          <h2 className="card-title" id="moments-title">
            Momentos da turma{' '}
            <span className="muted small">{moments.length === 0 ? 'nenhum ainda' : moments.length === 1 ? '1 marcado' : `${moments.length} marcados`}</span>
          </h2>

          {span && moments.length > 0 && (
            <div className="moment-line" aria-hidden>
              {moments.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  tabIndex={-1}
                  disabled={!can.seek}
                  style={{ left: `${Math.min(100, (m.seconds / span) * 100)}%` }}
                  title={`${formatTimestamp(m.seconds)}: ${m.body}`}
                  onClick={() => jump(m)}
                />
              ))}
            </div>
          )}

          {moments.length === 0 ? (
            <p className="muted small" style={{ margin: 0 }}>
              {canPost ? 'Achou um trecho que vale ouro? Marque o tempo e diga por quê. A turma inteira vê.' : 'Ninguém marcou um trecho desta aula ainda.'}
            </p>
          ) : (
            <ul className="moment-list">
              {moments.map((m) => (
                <li key={m.id}>
                  {can.seek ? (
                    <button type="button" className="moment-time" onClick={() => jump(m)} aria-label={`Ir para ${formatTimestamp(m.seconds)}`}>
                      {formatTimestamp(m.seconds)}
                    </button>
                  ) : (
                    <span className="moment-time">{formatTimestamp(m.seconds)}</span>
                  )}
                  <div>
                    <p className="post-body">{m.body}</p>
                    <span className="muted small">
                      {m.author.name}
                      {m.author.role !== 'member' && ' (equipe)'}
                    </span>
                    {m.canDelete && (
                      <>
                        {' '}
                        <button type="button" className="link-btn danger" onClick={() => remove(m)}>
                          Apagar
                        </button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {moments.length > 0 && !can.seek && (
            <p className="muted small" style={{ margin: 0 }}>
              Neste player o salto não é automático: avance o vídeo até o tempo indicado.
            </p>
          )}

          {canPost && (
            <form className="moment-form" onSubmit={submit}>
              <label>
                <span className="sr-only">Tempo do vídeo</span>
                <input
                  className="input"
                  inputMode="numeric"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  placeholder={can.read ? 'agora' : '4:10'}
                  aria-describedby="moment-hint"
                />
              </label>
              <label>
                <span className="sr-only">O que acontece neste momento</span>
                <input className="input" value={body} maxLength={500} onChange={(e) => setBody(e.target.value)} placeholder="O que vale a pena neste trecho?" />
              </label>
              <button className="btn" disabled={busy || !body.trim()}>
                {busy ? 'Marcando…' : 'Marcar momento'}
              </button>
              <p className="muted small" id="moment-hint">
                {can.read ? (
                  <>
                    Deixe o tempo em branco para marcar o ponto em que o vídeo está, ou{' '}
                    <button type="button" className="link-btn" onClick={useVideoTime}>
                      preencha com o tempo atual
                    </button>
                    .
                  </>
                ) : (
                  'Digite o tempo que aparece no player, como 4:10.'
                )}
              </p>
              {error && (
                <div className="alert" role="alert">
                  {error}
                </div>
              )}
            </form>
          )}
        </section>
      )}
    </>
  );
}
