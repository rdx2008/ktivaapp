// Teste ponta a ponta da API da visão geral do painel. Mesma forma de rodar do courses.e2e.mjs.
const API = process.env.API_URL ?? process.argv[2] ?? 'http://127.0.0.1:4100';
const HOST = 'ins.localhost';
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


await call('POST', '/platform/tenants', {
  host: 'localhost',
  body: { platformName: 'Insights', slug: 'ins', ownerName: 'Dona', email: 'dona@i.test', password: 'segredo123' },
});
const owner = await auth('/auth/login', { email: 'dona@i.test' });
const alunos = [];
for (const n of ['a', 'b', 'c', 'd']) alunos.push(await auth('/auth/signup', { name: 'Aluno ' + n.toUpperCase(), email: `${n}@i.test` }));
ok(owner && alunos.every(Boolean), 'tokens');

let r = await call('GET', '/admin/insights', { token: alunos[0] });
ok(r.status === 403, 'membro não vê a visão geral');
r = await call('GET', '/admin/insights');
ok(r.status === 401, 'visitante não vê a visão geral');
r = await call('GET', '/admin/insights', { token: owner });
ok(r.status === 200 && r.data.course === null && r.data.courses.length === 0, 'sem cursos: visão geral vazia');
ok(r.data.members === 4 && r.data.activeLast7Days === 4 && r.data.cold.length === 0, 'alunos recém-cadastrados contam como ativos');
ok(r.data.activity.length === 84 && r.data.activity.at(-1).date === new Date().toISOString().slice(0, 10), '84 dias de atividade, terminando hoje');

// Curso aberto com 4 aulas em 2 módulos
r = await call('POST', '/admin/courses', { token: owner, body: { title: 'Curso' } });
const courseId = r.data.course.id;
const lessonIds = [];
for (const m of ['M1', 'M2']) {
  r = await call('POST', `/admin/courses/${courseId}/modules`, { token: owner, body: { title: m } });
  const mod = r.data.course.modules.at(-1).id;
  for (const t of ['x', 'y']) {
    r = await call('POST', `/admin/modules/${mod}/lessons`, { token: owner, body: { title: `${m} ${t}` } });
    lessonIds.push(r.data.course.modules.at(-1).lessons.at(-1).id);
  }
}
await call('PATCH', `/admin/courses/${courseId}`, { token: owner, body: { status: 'published', access: 'open' } });

r = await call('GET', '/admin/insights', { token: owner });
ok(r.data.course.id === courseId && r.data.course.started === 0 && r.data.course.lessons.length === 4, 'curso publicado aparece com as 4 aulas');
ok(r.data.course.lessons.map((l) => l.title).join() === 'M1 x,M1 y,M2 x,M2 y' && r.data.course.lessons[3].order === 4, 'aulas na ordem do curso');
ok(r.data.course.biggestDrop === null, 'sem conclusões não há queda');

// A, B, C concluem a aula 1; A e B a 2; só A a 3 e a 4. Dona conclui tudo (não conta).
const done = (token, i) => call('PUT', `/lessons/${lessonIds[i]}/progress`, { token, body: { completed: true } });
for (const t of alunos.slice(0, 3)) await done(t, 0);
for (const t of alunos.slice(0, 2)) await done(t, 1);
await done(alunos[0], 2);
await done(alunos[0], 3);
for (let i = 0; i < 4; i++) await done(owner, i);

r = await call('GET', '/admin/insights', { token: owner });
ok(r.data.course.started === 3, '3 alunos começaram (a equipe não conta)');
ok(r.data.course.lessons.map((l) => l.completed).join() === '3,2,1,1', 'conclusões por aula: 3, 2, 1, 1');
const d = r.data.course.biggestDrop;
ok(d && d.order === 2 && d.lost === 1 && d.percent === 33, 'maior queda: aula 2 perde 1 aluno (33%)');
ok(r.data.activity.at(-1).count === 11, 'atividade de hoje soma as 11 aulas concluídas (alunos e equipe)');

// Segundo curso e seleção por parâmetro
r = await call('POST', '/admin/courses', { token: owner, body: { title: 'Outro' } });
const c2 = r.data.course.id;
r = await call('GET', `/admin/insights?courseId=${c2}`, { token: owner });
ok(r.data.course.id === c2 && r.data.courses.length === 2 && r.data.course.lessons.length === 0, 'escolhe o curso pelo parâmetro');
r = await call('GET', '/admin/insights?courseId=11111111-1111-4111-8111-111111111111', { token: owner });
ok(r.status === 200 && r.data.course.id === courseId, 'curso inexistente cai no primeiro publicado');
r = await call('GET', '/admin/insights?courseId=abc', { token: owner });
ok(r.status === 400, 'parâmetro inválido é rejeitado');

// Isolamento
await call('POST', '/platform/tenants', {
  host: 'localhost',
  body: { platformName: 'Outra', slug: 'ins2', ownerName: 'Outro', email: 'o@i2.test', password: 'segredo123' },
});
const other = await auth('/auth/login', { email: 'o@i2.test' }, 'ins2.localhost');
r = await call('GET', `/admin/insights?courseId=${courseId}`, { host: 'ins2.localhost', token: other });
ok(r.status === 200 && r.data.course === null && r.data.members === 0, 'outro cliente não enxerga cursos nem alunos daqui');

console.log(failures ? `\n${failures} FALHA(S)` : '\nTODOS OS TESTES PASSARAM');
process.exit(failures ? 1 : 0);
