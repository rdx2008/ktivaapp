// Teste ponta a ponta da API da gamificação. Mesma forma de rodar do courses.e2e.mjs.
const API = process.env.API_URL ?? process.argv[2] ?? 'http://127.0.0.1:4100';
const HOST = 'game.localhost';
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
  body: { platformName: 'Game Teste', slug: 'game', ownerName: 'Dona', email: 'dona@g.test', password: 'segredo123' },
});
const owner = await auth('/auth/login', { email: 'dona@g.test' });
const a = await auth('/auth/signup', { name: 'Aluno A', email: 'a@g.test' });
const b = await auth('/auth/signup', { name: 'Aluno B', email: 'b@g.test' });
const c = await auth('/auth/signup', { name: 'Aluno C', email: 'c@g.test' });
ok(owner && a && b && c, 'tokens');

// Curso aberto com 2 aulas
let r = await call('POST', '/admin/courses', { token: owner, body: { title: 'Curso' } });
const courseId = r.data.course.id;
r = await call('POST', `/admin/courses/${courseId}/modules`, { token: owner, body: { title: 'M1' } });
const mod = r.data.course.modules.at(-1).id;
const lessonIds = [];
for (const t of ['Aula 1', 'Aula 2']) {
  r = await call('POST', `/admin/modules/${mod}/lessons`, { token: owner, body: { title: t } });
  lessonIds.push(r.data.course.modules.at(-1).lessons.at(-1).id);
}
await call('PATCH', `/admin/courses/${courseId}`, { token: owner, body: { status: 'published', access: 'open' } });

// Estado inicial
r = await call('GET', '/gamification/me');
ok(r.status === 401, 'visitante não vê pontos');
r = await call('GET', '/gamification/me', { token: a });
ok(r.status === 200 && r.data.points === 0 && r.data.level.number === 1 && r.data.level.name === 'Iniciante', 'aluno começa com 0 ponto no nível 1');
ok(r.data.achievements.length === 10 && r.data.achievements.every((x) => !x.unlocked), 'nenhuma conquista no início');
r = await call('GET', '/gamification/leaderboard', { token: a });
ok(r.status === 200 && r.data.entries.length === 0 && r.data.me === null, 'ranking vazio sem atividade');

// Aulas
r = await call('PUT', `/lessons/${lessonIds[0]}/progress`, { token: a, body: { completed: true } });
ok(r.status === 200, 'A conclui a aula 1');
r = await call('GET', '/gamification/me', { token: a });
ok(r.data.points === 10 && r.data.stats.lessons === 1 && r.data.stats.courses === 0, '1 aula = 10 pontos');
ok(r.data.achievements.find((x) => x.id === 'primeira-aula').unlocked, 'conquista "Primeiro passo" liberada');
await call('PUT', `/lessons/${lessonIds[0]}/progress`, { token: a, body: { completed: true } });
r = await call('GET', '/gamification/me', { token: a });
ok(r.data.points === 10, 'concluir a mesma aula de novo não soma');
await call('PUT', `/lessons/${lessonIds[1]}/progress`, { token: a, body: { completed: true } });
r = await call('GET', '/gamification/me', { token: a });
ok(r.data.points === 70 && r.data.stats.courses === 1, '2 aulas + curso concluído = 70 pontos');
ok(r.data.level.number === 2 && r.data.level.name === 'Aprendiz' && r.data.level.nextMin === 150, 'subiu para o nível 2');
ok(r.data.level.progressPercent === 20, 'avanço dentro do nível (20 de 100)');
ok(r.data.achievements.find((x) => x.id === 'primeiro-curso').unlocked, 'conquista "Formado" liberada');
await call('PUT', `/lessons/${lessonIds[1]}/progress`, { token: a, body: { completed: false } });
r = await call('GET', '/gamification/me', { token: a });
ok(r.data.points === 10 && r.data.stats.courses === 0, 'desmarcar a aula tira os pontos da aula e do curso');
await call('PUT', `/lessons/${lessonIds[1]}/progress`, { token: a, body: { completed: true } });

