// Teste ponta a ponta da API de cursos.
// 1) Suba uma API limpa:  DATABASE_URL=pglite://memory PORT=4100 node dist/main.js
// 2) Rode:                 npm run test:e2e -w @plataforma/api   (outra URL: variável API_URL)
const API = process.env.API_URL ?? process.argv[2] ?? 'http://127.0.0.1:4100';
let failures = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'OK  ' : 'FAIL'} ${msg}`);
  if (!cond) failures++;
};

async function call(method, path, { host = 'escola.localhost', token, tenantId, body } = {}) {
  const headers = { 'x-forwarded-host': host };
  if (token) headers.authorization = `Bearer ${token}`;
  if (tenantId) headers['x-tenant-id'] = tenantId;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

for (let i = 0; i < 60; i++) {
  try { if ((await fetch(API + '/health')).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 500));
}

// Setup: tenant + dono + 2 membros
let r = await call('POST', '/platform/tenants', {
  host: 'localhost',
  body: { platformName: 'Escola Teste', slug: 'escola', ownerName: 'Dona', email: 'dona@ex.test', password: 'segredo123' },
});
ok(r.status === 201, 'cria tenant');
const login = async (email, host = 'escola.localhost') => {
  const res = await fetch(API + '/auth/login', {
    method: 'POST',
    headers: { 'x-forwarded-host': host, 'content-type': 'application/json', 'x-auth-mode': 'token' },
    body: JSON.stringify({ email, password: 'segredo123' }),
  });
  return (await res.json()).token;
};
const signup = async (name, email) => {
  const res = await fetch(API + '/auth/signup', {
    method: 'POST',
    headers: { 'x-forwarded-host': 'escola.localhost', 'content-type': 'application/json', 'x-auth-mode': 'token' },
    body: JSON.stringify({ name, email, password: 'segredo123' }),
  });
  return (await res.json()).token;
};
const owner = await login('dona@ex.test');
const aluno = await signup('Aluno Matriculado', 'aluno@ex.test');
const visitante = await signup('Sem Matricula', 'visit@ex.test');
ok(owner && aluno && visitante, 'tokens de dono e membros');

// Admin: permissões
r = await call('GET', '/admin/courses', { token: aluno });
ok(r.status === 403, 'membro não acessa /admin/courses');

// Cria curso, módulos, aulas
r = await call('POST', '/admin/courses', { token: owner, body: { title: 'Curso de Vendas', description: 'Do zero ao fechamento' } });
ok(r.status === 201 && r.data.course.status === 'draft', 'cria curso (rascunho)');
const courseId = r.data.course.id;
r = await call('POST', `/admin/courses/${courseId}/modules`, { token: owner, body: { title: 'Módulo 1' } });
r = await call('POST', `/admin/courses/${courseId}/modules`, { token: owner, body: { title: 'Módulo 2' } });
ok(r.data.course.modules.length === 2, 'cria 2 módulos');
const [m1, m2] = r.data.course.modules.map((m) => m.id);
const lessonIds = [];
for (const [mod, t] of [[m1, 'Aula 1'], [m1, 'Aula 2'], [m2, 'Aula 3']]) {
  r = await call('POST', `/admin/modules/${mod}/lessons`, { token: owner, body: { title: t } });
  lessonIds.push(r.data.lessonId);
}
ok(r.data.course.modules[0].lessons.length === 2 && r.data.course.modules[1].lessons.length === 1, 'cria 3 aulas');
const [a1, a2, a3] = lessonIds;

r = await call('PATCH', `/admin/lessons/${a1}`, {
  token: owner,
  body: { videoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', durationSeconds: 300, isFreePreview: true, description: 'Introdução' },
});
ok(r.status === 200, 'edita aula 1 (vídeo + degustação)');
r = await call('PATCH', `/admin/lessons/${a2}`, { token: owner, body: { videoUrl: 'http://inseguro.com/v.mp4' } });
ok(r.status === 400, 'rejeita vídeo sem https');
await call('PATCH', `/admin/lessons/${a2}`, { token: owner, body: { videoUrl: 'https://vimeo.com/76979871' } });

// Reordenar: Aula 3 vai para o módulo 1 em primeiro, módulo 2 vira primeiro
r = await call('PUT', `/admin/courses/${courseId}/structure`, {
  token: owner,
  body: { modules: [{ id: m2, lessonIds: [] }, { id: m1, lessonIds: [a3, a1, a2] }] },
});
ok(r.status === 200 && r.data.course.modules[0].id === m2 && r.data.course.modules[1].lessons[0].id === a3, 'reordena e move aula entre módulos');
r = await call('PUT', `/admin/courses/${courseId}/structure`, { token: owner, body: { modules: [{ id: m1, lessonIds: [a1] }] } });
ok(r.status === 400, 'estrutura incompleta é rejeitada');
// volta ao normal
await call('PUT', `/admin/courses/${courseId}/structure`, {
  token: owner,
  body: { modules: [{ id: m1, lessonIds: [a1, a2] }, { id: m2, lessonIds: [a3] }] },
});

// Rascunho não aparece para membro
r = await call('GET', '/courses', { token: aluno });
ok(r.status === 200 && r.data.courses.length === 0, 'rascunho fora do catálogo');
r = await call('GET', `/courses/${courseId}`, { token: aluno });
ok(r.status === 404, 'rascunho 404 para membro');
r = await call('GET', `/courses/${courseId}`, { token: owner });
ok(r.status === 200, 'dono pré-visualiza rascunho');

// Publica (restrito)
r = await call('PATCH', `/admin/courses/${courseId}`, { token: owner, body: { status: 'published', access: 'restricted' } });
ok(r.data.course.status === 'published', 'publica curso');

// Anônimo: vê catálogo, sem acesso; aula de degustação liberada, outra não
r = await call('GET', '/courses');
ok(r.status === 200 && r.data.courses[0].hasAccess === false && r.data.courses[0].lessonCount === 3, 'anônimo vê catálogo sem acesso');
r = await call('GET', `/lessons/${a1}`);
ok(r.status === 200 && r.data.lesson.videoUrl, 'anônimo assiste aula de degustação');
r = await call('GET', `/lessons/${a2}`);
ok(r.status === 403, 'anônimo bloqueado em aula paga');

// Membro sem matrícula
r = await call('GET', `/courses/${courseId}`, { token: visitante });
ok(r.data.course.hasAccess === false && r.data.course.modules[0].lessons[1].locked === true, 'membro sem matrícula vê aulas trancadas');
r = await call('GET', `/lessons/${a2}`, { token: visitante });
ok(r.status === 403, 'membro sem matrícula bloqueado');
r = await call('PUT', `/lessons/${a2}/progress`, { token: visitante, body: { completed: true } });
ok(r.status === 403, 'membro sem matrícula não marca progresso');

// Matrícula
r = await call('POST', `/admin/courses/${courseId}/enrollments`, { token: owner, body: { email: 'ninguem@ex.test' } });
ok(r.status === 404, 'matricular e-mail inexistente dá 404');
r = await call('POST', `/admin/courses/${courseId}/enrollments`, { token: owner, body: { email: 'ALUNO@ex.test' } });
ok(r.status === 201 && r.data.enrollments.length === 1, 'matricula aluno');
await call('POST', `/admin/courses/${courseId}/enrollments`, { token: owner, body: { email: 'aluno@ex.test' } });
r = await call('GET', `/admin/courses/${courseId}/enrollments`, { token: owner });
ok(r.data.enrollments.length === 1, 'matrícula duplicada é ignorada');
const enrollmentId = r.data.enrollments[0].id;

// Aluno matriculado: assiste, marca concluída, continua assistindo
r = await call('GET', `/lessons/${a2}`, { token: aluno });
ok(r.status === 200 && r.data.lesson.prevLessonId === a1 && r.data.lesson.nextLessonId === a3, 'aluno assiste aula 2 com anterior/próxima');
r = await call('PUT', `/lessons/${a1}/progress`, { token: aluno, body: { completed: true } });
ok(r.status === 200 && r.data.progress.completed === 1 && r.data.progress.percent === 33, 'marca aula 1 concluída (33%)');
r = await call('GET', '/courses', { token: aluno });
const card = r.data.courses[0];
ok(card.hasAccess && card.nextLessonId === a2, 'próxima aula é a 2');
ok(r.data.continueWatching.length === 1 && r.data.continueWatching[0].lesson.id === a2, 'continuar assistindo aponta para aula 2');
r = await call('PUT', `/lessons/${a1}/progress`, { token: aluno, body: { completed: false } });
ok(r.data.progress.completed === 0, 'desmarca conclusão');

// App-style: X-Tenant-Id sem host
const tenantId = (await call('GET', '/tenant/current')).data.tenant.id;
r = await call('GET', '/courses', { host: '', tenantId, token: aluno });
ok(r.status === 200 && r.data.courses[0].hasAccess, 'app (X-Tenant-Id) acessa catálogo');

// Curso aberto: qualquer membro
await call('PATCH', `/admin/courses/${courseId}`, { token: owner, body: { access: 'open' } });
r = await call('GET', `/lessons/${a2}`, { token: visitante });
ok(r.status === 200, 'curso aberto libera membro sem matrícula');
await call('PATCH', `/admin/courses/${courseId}`, { token: owner, body: { access: 'restricted' } });

// Desmatricular
r = await call('DELETE', `/admin/enrollments/${enrollmentId}`, { token: owner });
ok(r.status === 200 && r.data.enrollments.length === 0, 'remove matrícula');
r = await call('GET', `/lessons/${a2}`, { token: aluno });
ok(r.status === 403, 'acesso some após remover matrícula');

// Isolamento entre tenants
await call('POST', '/platform/tenants', {
  host: 'localhost',
  body: { platformName: 'Outra', slug: 'outra', ownerName: 'Outro', email: 'outro@ex.test', password: 'segredo123' },
});
const outroOwner = await login('outro@ex.test', 'outra.localhost');
r = await call('GET', `/admin/courses/${courseId}`, { host: 'outra.localhost', token: outroOwner });
ok(r.status === 404, 'dono de outro tenant não vê o curso');
r = await call('PATCH', `/admin/lessons/${a1}`, { host: 'outra.localhost', token: outroOwner, body: { title: 'hack' } });
ok(r.status === 404, 'dono de outro tenant não edita aula');
r = await call('GET', '/courses', { host: 'outra.localhost' });
ok(r.data.courses.length === 0, 'catálogo de outro tenant vazio');

// Ordenação de cursos
r = await call('POST', '/admin/courses', { token: owner, body: { title: 'Curso B' } });
const c2 = r.data.course.id;
r = await call('PUT', '/admin/courses/order', { token: owner, body: { courseIds: [c2, courseId] } });
ok(r.status === 200 && r.data.courses[0].id === c2, 'reordena cursos');

// Excluir módulo apaga aulas
r = await call('DELETE', `/admin/modules/${m2}`, { token: owner });
ok(r.data.course.modules.length === 1, 'exclui módulo');
r = await call('DELETE', `/admin/courses/${c2}`, { token: owner });
ok(r.status === 200, 'exclui curso');
r = await call('GET', '/admin/courses/not-a-uuid', { token: owner });
ok(r.status === 400, 'id inválido dá 400');

console.log(failures ? `\n${failures} FALHA(S)` : '\nTODOS OS TESTES PASSARAM');
process.exit(failures ? 1 : 0);
