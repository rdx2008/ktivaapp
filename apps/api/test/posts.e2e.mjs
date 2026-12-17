// Teste ponta a ponta: tipos de post, reações e melhor resposta. Mesma forma de rodar do courses.e2e.mjs.
const API = process.env.API_URL ?? process.argv[2] ?? 'http://127.0.0.1:4100';
const HOST = 'tipos.localhost';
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
  body: { platformName: 'Tipos Teste', slug: 'tipos', ownerName: 'Dona', email: 'dona@t.test', password: 'segredo123' },
});
const owner = await auth('/auth/login', { email: 'dona@t.test' });
const a = await auth('/auth/signup', { name: 'Aluno A', email: 'a@t.test' });
const b = await auth('/auth/signup', { name: 'Aluno B', email: 'b@t.test' });
const c = await auth('/auth/signup', { name: 'Aluno C', email: 'c@t.test' });
ok(owner && a && b && c, 'tokens');
let r = await call('GET', '/community/groups', { token: a });
const geral = r.data.groups[0].id;
const post = async (token, body) => (await call('POST', `/community/groups/${geral}/posts`, { token, body })).data?.post;
const points = async (token) => (await call('GET', '/gamification/me', { token })).data;

// Tipos de post
const plain = await post(a, { body: 'Bom dia' });
ok(plain.kind === 'post' && plain.resolved === false && plain.canResolve === false, 'sem tipo informado, o post é uma conversa');
const win = await post(a, { body: 'Fechei meu primeiro contrato', kind: 'win' });
const question = await post(a, { body: 'Como responder "está caro"?', kind: 'question' });
const tip = await post(b, { body: 'Mande a proposta em até 2 horas', kind: 'tip' });
ok(win.kind === 'win' && question.kind === 'question' && tip.kind === 'tip', 'post guarda o tipo');
ok(question.canResolve === true && win.canResolve === false, 'só dúvida tem melhor resposta');
r = await call('POST', `/community/groups/${geral}/posts`, { token: a, body: { body: 'x', kind: 'anuncio' } });
ok(r.status === 400, 'tipo inválido é rejeitado');
r = await call('GET', '/community/feed?kind=question', { token: b });
ok(r.status === 200 && r.data.posts.length === 1 && r.data.posts[0].id === question.id, 'feed filtra por tipo');
ok(r.data.posts[0].canResolve === false, 'colega não escolhe a melhor resposta');
r = await call('GET', '/community/feed', { token: b });
ok(r.data.posts.length === 4, 'sem filtro, o feed traz todos os tipos');
r = await call('GET', '/community/feed?kind=aviso', { token: b });
ok(r.status === 400, 'filtro com tipo inválido é rejeitado');

// Reações
r = await call('PUT', `/community/posts/${win.id}/like`, { token: b, body: { liked: true, reaction: 'clap' } });
ok(r.status === 200 && r.data.likeCount === 1 && r.data.reactions.clap === 1 && r.data.myReaction === 'clap', 'B aplaude a vitória');
r = await call('PUT', `/community/posts/${win.id}/like`, { token: c, body: { liked: true, reaction: 'inspired' } });
ok(r.data.likeCount === 2 && r.data.reactions.clap === 1 && r.data.reactions.inspired === 1, 'reações diferentes somam separadas');
r = await call('PUT', `/community/posts/${win.id}/like`, { token: b, body: { liked: true, reaction: 'inspired' } });
ok(r.data.likeCount === 2 && r.data.reactions.clap === 0 && r.data.reactions.inspired === 2 && r.data.myReaction === 'inspired', 'reagir de novo troca a reação, não duplica');
r = await call('PUT', `/community/posts/${win.id}/like`, { token: b, body: { liked: true } });
ok(r.data.reactions.like === 1 && r.data.myReaction === 'like', 'sem reação informada, vale como curtida');
r = await call('PUT', `/community/posts/${win.id}/like`, { token: b, body: { liked: true, reaction: 'raiva' } });
ok(r.status === 400, 'reação desconhecida é rejeitada');
r = await call('GET', '/community/feed?kind=win', { token: c });
ok(r.data.posts[0].myReaction === 'inspired' && r.data.posts[0].likedByMe && r.data.posts[0].reactions.like === 1 && r.data.posts[0].likeCount === 2, 'feed mostra as reações e a de quem está vendo');
ok((await points(a)).stats.likesReceived === 2, 'cada reação recebida vale 1 ponto');
r = await call('PUT', `/community/posts/${win.id}/like`, { token: b, body: { liked: false } });
ok(r.data.likeCount === 1 && r.data.myReaction === null, 'tirar a reação');