// Comunidade
r = await call('GET', '/community/groups', { token: b });
const geral = r.data.groups[0].id;
r = await call('POST', `/community/groups/${geral}/posts`, { token: b, body: { body: 'Oi' } });
const postId = r.data.post.id;
r = await call('GET', '/gamification/me', { token: b });
ok(r.data.points === 5 && r.data.stats.posts === 1, 'post = 5 pontos');
await call('PUT', `/community/posts/${postId}/like`, { token: b, body: { liked: true } });
r = await call('GET', '/gamification/me', { token: b });
ok(r.data.points === 5 && r.data.stats.likesReceived === 0, 'curtir o próprio post não vale ponto');
await call('PUT', `/community/posts/${postId}/like`, { token: a, body: { liked: true } });
await call('PUT', `/community/posts/${postId}/like`, { token: a, body: { liked: true } });
await call('PUT', `/community/posts/${postId}/like`, { token: owner, body: { liked: true } });
r = await call('GET', '/gamification/me', { token: b });
ok(r.data.points === 7 && r.data.stats.likesReceived === 2, 'curtidas de outras pessoas = 1 ponto cada, sem duplicar');
await call('PUT', `/community/posts/${postId}/like`, { token: a, body: { liked: false } });
r = await call('GET', '/gamification/me', { token: b });
ok(r.data.points === 6, 'descurtir tira o ponto');
r = await call('POST', `/community/posts/${postId}/comments`, { token: a, body: { body: 'Boa!' } });
const commentId = r.data.comments[0].id;
r = await call('GET', '/gamification/me', { token: a });
ok(r.data.points === 72 && r.data.stats.comments === 1, 'comentário = 2 pontos');

// Ranking: A=72, B=6, C=0; dona fica de fora
await call('POST', `/community/groups/${geral}/posts`, { token: owner, body: { body: 'Aviso da equipe' } });
r = await call('GET', '/gamification/leaderboard', { token: b });
ok(r.data.period === 'all' && r.data.entries.length === 2, 'ranking só com alunos que têm pontos');
ok(r.data.entries[0].user.name === 'Aluno A' && r.data.entries[0].points === 72 && r.data.entries[0].position === 1, 'A em 1º com 72');
ok(r.data.entries[1].user.name === 'Aluno B' && r.data.entries[1].isMe && r.data.me.position === 2, 'B em 2º e marcado como "eu"');
ok(r.data.entries[0].levelName === 'Aprendiz', 'ranking mostra o nível');
r = await call('GET', '/gamification/leaderboard', { token: owner });
ok(r.status === 200 && r.data.me === null && r.data.entries.length === 2, 'equipe vê o ranking mas não participa');
r = await call('GET', '/gamification/me', { token: owner });
ok(r.data.points === 5, 'equipe ainda vê os próprios pontos');
r = await call('GET', '/gamification/leaderboard', { token: c });
ok(r.data.me === null, 'aluno sem pontos não tem posição');
r = await call('GET', '/gamification/leaderboard?period=30d', { token: a });
ok(r.status === 200 && r.data.period === '30d' && r.data.entries[0].points === 72, 'ranking dos últimos 30 dias');
r = await call('GET', '/gamification/leaderboard?period=ano', { token: a });
ok(r.status === 400, 'período inválido é rejeitado');

// Dias seguidos e missão de hoje (A: 2 aulas e 1 comentário hoje; B: 1 post; C: nada)
r = await call('GET', '/gamification/today');
ok(r.status === 401, 'visitante não vê a missão do dia');
r = await call('GET', '/gamification/today', { token: c });
ok(r.status === 200 && r.data.streak.current === 0 && r.data.streak.best === 0 && !r.data.streak.activeToday, 'sem atividade, nenhum dia seguido');
ok(r.data.mission.length === 3 && r.data.mission.every((m) => !m.done), 'missão do dia começa em aberto');
ok(r.data.streak.week.length === 7 && r.data.streak.week.filter((d) => d.isToday).length === 1 && r.data.streak.week[0].label === 'seg', 'semana de segunda a domingo com hoje marcado');
r = await call('GET', '/gamification/today', { token: a });
ok(r.data.streak.current === 1 && r.data.streak.best === 1 && r.data.streak.activeToday, 'atividade hoje = 1 dia seguido');
ok(r.data.streak.week.find((d) => d.isToday).active, 'hoje aparece ativo na semana');
const done = (id) => r.data.mission.find((m) => m.id === id).done;
ok(done('lesson') && done('comment') && !done('post'), 'missão: aula e comentário feitos, post não');
ok(r.data.mission.find((m) => m.id === 'lesson').points === 10, 'missão mostra os pontos de cada passo');
r = await call('GET', '/gamification/today', { token: b });
ok(done('post') && !done('lesson') && !done('comment') && r.data.streak.current === 1, 'missão de B: só o post');

