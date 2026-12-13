'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import {
  formatDuration,
  type CourseAdminDetail,
  type EnrollmentItem,
  type LessonAdmin,
  type ModuleAdmin,
} from '@plataforma/shared';
import { clientApi } from '@/lib/client-api';
import { CourseCover } from '../CourseCover';
import { VideoPlayer } from '../VideoPlayer';

type CourseRes = { course: CourseAdminDetail };

export function CourseEditor({
  initial,
  initialEnrollments,
}: {
  initial: CourseAdminDetail;
  initialEnrollments: EnrollmentItem[];
}) {
  const router = useRouter();
  const [course, setCourse] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingLesson, setEditingLesson] = useState<string | null>(null);

  /** Executa uma mutação que devolve o curso atualizado. */
  async function mutate(path: string, method: string, body?: unknown, okMsg?: string) {
    setError(null);
    setNotice(null);
    const r = await clientApi<CourseRes>(path, { method, body });
    if (!r.ok) {
      setError(r.message);
      return false;
    }
    setCourse(r.data.course);
    if (okMsg) setNotice(okMsg);
    return true;
  }

  async function saveStructure(modules: ModuleAdmin[]) {
    setCourse((c) => ({ ...c, modules })); // otimista
    await mutate(`/admin/courses/${course.id}/structure`, 'PUT', {
      modules: modules.map((m) => ({ id: m.id, lessonIds: m.lessons.map((l) => l.id) })),
    });
  }

  function moveModule(i: number, dir: -1 | 1) {
    const mods = [...course.modules];
    const [m] = mods.splice(i, 1);
    mods.splice(i + dir, 0, m);
    void saveStructure(mods);
  }

  function moveLesson(mi: number, li: number, dir: -1 | 1) {
    const mods = course.modules.map((m) => ({ ...m, lessons: [...m.lessons] }));
    const lessonsOf = mods[mi].lessons;
    const target = li + dir;
    if (target >= 0 && target < lessonsOf.length) {
      const [l] = lessonsOf.splice(li, 1);
      lessonsOf.splice(target, 0, l);
    } else {
      // Passa para o módulo vizinho.
      const nm = mi + dir;
      if (nm < 0 || nm >= mods.length) return;
      const [l] = lessonsOf.splice(li, 1);
      if (dir === 1) mods[nm].lessons.unshift(l);
      else mods[nm].lessons.push(l);
    }
    void saveStructure(mods);
  }

  async function deleteCourse() {
    if (!confirm(`Excluir o curso "${course.title}"? Aulas, matrículas e progresso dos alunos serão apagados.`)) return;
    const r = await clientApi(`/admin/courses/${course.id}`, { method: 'DELETE' });
    if (!r.ok) return setError(r.message);
    router.push('/admin/cursos');
    router.refresh();
  }

  const published = course.status === 'published';
  const lessonCount = course.modules.reduce((n, m) => n + m.lessons.length, 0);

  return (
    <div style={{ padding: '8px 0 72px' }}>
      <Link href="/admin/cursos" className="back-link">
        ← Todos os cursos
      </Link>
      <div className="section-head">
        <div>
          <h1 style={{ margin: 0 }}>{course.title}</h1>
          <p className="muted small" style={{ margin: '4px 0 0' }}>
            <span className={`badge ${published ? 'badge-ok' : ''}`}>{published ? 'Publicado' : 'Rascunho'}</span>{' '}
            {course.modules.length} módulos · {lessonCount} aulas · {course.enrollmentCount} matrículas
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link href={`/cursos/${course.id}`} className="btn btn-ghost" target="_blank">
            Ver como aluno ↗
          </Link>
          <button
            className={published ? 'btn btn-ghost' : 'btn'}
            onClick={() =>
              mutate(
                `/admin/courses/${course.id}`,
                'PATCH',
                { status: published ? 'draft' : 'published' },
                published ? 'Curso voltou para rascunho.' : 'Curso publicado! Já aparece na vitrine.',
              )
            }
          >
            {published ? 'Despublicar' : 'Publicar'}
          </button>
        </div>
      </div>

      {error && (
        <div className="alert" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}
      {notice && (
        <div className="alert success" role="status" style={{ marginBottom: 16 }}>
          {notice}
        </div>
      )}

      <div className="editor-grid">
        <div className="stack">
          {/* ───────── Conteúdo ───────── */}
          <section className="card">
            <h2 className="card-title">Conteúdo</h2>
            {course.modules.length === 0 && (
              <p className="muted small">Comece criando um módulo (ex.: “Boas-vindas”) e adicione aulas dentro dele.</p>
            )}
            <div className="stack">
              {course.modules.map((m, mi) => (
                <ModuleBlock
                  key={m.id}
                  module={m}
                  index={mi}
                  total={course.modules.length}
                  editingLesson={editingLesson}
                  setEditingLesson={setEditingLesson}
                  onRename={(title) => mutate(`/admin/modules/${m.id}`, 'PATCH', { title })}
                  onDelete={() => {
                    const n = m.lessons.length;
                    if (!confirm(`Excluir o módulo "${m.title}"${n ? ` e suas ${n} aulas` : ''}?`)) return;
                    void mutate(`/admin/modules/${m.id}`, 'DELETE');
                  }}
                  onMove={(dir) => moveModule(mi, dir)}
                  onMoveLesson={(li, dir) => moveLesson(mi, li, dir)}
                  onAddLesson={async (title) => {
                    setError(null);
                    const r = await clientApi<{ lessonId: string; course: CourseAdminDetail }>(
                      `/admin/modules/${m.id}/lessons`,
                      { method: 'POST', body: { title } },
                    );
                    if (!r.ok) return setError(r.message), false;
                    setCourse(r.data.course);
                    setEditingLesson(r.data.lessonId);
                    return true;
                  }}
                  onSaveLesson={(id, body) => mutate(`/admin/lessons/${id}`, 'PATCH', body, 'Aula salva.')}
                  onDeleteLesson={(l) => {
                    if (!confirm(`Excluir a aula "${l.title}"?`)) return;
                    void mutate(`/admin/lessons/${l.id}`, 'DELETE');
                  }}
                />
              ))}
            </div>
            <InlineAdd
              placeholder="Nome do novo módulo"
              button="+ Módulo"
              onAdd={(title) => mutate(`/admin/courses/${course.id}/modules`, 'POST', { title })}
            />
          </section>

          <EnrollmentsCard courseId={course.id} access={course.access} initial={initialEnrollments} />
        </div>

        {/* ───────── Configurações ───────── */}
        <aside className="stack">
          <CourseSettings
            course={course}
            onSave={(body) => mutate(`/admin/courses/${course.id}`, 'PATCH', body, 'Informações salvas.')}
          />
          <section className="card">
            <h2 className="card-title">Zona de perigo</h2>
            <button className="btn btn-danger btn-block" onClick={deleteCourse}>
              Excluir curso
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}

/* ────────────────────────────── Módulo ────────────────────────────── */

function ModuleBlock(props: {
  module: ModuleAdmin;
  index: number;
  total: number;
  editingLesson: string | null;
  setEditingLesson: (id: string | null) => void;
  onRename: (title: string) => Promise<boolean>;
  onDelete: () => void;
  onMove: (dir: -1 | 1) => void;
  onMoveLesson: (li: number, dir: -1 | 1) => void;
  onAddLesson: (title: string) => Promise<boolean>;
  onSaveLesson: (id: string, body: Partial<LessonAdmin>) => Promise<boolean>;
  onDeleteLesson: (l: LessonAdmin) => void;
}) {
  const { module: m, index, total } = props;
  const [renaming, setRenaming] = useState(false);

  return (
    <div className="module">
      <div className="module-head">
        <div className="order-btns">
          <button className="icon-btn" aria-label="Subir módulo" disabled={index === 0} onClick={() => props.onMove(-1)}>
            ↑
          </button>
          <button
            className="icon-btn"
            aria-label="Descer módulo"
            disabled={index === total - 1}
            onClick={() => props.onMove(1)}
          >
            ↓
          </button>
        </div>
        {renaming ? (
          <form
            className="rename-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const title = String(new FormData(e.currentTarget).get('title'));
              if (await props.onRename(title)) setRenaming(false);
            }}
          >
            <input className="input" name="title" defaultValue={m.title} autoFocus />
            <button className="btn">Salvar</button>
            <button type="button" className="btn btn-ghost" onClick={() => setRenaming(false)}>
              Cancelar
            </button>
          </form>
        ) : (
          <>
            <strong className="module-title">
              <span className="muted small">Módulo {index + 1}</span> {m.title}
            </strong>
            <button className="link-btn" onClick={() => setRenaming(true)}>
              Renomear
            </button>
            <button className="link-btn danger" onClick={props.onDelete}>
              Excluir
            </button>
          </>
        )}
      </div>

      <ul className="lesson-list">
        {m.lessons.map((l, li) => (
          <li key={l.id}>
            <div className="lesson-row">
              <div className="order-btns">
                <button
                  className="icon-btn"
                  aria-label="Subir aula"
                  disabled={index === 0 && li === 0}
                  onClick={() => props.onMoveLesson(li, -1)}
                >
                  ↑
                </button>
                <button
                  className="icon-btn"
                  aria-label="Descer aula"
                  disabled={index === total - 1 && li === m.lessons.length - 1}
                  onClick={() => props.onMoveLesson(li, 1)}
                >
                  ↓
                </button>
              </div>
              <span className="lesson-title">{l.title}</span>
              {!l.videoUrl && <span className="badge badge-warn">Sem vídeo</span>}
              {l.isFreePreview && <span className="badge">Degustação</span>}
              {l.durationSeconds ? <span className="muted small">{formatDuration(l.durationSeconds)}</span> : null}
              <button
                className="link-btn"
                onClick={() => props.setEditingLesson(props.editingLesson === l.id ? null : l.id)}
              >
                {props.editingLesson === l.id ? 'Fechar' : 'Editar'}
              </button>
              <button className="link-btn danger" onClick={() => props.onDeleteLesson(l)}>
                Excluir
              </button>
            </div>
            {props.editingLesson === l.id && (
              <LessonForm
                lesson={l}
                onCancel={() => props.setEditingLesson(null)}
                onSave={async (body) => {
                  if (await props.onSaveLesson(l.id, body)) props.setEditingLesson(null);
                }}
              />
            )}
          </li>
        ))}
      </ul>
      <InlineAdd placeholder="Nome da nova aula" button="+ Aula" onAdd={props.onAddLesson} compact />
    </div>
  );
}

