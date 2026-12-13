// Teste ponta a ponta da API da comunidade. Mesma forma de rodar do courses.e2e.mjs.
const API = process.env.API_URL ?? process.argv[2] ?? 'http://127.0.0.1:4100';
const HOST = 'comu.localhost';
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

// Setup: tenant, dono, aluno A (na turma) e aluno B (fora)
await call('POST', '/platform/tenants', {
  host: 'localhost',
  body: { platformName: 'Comunidade Teste', slug: 'comu', ownerName: 'Dona', email: 'dona@c.test', password: 'segredo123' },
});
const owner = await auth('/auth/login', { email: 'dona@c.test' });
const a = await auth('/auth/signup', { name: 'Aluno A', email: 'a@c.test' });
const b = await auth('/auth/signup', { name: 'Aluno B', email: 'b@c.test' });
ok(owner && a && b, 'tokens');

let r = await call('POST', '/admin/cohorts', { token: owner, body: { name: 'Turma VIP' } });
const cohortId = r.data.cohort.id;
r = await call('POST', `/admin/cohorts/${cohortId}/members`, { token: owner, body: { email: 'a@c.test' } });
const cohortMemberId = r.data.cohort.members[0].id;

// Acesso básico
r = await call('GET', '/community/groups');
ok(r.status === 401, 'visitante não entra na comunidade');
r = await call('GET', '/community/groups', { token: b });
ok(r.status === 200 && r.data.groups.length === 1 && r.data.groups[0].name === 'Geral', 'plataforma nasce com o grupo Geral');
const geral = r.data.groups[0].id;

// Admin de grupos
r = await call('GET', '/admin/community/groups', { token: a });
ok(r.status === 403, 'membro não gerencia grupos');
r = await call('POST', '/admin/community/groups', {
  token: owner,
  body: { name: 'Sala VIP', visibility: 'cohorts', cohortIds: ['11111111-1111-4111-8111-111111111111'] },
});
ok(r.status === 400, 'turma inexistente é rejeitada');
r = await call('POST', '/admin/community/groups', {
  token: owner,
  body: { name: 'Sala VIP', visibility: 'cohorts', cohortIds: [cohortId] },
});
ok(r.status === 201 && r.data.groups.length === 2, 'cria grupo fechado da turma');
const vip = r.data.groups.find((g) => g.name === 'Sala VIP').id;
ok(r.data.groups.find((g) => g.id === vip).cohortIds[0] === cohortId, 'grupo guarda a turma vinculada');

// Visibilidade por turma
r = await call('GET', '/community/groups', { token: a });
ok(r.data.groups.length === 2, 'aluno da turma vê o grupo fechado');
r = await call('GET', '/community/groups', { token: b });
ok(r.data.groups.length === 1, 'aluno de fora não vê o grupo fechado');
r = await call('GET', '/community/groups', { token: owner });
ok(r.data.groups.length === 2, 'equipe vê todos os grupos');

// Posts
r = await call('POST', `/community/groups/${vip}/posts`, { token: b, body: { body: 'intruso' } });
ok(r.status === 404, 'aluno de fora não posta no grupo fechado');
r = await call('POST', `/community/groups/${geral}/posts`, { token: a, body: { body: '   ' } });
ok(r.status === 400, 'post vazio é rejeitado');
r = await call('POST', `/community/groups/${vip}/posts`, { token: a, body: { body: 'Segredo da turma' } });
ok(r.status === 201 && r.data.post.group.name === 'Sala VIP' && r.data.post.canDelete, 'aluno da turma posta no grupo fechado');
const vipPost = r.data.post.id;
r = await call('POST', `/community/groups/${geral}/posts`, { token: a, body: { body: 'Olá, pessoal!' } });
const geralPost = r.data.post.id;

// Feed
r = await call('GET', '/community/feed', { token: b });
ok(r.status === 200 && r.data.posts.length === 1 && r.data.posts[0].id === geralPost, 'feed de quem está fora não traz post fechado');
r = await call('GET', '/community/feed', { token: a });
ok(r.data.posts.length === 2 && r.data.posts[0].id === geralPost, 'feed do aluno da turma traz os dois, mais novo primeiro');
r = await call('GET', `/community/feed?groupId=${vip}`, { token: b });
ok(r.status === 404, 'filtrar por grupo fechado dá 404 para quem está fora');
r = await call('GET', `/community/feed?groupId=${vip}`, { token: a });
ok(r.data.posts.length === 1, 'filtro por grupo');
r = await call('GET', '/community/feed?groupId=abc', { token: a });
ok(r.status === 400, 'groupId inválido dá 400');

// Curtidas
r = await call('PUT', `/community/posts/${vipPost}/like`, { token: b, body: { liked: true } });
ok(r.status === 404, 'não curte post de grupo fechado');
r = await call('PUT', `/community/posts/${geralPost}/like`, { token: b, body: { liked: true } });
await call('PUT', `/community/posts/${geralPost}/like`, { token: b, body: { liked: true } });
r = await call('PUT', `/community/posts/${geralPost}/like`, { token: owner, body: { liked: true } });
ok(r.data.likeCount === 2, 'curtida é idempotente e conta por pessoa');
r = await call('GET', '/community/feed', { token: b });
ok(r.data.posts[0].likedByMe === true && r.data.posts[0].likeCount === 2 && r.data.posts[0].canDelete === false, 'feed marca curtida e permissões');
r = await call('PUT', `/community/posts/${geralPost}/like`, { token: b, body: { liked: false } });
ok(r.data.likeCount === 1, 'descurtir');