// Melhor resposta
r = await call('POST', `/community/posts/${question.id}/comments`, { token: b, body: { body: 'Volte ao valor antes do preço.' } });
const c1 = r.data.comments[0].id;
r = await call('POST', `/community/posts/${question.id}/comments`, { token: c, body: { body: 'Pergunte: caro comparado a quê?' } });
const c2 = r.data.comments.find((x) => x.id !== c1).id;
ok(r.data.comments.every((x) => x.best === false), 'comentário nasce sem ser a melhor resposta');
r = await call('PUT', `/community/comments/${c2}/best`, { body: { best: true } });
ok(r.status === 401, 'visitante não marca melhor resposta');
r = await call('PUT', `/community/comments/${c2}/best`, { token: b, body: { best: true } });
ok(r.status === 403, 'quem não fez a pergunta não marca');
r = await call('PUT', `/community/comments/${c2}/best`, { token: a, body: { best: true } });
ok(r.status === 200 && r.data.comments[0].id === c2 && r.data.comments[0].best, 'autor da dúvida marca, e a melhor resposta sobe para o topo');
r = await call('GET', '/community/feed?kind=question', { token: a });
ok(r.data.posts[0].resolved === true, 'dúvida aparece como resolvida');
let p = await points(c);
ok(p.stats.bestAnswers === 1 && p.points === 2 + 15, 'melhor resposta vale 15 pontos para quem respondeu');
r = await call('PUT', `/community/comments/${c1}/best`, { token: owner, body: { best: true } });
ok(r.status === 200 && r.data.comments.filter((x) => x.best).length === 1 && r.data.comments[0].id === c1, 'equipe troca a melhor resposta; só existe uma');
ok((await points(c)).stats.bestAnswers === 0 && (await points(b)).stats.bestAnswers === 1, 'os pontos acompanham a troca');
r = await call('PUT', `/community/comments/${c1}/best`, { token: a, body: { best: false } });
ok(r.data.comments.every((x) => !x.best), 'desmarcar a melhor resposta');
r = await call('GET', '/community/feed?kind=question', { token: a });
ok(r.data.posts[0].resolved === false, 'sem melhor resposta, a dúvida volta a ficar aberta');

// Responder a própria dúvida não dá pontos
r = await call('POST', `/community/posts/${question.id}/comments`, { token: a, body: { body: 'Descobri sozinho.' } });
const own = r.data.comments.find((x) => x.author.name === 'Aluno A').id;
await call('PUT', `/community/comments/${own}/best`, { token: a, body: { best: true } });
ok((await points(a)).stats.bestAnswers === 0, 'marcar a própria resposta não dá pontos');
r = await call('DELETE', `/community/comments/${own}`, { token: a });
ok(r.status === 200, 'apagar a melhor resposta');
r = await call('GET', '/community/feed?kind=question', { token: a });
ok(r.data.posts[0].resolved === false, 'apagada a melhor resposta, a dúvida reabre');

// Só dúvidas
r = await call('POST', `/community/posts/${tip.id}/comments`, { token: a, body: { body: 'Boa!' } });
r = await call('PUT', `/community/comments/${r.data.comments[0].id}/best`, { token: b, body: { best: true } });
ok(r.status === 400, 'dica não tem melhor resposta');
r = await call('PUT', '/community/comments/11111111-1111-4111-8111-111111111111/best', { token: a, body: { best: true } });
ok(r.status === 404, 'comentário inexistente');

// Outra plataforma
await call('POST', '/platform/tenants', {
  host: 'localhost',
  body: { platformName: 'Outra', slug: 'tipos2', ownerName: 'Outro', email: 'o@t2.test', password: 'segredo123' },
});
const other = await auth('/auth/login', { email: 'o@t2.test' }, 'tipos2.localhost');
r = await call('PUT', `/community/comments/${c1}/best`, { host: 'tipos2.localhost', token: other, body: { best: true } });
ok(r.status === 404, 'outra plataforma não marca melhor resposta');

console.log(failures ? `\n${failures} FALHA(S)` : '\nTODOS OS TESTES PASSARAM');
process.exit(failures ? 1 : 0);
