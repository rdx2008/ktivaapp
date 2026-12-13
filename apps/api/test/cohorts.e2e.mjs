// Teste ponta a ponta da API de turmas. Mesma forma de rodar do courses.e2e.mjs.
const API = process.env.API_URL ?? process.argv[2] ?? 'http://127.0.0.1:4100';
const HOST = 'turmas.localhost';
let failures = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'OK  ' : 'FAIL'} ${msg}`);
  if (!cond) failures++;
};

async function call(method, path, { host = HOST, token, body } = {}) {
  const headers = { 'x-forwarded-host': host };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json().catch(() => null) };
}
const auth = async (path, body, host = HOST) => {
  const res = await fetch(API + path, {
    method: 'POST',
    headers: { 'x-forwarded-host': host, 'content-type': 'application/json', 'x-auth-mode': 'token' },
    body: JSON.stringify({ ...body, password: 'segredo123' }),
  });
  return (await res.json()).token;
};

for (let i = 0; i < 60; i++) {
  try { if ((await fetch(API + '/health')).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 500));
}

// Setup
await call('POST', '/platform/tenants', {
  host: 'localhost',
  body: { platformName: 'Escola Turmas', slug: 'turmas', ownerName: 'Dona', email: 'dona@t.test', password: 'segredo123' },
});
const owner = await auth('/auth/login', { email: 'dona@t.test' });
const a = await auth('/auth/signup', { name: 'Aluno A', email: 'a@t.test' });
const b = await auth('/auth/signup', { name: 'Aluno B', email: 'b@t.test' });
ok(owner && a && b, 'tokens');

async function makeCourse(title) {
  let r = await call('POST', '/admin/courses', { token: owner, body: { title } });
  const courseId = r.data.course.id;
  r = await call('POST', `/admin/courses/${courseId}/modules`, { token: owner, body: { title: 'M1' } });
  r = await call('POST', `/admin/modules/${r.data.course.modules[0].id}/lessons`, { token: owner, body: { title: 'Aula' } });
  await call('PATCH', `/admin/courses/${courseId}`, { token: owner, body: { status: 'published' } });
  return { courseId, lessonId: r.data.lessonId };
}
const c1 = await makeCourse('Curso 1');
const c2 = await makeCourse('Curso 2');

// Permissões
let r = await call('GET', '/admin/cohorts', { token: a });
ok(r.status === 403, 'membro não acessa /admin/cohorts');

// CRUD
r = await call('POST', '/admin/cohorts', { token: owner, body: { name: 'T' } });
ok(r.status === 400, 'nome curto demais é rejeitado');
r = await call('POST', '/admin/cohorts', { token: owner, body: { name: 'Turma Janeiro' } });
ok(r.status === 201 && r.data.cohort.members.length === 0, 'cria turma');
const cohortId = r.data.cohort.id;
r = await call('PATCH', `/admin/cohorts/${cohortId}`, { token: owner, body: { name: 'Turma Janeiro 2027' } });
ok(r.data.cohort.name === 'Turma Janeiro 2027', 'renomeia turma');

// Cursos da turma
r = await call('PUT', `/admin/cohorts/${cohortId}/courses`, {
  token: owner,
  body: { courseIds: ['11111111-1111-4111-8111-111111111111'] },
});
ok(r.status === 400, 'curso inexistente é rejeitado');
r = await call('PUT', `/admin/cohorts/${cohortId}/courses`, { token: owner, body: { courseIds: [c1.courseId] } });
ok(r.status === 200 && r.data.cohort.courseIds.length === 1, 'vincula curso 1 à turma');

// Membros
r = await call('POST', `/admin/cohorts/${cohortId}/members`, { token: owner, body: { email: 'nao@t.test' } });
ok(r.status === 404, 'e-mail inexistente dá 404');
r = await call('GET', `/lessons/${c1.lessonId}`, { token: a });
ok(r.status === 403, 'antes da turma, aluno A bloqueado');
r = await call('POST', `/admin/cohorts/${cohortId}/members`, { token: owner, body: { email: 'A@t.test' } });
ok(r.status === 201 && r.data.cohort.members.length === 1, 'adiciona aluno A');
r = await call('POST', `/admin/cohorts/${cohortId}/members`, { token: owner, body: { email: 'a@t.test' } });
ok(r.data.cohort.members.length === 1, 'membro duplicado é ignorado');
const memberId = r.data.cohort.members[0].id;

// Acesso herdado
r = await call('GET', `/lessons/${c1.lessonId}`, { token: a });
ok(r.status === 200, 'aluno A acessa curso 1 pela turma');
r = await call('GET', `/lessons/${c2.lessonId}`, { token: a });
ok(r.status === 403, 'aluno A não acessa curso 2 (fora da turma)');
r = await call('GET', `/lessons/${c1.lessonId}`, { token: b });
ok(r.status === 403, 'aluno B (fora da turma) bloqueado');
r = await call('GET', '/courses', { token: a });
const byId = Object.fromEntries(r.data.courses.map((c) => [c.id, c.hasAccess]));
ok(byId[c1.courseId] === true && byId[c2.courseId] === false, 'catálogo reflete acesso por turma');
r = await call('PUT', `/lessons/${c1.lessonId}/progress`, { token: a, body: { completed: true } });
ok(r.status === 200 && r.data.progress.percent === 100, 'aluno da turma marca progresso');

r = await call('GET', '/admin/cohorts', { token: owner });
ok(r.data.cohorts[0].memberCount === 1 && r.data.cohorts[0].courseCount === 1, 'lista com contagens');

// Trocar cursos da turma muda o acesso
await call('PUT', `/admin/cohorts/${cohortId}/courses`, { token: owner, body: { courseIds: [c2.courseId] } });
r = await call('GET', `/lessons/${c1.lessonId}`, { token: a });
const r2 = await call('GET', `/lessons/${c2.lessonId}`, { token: a });
ok(r.status === 403 && r2.status === 200, 'trocar cursos da turma troca o acesso');

// Isolamento
await call('POST', '/platform/tenants', {
  host: 'localhost',
  body: { platformName: 'Vizinha', slug: 'vizinha', ownerName: 'V', email: 'v@t.test', password: 'segredo123' },
});
const other = await auth('/auth/login', { email: 'v@t.test' }, 'vizinha.localhost');
r = await call('GET', `/admin/cohorts/${cohortId}`, { host: 'vizinha.localhost', token: other });
ok(r.status === 404, 'outro tenant não vê a turma');
r = await call('DELETE', `/admin/cohort-members/${memberId}`, { host: 'vizinha.localhost', token: other });
ok(r.status === 404, 'outro tenant não remove membro');

// Remoção
r = await call('DELETE', `/admin/cohort-members/${memberId}`, { token: owner });
ok(r.status === 200 && r.data.cohort.members.length === 0, 'remove membro');
r = await call('GET', `/lessons/${c2.lessonId}`, { token: a });
ok(r.status === 403, 'acesso some ao sair da turma');
r = await call('DELETE', `/admin/cohorts/${cohortId}`, { token: owner });
ok(r.status === 200, 'exclui turma');
r = await call('GET', `/admin/cohorts/${cohortId}`, { token: owner });
ok(r.status === 404, 'turma excluída dá 404');

console.log(failures ? `\n${failures} FALHA(S)` : '\nTODOS OS TESTES PASSARAM');
process.exit(failures ? 1 : 0);
