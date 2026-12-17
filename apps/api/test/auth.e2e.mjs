// Teste ponta a ponta da trava de tentativas de login e dos cabeçalhos de segurança da API.
const API = process.env.API_URL ?? process.argv[2] ?? 'http://127.0.0.1:4100';
const HOST = 'trava.localhost';
let failures = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'OK  ' : 'FAIL'} ${msg}`);
  if (!cond) failures++;
};
async function post(path, body, host = HOST) {
  const res = await fetch(API + path, { method: 'POST', headers: { 'x-forwarded-host': host, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, data: await res.json().catch(() => null), headers: res.headers };
}
for (let i = 0; i < 60; i++) {
  try { if ((await fetch(API + '/health')).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 500));
}

await post('/platform/tenants', { platformName: 'Trava', slug: 'trava', ownerName: 'Dona', email: 'dona@t.test', password: 'segredo123' }, 'localhost');
await post('/platform/tenants', { platformName: 'Trava 2', slug: 'trava2', ownerName: 'Dona', email: 'dona@t.test', password: 'segredo123' }, 'localhost');
await post('/auth/signup', { name: 'Aluno', email: 'aluno@t.test', password: 'segredo123' });

let r = await post('/auth/login', { email: 'dona@t.test', password: 'segredo123' });
ok(r.status === 200, 'login normal funciona');
ok(r.headers.get('x-content-type-options') === 'nosniff' && r.headers.get('x-frame-options') === 'DENY' && r.headers.get('cache-control') === 'no-store', 'API responde com cabeçalhos de segurança');

// 9 erros + 1 acerto: o acerto zera a contagem
for (let i = 0; i < 9; i++) await post('/auth/login', { email: 'dona@t.test', password: 'errada-' + i });
r = await post('/auth/login', { email: 'dona@t.test', password: 'segredo123' });
ok(r.status === 200, '9 erros ainda não travam');
for (let i = 0; i < 9; i++) r = await post('/auth/login', { email: 'dona@t.test', password: 'errada-' + i });
ok(r.status === 401, 'acertar a senha zera a contagem de erros');
r = await post('/auth/login', { email: 'dona@t.test', password: 'errada-9' });
ok(r.status === 401, 'o 10º erro ainda responde senha inválida');
r = await post('/auth/login', { email: 'dona@t.test', password: 'errada-10' });
ok(r.status === 429, 'depois de 10 erros o login trava');
r = await post('/auth/login', { email: 'dona@t.test', password: 'segredo123' });
ok(r.status === 429, 'com a trava ativa, nem a senha certa entra');
r = await post('/auth/login', { email: 'DONA@t.test', password: 'segredo123' });
ok(r.status === 429, 'mudar maiúsculas no e-mail não fura a trava');

// A trava é por conta
r = await post('/auth/login', { email: 'aluno@t.test', password: 'segredo123' });
ok(r.status === 200, 'outra conta do mesmo cliente não é afetada');
r = await post('/auth/login', { email: 'dona@t.test', password: 'segredo123' }, 'trava2.localhost');
ok(r.status === 200, 'o mesmo e-mail em outro cliente não é afetado');

// E-mail que não existe também trava (não revela se a conta existe)
for (let i = 0; i < 10; i++) r = await post('/auth/login', { email: 'ninguem@t.test', password: 'x' + i });
ok(r.status === 401, 'e-mail inexistente responde igual a senha errada');
r = await post('/auth/login', { email: 'ninguem@t.test', password: 'x' });
ok(r.status === 429, 'e-mail inexistente também trava, sem revelar que a conta não existe');

console.log(failures ? `\n${failures} FALHA(S)` : '\nTODOS OS TESTES PASSARAM');
process.exit(failures ? 1 : 0);
