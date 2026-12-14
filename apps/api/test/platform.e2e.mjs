// Teste ponta a ponta do painel do dono da plataforma.
// A API precisa subir com PLATFORM_ADMIN_EMAIL=dono@plataforma.test e PLATFORM_ADMIN_PASSWORD=senha-do-dono-123.
const API = process.env.API_URL ?? process.argv[2] ?? 'http://127.0.0.1:4100';
const ROOT = 'localhost';
const ADMIN = { email: 'dono@plataforma.test', password: 'senha-do-dono-123' };
let failures = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'OK  ' : 'FAIL'} ${msg}`);
  if (!cond) failures++;
};

async function call(method, path, { host = ROOT, cookie, token, body, redirect = 'manual' } = {}) {
  const headers = { 'x-forwarded-host': host };
  if (cookie) headers.cookie = cookie;
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(API + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect });
  const setCookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  return { status: res.status, data: await res.json().catch(() => null), setCookie, location: res.headers.get('location'), raw: res.headers.getSetCookie().join('\n') };
}

for (let i = 0; i < 60; i++) {
  try { if ((await fetch(API + '/health')).ok) break; } catch {}
  await new Promise((r) => setTimeout(r, 500));
}

const newTenant = (slug, email) => ({ platformName: `Cliente ${slug}`, slug, ownerName: 'Dona', email, password: 'segredo123' });

// Estado inicial: cadastro aberto
let r = await call('GET', '/tenant/current');
ok(r.status === 200 && r.data.platform === true && r.data.signupOpen === true, 'cadastro público começa aberto');
r = await call('POST', '/platform/tenants', { body: newTenant('padm1', 'dona@p1.test') });
ok(r.status === 201, 'qualquer pessoa cria plataforma com o cadastro aberto');
const t1Url = r.data.url;
ok(t1Url === 'http://padm1.localhost:3000', 'endereço do cliente criado');

// Login do dono da plataforma
r = await call('GET', '/platform/admin/overview');
ok(r.status === 401, 'painel exige login');
r = await call('POST', '/platform/admin/login', { body: { email: ADMIN.email, password: 'errada' } });
ok(r.status === 401 && !r.setCookie, 'senha errada é recusada');
r = await call('POST', '/platform/admin/login', { body: { email: 'outro@x.test', password: ADMIN.password } });
ok(r.status === 401, 'e-mail errado é recusado');
r = await call('POST', '/platform/admin/login', { host: 'padm1.localhost', body: ADMIN });
ok(r.status === 404, 'login do painel não existe no endereço de um cliente');
r = await call('POST', '/platform/admin/login', { body: { email: 'DONO@plataforma.test', password: ADMIN.password } });
ok(r.status === 200 && r.setCookie.startsWith('psid=') && /httponly/i.test(r.raw) && /samesite=strict/i.test(r.raw), 'login certo devolve cookie httpOnly');
const cookie = r.setCookie;
ok(!JSON.stringify(r.data).includes(cookie.slice(5)), 'o token não vai no corpo da resposta');

// Sessão de cliente não vale como dono da plataforma (e vice-versa)
const ownerLogin = await call('POST', '/auth/login', { host: 'padm1.localhost', body: { email: 'dona@p1.test', password: 'segredo123' } });
r = await call('GET', '/platform/admin/overview', { cookie: ownerLogin.setCookie.replace('sid=', 'psid=') });
ok(r.status === 401, 'sessão de dono de cliente não abre o painel da plataforma');
r = await call('GET', '/admin/courses', { host: 'padm1.localhost', cookie: cookie.replace('psid=', 'sid=') });
ok(r.status === 401, 'sessão da plataforma não abre o painel de um cliente');
r = await call('GET', '/platform/admin/overview', { host: 'padm1.localhost', cookie });
ok(r.status === 404, 'painel da plataforma não existe no endereço de um cliente');

// Visão geral
await call('POST', '/auth/signup', { host: 'padm1.localhost', body: { name: 'Aluno', email: 'al@p1.test', password: 'segredo123' } });
await call('POST', '/admin/courses', { host: 'padm1.localhost', cookie: ownerLogin.setCookie, body: { title: 'Curso' } });
r = await call('GET', '/platform/admin/overview', { cookie });
const t1 = r.data.tenants.find((t) => t.slug === 'padm1');
ok(r.status === 200 && r.data.adminEmail === ADMIN.email && r.data.settings.signupOpen === true, 'visão geral traz configurações');
ok(t1 && t1.owner.email === 'dona@p1.test' && t1.memberCount === 1 && t1.courseCount === 1 && t1.postCount === 0, 'cliente listado com dono e contagens');
ok(t1.url === t1Url && t1.suspended === false, 'cliente com endereço e ativo');
ok(!JSON.stringify(r.data).includes('scrypt') && !JSON.stringify(r.data).toLowerCase().includes('password'), 'visão geral não expõe senhas');

// Fechar cadastro
r = await call('PUT', '/platform/admin/settings', { body: { signupOpen: false } });
ok(r.status === 401, 'mudar configuração exige login');
r = await call('PUT', '/platform/admin/settings', { cookie, body: { signupOpen: false } });
ok(r.status === 200 && r.data.settings.signupOpen === false, 'cadastro fechado');
r = await call('GET', '/tenant/current');
ok(r.data.signupOpen === false, 'a página inicial fica sabendo que o cadastro fechou');
r = await call('POST', '/platform/tenants', { body: newTenant('padm2', 'dona@p2.test') });
ok(r.status === 403, 'visitante não cria plataforma com o cadastro fechado');
r = await call('POST', '/platform/tenants', { cookie, body: newTenant('padm2', 'dona@p2.test') });
ok(r.status === 201, 'o dono da plataforma cria clientes mesmo com o cadastro fechado');
r = await call('PUT', '/platform/admin/settings', { cookie, body: { signupOpen: true } });
ok(r.data.settings.signupOpen === true && r.data.tenants.length >= 2, 'cadastro reaberto');

// Suspender
r = await call('PUT', `/platform/admin/tenants/${t1.id}/suspended`, { body: { suspended: true } });
ok(r.status === 401, 'suspender exige login');
r = await call('PUT', '/platform/admin/tenants/11111111-1111-4111-8111-111111111111/suspended', { cookie, body: { suspended: true } });
ok(r.status === 404, 'cliente inexistente = 404');
r = await call('PUT', `/platform/admin/tenants/${t1.id}/suspended`, { cookie, body: { suspended: true } });
ok(r.status === 200 && r.data.tenants.find((t) => t.id === t1.id).suspended === true, 'cliente suspenso');
r = await call('GET', '/tenant/current', { host: 'padm1.localhost' });
ok(r.status === 200 && r.data.tenant.suspended === true, 'a web fica sabendo que o cliente está suspenso');
r = await call('GET', '/courses', { host: 'padm1.localhost' });
ok(r.status === 403, 'vitrine do cliente suspenso fica fora do ar');
r = await call('POST', '/auth/login', { host: 'padm1.localhost', body: { email: 'dona@p1.test', password: 'segredo123' } });
ok(r.status === 403, 'ninguém entra no cliente suspenso');
r = await call('GET', '/admin/courses', { host: 'padm1.localhost', cookie: ownerLogin.setCookie });
ok(r.status === 403, 'sessão já aberta também é barrada');
r = await call('GET', '/courses', { host: 'padm2.localhost' });
ok(r.status === 200, 'os outros clientes continuam no ar');
r = await call('PUT', `/platform/admin/tenants/${t1.id}/suspended`, { cookie, body: { suspended: false } });
r = await call('GET', '/admin/courses', { host: 'padm1.localhost', cookie: ownerLogin.setCookie });
ok(r.status === 200, 'reativado, o cliente volta a funcionar');

// Acesso de suporte
r = await call('POST', `/platform/admin/tenants/${t1.id}/support-login`);
ok(r.status === 401, 'acesso de suporte exige login');
r = await call('POST', `/platform/admin/tenants/${t1.id}/support-login`, { cookie });
ok(r.status === 200 && r.data.url.startsWith('http://padm1.localhost:3000/api/auth/handoff?code='), 'link de suporte aponta para o endereço do cliente');
const code = new URL(r.data.url).searchParams.get('code');
r = await call('GET', `/auth/handoff?code=${code}`, { host: 'padm2.localhost' });
ok(r.status === 302 && r.location === '/entrar' && !r.setCookie, 'código de um cliente não funciona em outro');
r = await call('GET', '/auth/handoff?code=codigo-inventado', { host: 'padm1.localhost' });
ok(r.status === 302 && r.location === '/entrar' && !r.setCookie, 'código inventado não entra');
r = await call('GET', `/auth/handoff?code=${code}`, { host: 'padm1.localhost' });
ok(r.status === 302 && r.location === '/admin/cursos' && r.setCookie.startsWith('sid='), 'código certo entra e leva ao painel do cliente');
const support = r.setCookie;
r = await call('GET', '/auth/me', { host: 'padm1.localhost', cookie: support });
ok(r.status === 200 && r.data.user.role === 'owner' && r.data.user.email === 'dona@p1.test', 'a sessão de suporte é a do dono do cliente');
r = await call('GET', `/auth/handoff?code=${code}`, { host: 'padm1.localhost' });
ok(r.status === 302 && r.location === '/entrar' && !r.setCookie, 'o código só funciona uma vez');

// Sair
r = await call('POST', '/platform/admin/logout', { cookie });
ok(r.status === 200, 'logout');
r = await call('GET', '/platform/admin/overview', { cookie });
ok(r.status === 401, 'depois de sair, a sessão não vale mais');

// Trava de tentativas (por último: bloqueia o login por 15 minutos)
let last;
for (let i = 0; i < 12; i++) last = await call('POST', '/platform/admin/login', { body: { email: ADMIN.email, password: 'chute-' + i } });
ok(last.status === 429, 'muitas senhas erradas travam o login');
r = await call('POST', '/platform/admin/login', { body: ADMIN });
ok(r.status === 429, 'com a trava ativa, nem a senha certa entra');

console.log(failures ? `\n${failures} FALHA(S)` : '\nTODOS OS TESTES PASSARAM');
process.exit(failures ? 1 : 0);