/* ────────────────────────────── Aula ────────────────────────────── */

function LessonForm({
  lesson,
  onSave,
  onCancel,
}: {
  lesson: LessonAdmin;
  onSave: (body: Partial<LessonAdmin>) => Promise<void>;
  onCancel: () => void;
}) {
  const [videoUrl, setVideoUrl] = useState(lesson.videoUrl ?? '');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const minutes = String(fd.get('minutes') ?? '').trim();
    setBusy(true);
    await onSave({
      title: String(fd.get('title')),
      description: String(fd.get('description') ?? ''),
      videoUrl: videoUrl.trim() || null,
      durationSeconds: minutes ? Math.round(Number(minutes.replace(',', '.')) * 60) : null,
      isFreePreview: fd.get('isFreePreview') === 'on',
    });
    setBusy(false);
  }

  return (
    <form className="lesson-form form" onSubmit={submit}>
      <label className="field">
        <span>Título</span>
        <input className="input" name="title" defaultValue={lesson.title} required />
      </label>
      <label className="field">
        <span>Link do vídeo (YouTube, Vimeo, Panda Video, Bunny ou .mp4/.m3u8)</span>
        <input
          className="input"
          value={videoUrl}
          onChange={(e) => setVideoUrl(e.target.value)}
          placeholder="https://…"
        />
      </label>
      {videoUrl.trim() && <VideoPlayer url={videoUrl.trim()} title={lesson.title} />}
      <div className="form-row">
        <label className="field">
          <span>Duração (minutos)</span>
          <input
            className="input"
            name="minutes"
            inputMode="decimal"
            defaultValue={lesson.durationSeconds ? String(+(lesson.durationSeconds / 60).toFixed(1)) : ''}
          />
        </label>
        <label className="check">
          <input type="checkbox" name="isFreePreview" defaultChecked={lesson.isFreePreview} />
          <span>
            Aula de degustação
            <small className="muted">Liberada para quem ainda não comprou</small>
          </span>
        </label>
      </div>
      <label className="field">
        <span>Descrição / materiais</span>
        <textarea className="input textarea" name="description" rows={4} defaultValue={lesson.description} />
      </label>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn" disabled={busy}>
          {busy ? 'Salvando…' : 'Salvar aula'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

/* ────────────────────────────── Configurações ────────────────────────────── */

function CourseSettings({
  course,
  onSave,
}: {
  course: CourseAdminDetail;
  onSave: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const [coverUrl, setCoverUrl] = useState(course.coverUrl ?? '');
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="card form"
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        setBusy(true);
        await onSave({
          title: String(fd.get('title')),
          description: String(fd.get('description') ?? ''),
          coverUrl: coverUrl.trim() || null,
          access: fd.get('access'),
        });
        setBusy(false);
      }}
    >
      <h2 className="card-title">Informações</h2>
      <label className="field">
        <span>Nome</span>
        <input className="input" name="title" defaultValue={course.title} required />
      </label>
      <label className="field">
        <span>Descrição</span>
        <textarea className="input textarea" name="description" rows={4} defaultValue={course.description} />
      </label>
      <label className="field">
        <span>URL da capa (16:9)</span>
        <input className="input" value={coverUrl} onChange={(e) => setCoverUrl(e.target.value)} placeholder="https://…" />
      </label>
      <CourseCover title={course.title} coverUrl={coverUrl.trim().startsWith('https://') ? coverUrl.trim() : null} />
      <label className="field">
        <span>Quem pode assistir</span>
        <select className="select" name="access" defaultValue={course.access}>
          <option value="restricted">Só alunos matriculados</option>
          <option value="open">Qualquer membro logado</option>
        </select>
      </label>
      <button className="btn btn-block" disabled={busy}>
        {busy ? 'Salvando…' : 'Salvar informações'}
      </button>
    </form>
  );
}

