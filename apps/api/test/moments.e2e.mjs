// Teste ponta a ponta: momentos marcados no vídeo. Mesma forma de rodar do courses.e2e.mjs.
const API = process.env.API_URL ?? process.argv[2] ?? 'http://127.0.0.1:4100';
const HOST = 'momentos.localhost';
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
  body: { platformName: 'Momentos Teste', slug: 'momentos', ownerName: 'Dona', email: 'dona@m.test', password: 'segredo123' },
});
const owner = await auth('/auth/login', { email: 'dona@m.test' });
const a = await auth('/auth/signup', { name: 'Aluno A', email: 'a@m.test' });
const b = await auth('/auth/signup', { name: 'Aluno B', email: 'b@m.test' });
const c = await auth('/auth/signup', { name: 'Aluno C', email: 'c@m.test' });
ok(owner && a && b && c, 'tokens');

// Curso fechado: aula 1 (10 min), aula 2 de degustação, aula 3 sem duração. A e B matriculados; C não.
let r = await call('POST', '/admin/courses', { token: owner, body: { title: 'Vendas' } });
const courseId = r.data.course.id;
r = await call('POST', `/admin/courses/${courseId}/modules`, { token: owner, body: { title: 'M1' } });
const mod = r.data.course.modules.at(-1).id;
const mk = async ({ title, ...rest }) => {
  const id = (await call('POST', `/admin/modules/${mod}/lessons`, { token: owner, body: { title } })).data.course.modules.at(-1).lessons.at(-1).id;
  if (Object.keys(rest).length) await call('PATCH', `/admin/lessons/${id}`, { token: owner, body: rest });
  return id;
};
const l1 = await mk({ title: 'Objeções', videoUrl: 'https://cdn.exemplo.test/aula.mp4', durationSeconds: 600 });
const l2 = await mk({ title: 'Degustação', isFreePreview: true });
const l3 = await mk({ title: 'Sem duração' });
r = await call('PATCH', `/admin/courses/${courseId}`, { token: owner, body: { status: 'published', access: 'restricted' } });
ok(r.status === 200, 'curso publicado e fechado');
await call('POST', `/admin/courses/${courseId}/enrollments`, { token: owner, body: { email: 'a@m.test' } });
r = await call('POST', `/admin/courses/${courseId}/enrollments`, { token: owner, body: { email: 'b@m.test' } });
ok(r.status < 300, 'A e B matriculados');
const M = (id) => `/lessons/${id}/moments`;

// Lista vazia e criação
r = await call('GET', M(l1), { token: a });
ok(r.status === 200 && r.data.moments.length === 0, 'aula começa sem momentos');
r = await call('POST', M(l1), { token: a, body: { seconds: 410, body: 'Como contornar "está caro"' } });
ok(r.status === 201 && r.data.moments.length === 1 && r.data.moments[0].seconds === 410 && r.data.moments[0].author.name === 'Aluno A', 'A marca um momento');
const m1 = r.data.moments[0].id;
r = await call('POST', M(l1), { token: b, body: { seconds: 95, body: 'A pergunta que abre a conversa' } });
ok(r.data.moments.length === 2 && r.data.moments[0].seconds === 95, 'momentos vêm em ordem de tempo');
const m2 = r.data.moments[0].id;
ok(r.data.moments.find((x) => x.id === m2).canDelete && !r.data.moments.find((x) => x.id === m1).canDelete, 'cada um só apaga o que marcou');
r = await call('GET', M(l1), { token: owner });
ok(r.data.moments.every((x) => x.canDelete), 'equipe pode apagar qualquer momento');

// Validação
r = await call('POST', M(l1), { token: a, body: { seconds: 601, body: 'depois do fim' } });
ok(r.status === 400, 'tempo depois do fim da aula é rejeitado');
r = await call('POST', M(l1), { token: a, body: { seconds: 600, body: 'no último segundo' } });
ok(r.status === 201, 'o último segundo da aula vale');
r = await call('POST', M(l1), { token: a, body: { seconds: -1, body: 'x' } });
ok(r.status === 400, 'tempo negativo é rejeitado');
r = await call('POST', M(l1), { token: a, body: { seconds: 12.5, body: 'x' } });
ok(r.status === 400, 'tempo quebrado é rejeitado');
r = await call('POST', M(l1), { token: a, body: { seconds: 10, body: '   ' } });
ok(r.status === 400, 'momento sem texto é rejeitado');
r = await call('POST', M(l1), { token: a, body: { seconds: 10, body: 'x'.repeat(501) } });
ok(r.status === 400, 'texto longo demais é rejeitado');
r = await call('POST', M(l3), { token: a, body: { seconds: 5000, body: 'aula sem duração cadastrada' } });
ok(r.status === 201, 'sem duração cadastrada, não há limite de tempo da aula');