// Liga da semana
r = await call('GET', '/gamification/leaderboard?period=week', { token: b });
ok(r.status === 200 && r.data.period === 'week' && r.data.entries[0].user.name === 'Aluno A' && r.data.entries[0].points === 72, 'liga da semana soma a atividade desde segunda');
ok(r.data.me.position === 2, 'liga mostra a posição de quem está vendo');
ok(r.data.week.daysLeft >= 0 && r.data.week.daysLeft <= 6 && new Date(r.data.week.endsAt) > new Date(), 'liga termina no fim do domingo');
ok(r.data.week.lastPodium.length === 0, 'sem pódio da semana passada numa plataforma nova');
r = await call('GET', '/gamification/leaderboard', { token: b });
ok(r.data.week === undefined, 'ranking geral não traz dados da liga');

// Regras de dias seguidos, direto na função
{
  const { createRequire } = await import('node:module');
  const { streakFor, addDays, dayKey, weekStartKey } = createRequire(import.meta.url)('@plataforma/shared');
  const t = '2026-12-16'; // quarta
  const set = (...ns) => new Set(ns.map((n) => addDays(t, n)));
  let s = streakFor(set(0, -1, -2, -5, -6, -7, -8), t);
  ok(s.current === 3 && s.best === 4 && s.activeToday, 'sequência atual 3, melhor 4');
  s = streakFor(set(-1, -2), t);
  ok(s.current === 2 && !s.activeToday, 'sem atividade hoje, a sequência de ontem ainda vale');
  s = streakFor(set(-2), t);
  ok(s.current === 0 && s.best === 1, 'um dia inteiro parado zera a sequência');
  ok(weekStartKey(t) === '2026-12-14' && weekStartKey('2026-12-20') === '2026-12-14' && weekStartKey('2026-12-21') === '2026-12-21', 'a semana começa na segunda');
  ok(dayKey(new Date('2026-12-17T02:30:00Z')) === '2026-12-16' && dayKey(new Date('2026-12-17T03:00:00Z')) === '2026-12-17', 'o dia vira à meia-noite de Brasília');
  ok(streakFor(set(0), t).week.filter((d) => d.future).length === 4, 'dias que ainda não chegaram ficam marcados como futuros');
}

// Apagar tira pontos
await call('DELETE', `/community/comments/${commentId}`, { token: a });
r = await call('GET', '/gamification/me', { token: a });
ok(r.data.points === 70, 'apagar o comentário tira os pontos');
await call('DELETE', `/community/posts/${postId}`, { token: b });
r = await call('GET', '/gamification/me', { token: b });
ok(r.data.points === 0, 'apagar o post tira os pontos do post e das curtidas');

// Curso em rascunho não conta como concluído
await call('PATCH', `/admin/courses/${courseId}`, { token: owner, body: { status: 'draft' } });
r = await call('GET', '/gamification/me', { token: a });
ok(r.data.stats.courses === 0 && r.data.points === 20, 'curso despublicado deixa de contar como concluído');
await call('PATCH', `/admin/courses/${courseId}`, { token: owner, body: { status: 'published' } });

// Isolamento entre plataformas
await call('POST', '/platform/tenants', {
  host: 'localhost',
  body: { platformName: 'Outra', slug: 'game2', ownerName: 'Outro', email: 'o@g2.test', password: 'segredo123' },
});
const other = await auth('/auth/signup', { name: 'Fulano', email: 'f@g2.test' }, 'game2.localhost');
r = await call('GET', '/gamification/leaderboard', { host: 'game2.localhost', token: other });
ok(r.status === 200 && r.data.entries.length === 0, 'ranking de outra plataforma não mistura alunos');
r = await call('GET', '/gamification/me', { host: 'game2.localhost', token: a });
ok(r.status === 401, 'token de uma plataforma não vale na outra');

console.log(failures ? `\n${failures} FALHA(S)` : '\nTODOS OS TESTES PASSARAM');
process.exit(failures ? 1 : 0);