// Comentários
r = await call('POST', `/community/posts/${vipPost}/comments`, { token: b, body: { body: 'oi' } });
ok(r.status === 404, 'não comenta em post de grupo fechado');
r = await call('POST', `/community/posts/${geralPost}/comments`, { token: b, body: { body: 'Bem-vindo!' } });
ok(r.status === 201 && r.data.comments.length === 1, 'comenta');
const commentId = r.data.comments[0].id;
r = await call('GET', `/community/posts/${geralPost}/comments`, { token: a });
ok(r.data.comments[0].author.name === 'Aluno B' && r.data.comments[0].canDelete === false, 'lista comentários');
r = await call('GET', '/community/feed', { token: a });
ok(r.data.posts[0].commentCount === 1, 'feed conta comentários');
r = await call('DELETE', `/community/comments/${commentId}`, { token: a });
ok(r.status === 403, 'não apaga comentário de outro');
r = await call('DELETE', `/community/comments/${commentId}`, { token: b });
ok(r.status === 200 && r.data.comments.length === 0, 'apaga o próprio comentário');

// Fixar
r = await call('PUT', `/community/posts/${geralPost}/pin`, { token: a, body: { pinned: true } });
ok(r.status === 403, 'membro não fixa post');
r = await call('PUT', `/community/posts/${geralPost}/pin`, { token: owner, body: { pinned: true } });
r = await call('GET', `/community/feed?groupId=${geral}`, { token: b });
ok(r.data.pinned.length === 1 && r.data.pinned[0].pinned && r.data.posts.length === 0, 'post fixado vai para o topo');
await call('PUT', `/community/posts/${geralPost}/pin`, { token: owner, body: { pinned: false } });

// Paginação
for (let i = 1; i <= 24; i++) {
  await call('POST', `/community/groups/${geral}/posts`, { token: b, body: { body: `Post ${i}` } });
}
r = await call('GET', `/community/feed?groupId=${geral}`, { token: b });
ok(r.data.posts.length === 20 && r.data.nextCursor && r.data.posts[0].body === 'Post 24', 'primeira página com 20 e cursor');
const r2 = await call('GET', `/community/feed?groupId=${geral}&before=${encodeURIComponent(r.data.nextCursor)}`, { token: b });
const seen = new Set([...r.data.posts, ...r2.data.posts].map((p) => p.id));
ok(r2.data.posts.length === 5 && r2.data.nextCursor === null && seen.size === 25, 'segunda página fecha sem repetir nem pular');

// Apagar posts
r = await call('DELETE', `/community/posts/${geralPost}`, { token: b });
ok(r.status === 403, 'não apaga post de outro');
r = await call('DELETE', `/community/posts/${geralPost}`, { token: owner });
ok(r.status === 200, 'equipe apaga qualquer post');

// Isolamento entre plataformas
await call('POST', '/platform/tenants', {
  host: 'localhost',
  body: { platformName: 'Outra', slug: 'comu2', ownerName: 'O', email: 'o@c.test', password: 'segredo123' },
});
const other = await auth('/auth/login', { email: 'o@c.test' }, 'comu2.localhost');
r = await call('GET', `/community/posts/${vipPost}/comments`, { host: 'comu2.localhost', token: other });
ok(r.status === 404, 'outra plataforma não lê o post');
r = await call('POST', `/community/groups/${geral}/posts`, { host: 'comu2.localhost', token: other, body: { body: 'x' } });
ok(r.status === 404, 'outra plataforma não posta no grupo');
r = await call('PATCH', `/admin/community/groups/${vip}`, { host: 'comu2.localhost', token: other, body: { name: 'hack' } });
ok(r.status === 404, 'outra plataforma não edita o grupo');

// Sair da turma tira o acesso ao grupo
await call('DELETE', `/admin/cohort-members/${cohortMemberId}`, { token: owner });
r = await call('GET', '/community/groups', { token: a });
ok(r.data.groups.length === 1, 'sair da turma tira o grupo fechado');
r = await call('DELETE', `/community/posts/${vipPost}`, { token: a });
ok(r.status === 404, 'nem o autor alcança o post depois de sair');

// Abrir o grupo e excluir
r = await call('PATCH', `/admin/community/groups/${vip}`, { token: owner, body: { visibility: 'all' } });
ok(r.data.groups.find((g) => g.id === vip).cohortIds.length === 0, 'abrir o grupo limpa as turmas');
r = await call('GET', '/community/groups', { token: b });
ok(r.data.groups.length === 2, 'grupo aberto aparece para todos');
r = await call('DELETE', `/admin/community/groups/${vip}`, { token: owner });
ok(r.status === 200 && r.data.groups.length === 1, 'exclui grupo');
r = await call('GET', `/community/posts/${vipPost}/comments`, { token: owner });
ok(r.status === 404, 'posts do grupo excluído somem');

console.log(failures ? `\n${failures} FALHA(S)` : '\nTODOS OS TESTES PASSARAM');
process.exit(failures ? 1 : 0);