/* ────────────────────────────── Matrículas ────────────────────────────── */

function EnrollmentsCard({
  courseId,
  access,
  initial,
}: {
  courseId: string;
  access: CourseAdminDetail['access'];
  initial: EnrollmentItem[];
}) {
  const [items, setItems] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  async function run(path: string, method: string, body?: unknown) {
    setError(null);
    const r = await clientApi<{ enrollments: EnrollmentItem[] }>(path, { method, body });
    if (!r.ok) return setError(r.message), false;
    setItems(r.data.enrollments);
    return true;
  }

  return (
    <section className="card">
      <h2 className="card-title">Matrículas</h2>
      {access === 'open' && (
        <p className="muted small" style={{ marginTop: 0 }}>
          Este curso está aberto a qualquer membro logado; matrículas só importam se você mudar para “Só alunos
          matriculados”.
        </p>
      )}
      <InlineAdd
        placeholder="E-mail do aluno (ele precisa ter conta)"
        button="Matricular"
        inputType="email"
        onAdd={(email) => run(`/admin/courses/${courseId}/enrollments`, 'POST', { email })}
      />
      {error && (
        <div className="alert" role="alert" style={{ marginTop: 10 }}>
          {error}
        </div>
      )}
      {items.length === 0 ? (
        <p className="muted small">Nenhum aluno matriculado ainda.</p>
      ) : (
        <ul className="enroll-list">
          {items.map((e) => (
            <li key={e.id}>
              <span>
                <strong>{e.user.name}</strong> <span className="muted small">{e.user.email}</span>
              </span>
              <span className="muted small">{e.source === 'manual' ? 'Manual' : e.source}</span>
              <button
                className="link-btn danger"
                onClick={() => {
                  if (confirm(`Remover o acesso de ${e.user.name} a este curso?`)) {
                    void run(`/admin/enrollments/${e.id}`, 'DELETE');
                  }
                }}
              >
                Remover
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ────────────────────────────── util ────────────────────────────── */

function InlineAdd({
  placeholder,
  button,
  onAdd,
  compact,
  inputType = 'text',
}: {
  placeholder: string;
  button: string;
  onAdd: (value: string) => Promise<boolean>;
  compact?: boolean;
  inputType?: string;
}) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form
      className={`inline-add${compact ? ' compact' : ''}`}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!value.trim()) return;
        setBusy(true);
        if (await onAdd(value.trim())) setValue('');
        setBusy(false);
      }}
    >
      <input
        className="input"
        type={inputType}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
      />
      <button className="btn btn-ghost" disabled={busy || !value.trim()}>
        {button}
      </button>
    </form>
  );
}