// Acesso: igual ao do vídeo
r = await call('GET', M(l1));
ok(r.status === 403, 'visitante não vê momentos de aula fechada');
r = await call('GET', M(l1), { token: c });
ok(r.status === 403, 'aluno sem matrícula não vê momentos');
r = await call('POST', M(l1), { token: c, body: { seconds: 1, body: 'x' } });
ok(r.status === 403, 'aluno sem matrícula não marca momento');
r = await call('POST', M(l2), { token: c, body: { seconds: 3, body: 'Na degustação' } });
ok(r.status === 201, 'aula de degustação aceita momento de quem está logado');
r = await call('GET', M(l2));
ok(r.status === 200 && r.data.moments.length === 1 && r.data.moments[0].canDelete === false, 'visitante vê os momentos da degustação, sem poder apagar');
r = await call('POST', M(l2), { body: { seconds: 3, body: 'x' } });
ok(r.status === 401, 'visitante não marca momento');
r = await call('GET', '/lessons/11111111-1111-4111-8111-111111111111/moments', { token: a });
ok(r.status === 404, 'aula inexistente');

// Apagar
r = await call('DELETE', `/moments/${m1}`, { token: b });
ok(r.status === 403, 'colega não apaga o momento do outro');
r = await call('DELETE', `/moments/${m1}`, { token: c });
ok(r.status === 403, 'sem acesso à aula, não apaga');
r = await call('DELETE', `/moments/${m1}`, { token: a });
ok(r.status === 200 && !r.data.moments.some((x) => x.id === m1), 'autor apaga o próprio momento');
r = await call('DELETE', `/moments/${m2}`, { token: owner });
ok(r.status === 200 && !r.data.moments.some((x) => x.id === m2), 'equipe apaga momento de aluno');
r = await call('DELETE', `/moments/${m2}`, { token: owner });
ok(r.status === 404, 'momento já apagado');

// Limite por aluno
let last;
for (let i = 0; i < 21; i++) last = await call('POST', M(l3), { token: b, body: { seconds: i, body: `m${i}` } });
ok(last.status === 400, 'o 21º momento do mesmo aluno na aula é recusado');
r = await call('GET', M(l3), { token: b });
ok(r.data.moments.filter((x) => x.author.name === 'Aluno B').length === 20, 'ficam 20 momentos');

// Apagar a aula leva os momentos
await call('DELETE', `/admin/lessons/${l3}`, { token: owner });
r = await call('GET', M(l3), { token: b });
ok(r.status === 404, 'apagada a aula, os momentos somem');

// Outra plataforma
await call('POST', '/platform/tenants', {
  host: 'localhost',
  body: { platformName: 'Outra', slug: 'momentos2', ownerName: 'Outro', email: 'o@m2.test', password: 'segredo123' },
});
const other = await auth('/auth/login', { email: 'o@m2.test' }, 'momentos2.localhost');
r = await call('GET', M(l2), { host: 'momentos2.localhost', token: other });
ok(r.status === 404, 'outra plataforma não lê os momentos');
r = await call('GET', M(l2), { token: c });
r = await call('DELETE', `/moments/${r.data.moments[0].id}`, { host: 'momentos2.localhost', token: other });
ok(r.status === 404, 'outra plataforma não apaga momento');

// Formato do tempo
{
  const { createRequire } = await import('node:module');
  const { formatTimestamp, parseTimestamp, resolveVideo, videoAt } = createRequire(import.meta.url)('@plataforma/shared');
  const at = (url, s) => videoAt(resolveVideo(url), s);
  ok(at('https://youtu.be/abcdef12345', 250) === 'https://www.youtube-nocookie.com/embed/abcdef12345?rel=0&modestbranding=1&start=250&autoplay=1', 'YouTube abre no segundo pedido');
  ok(at('https://vimeo.com/123456/abc123', 75) === 'https://player.vimeo.com/video/123456?h=abc123&autoplay=1#t=75s', 'Vimeo abre no segundo pedido');
  ok(at('https://iframe.mediadelivery.net/embed/1/abc', 10) === null && at('https://cdn.exemplo.test/a.mp4', 10) === null, 'Bunny e arquivo não usam endereço com tempo');
  ok(formatTimestamp(75) === '1:15' && formatTimestamp(5) === '0:05' && formatTimestamp(3725) === '1:02:05', 'tempo escrito como 1:15 e 1:02:05');
  ok(parseTimestamp('1:15') === 75 && parseTimestamp('75') === 75 && parseTimestamp('1:02:05') === 3725, 'tempo lido de 1:15, 75 e 1:02:05');
  ok(parseTimestamp('1:75') === null && parseTimestamp('abc') === null && parseTimestamp('') === null && parseTimestamp('1:2:3:4') === null, 'tempo inválido é recusado');
}

console.log(failures ? `\n${failures} FALHA(S)` : '\nTODOS OS TESTES PASSARAM');
process.exit(failures ? 1 : 0);
