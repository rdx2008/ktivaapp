// Teste ponta a ponta da API das integrações (webhooks Hotmart e Kiwify). Mesma forma de rodar do courses.e2e.mjs.
const API = process.env.API_URL ?? process.argv[2] ?? 'http://127.0.0.1:4100';
const HOST = 'hook.localhost';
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

import { createHmac } from 'node:crypto';

// Webhook cru: controla corpo, cabeçalhos e query como a plataforma de vendas faria.
async function hook(url, raw, headers = {}) {
  const path = new URL(url).pathname.replace(/^\/api/, '') + new URL(url).search;
  const res = await fetch(API + path, { method: 'POST', headers: { 'x-forwarded-host': HOST, 'content-type': 'application/json', ...headers }, body: raw });
  return { status: res.status, data: await res.json().catch(() => null) };
}
const hotmart = (event, productId, email) => JSON.stringify({ id: 'evt', event, version: '2.0.0', data: { product: { id: productId, name: 'P' }, buyer: { email, name: 'Comprador' }, purchase: { transaction: 'HP1', status: 'APPROVED' } } });
const kiwify = (type, productId, email) => JSON.stringify({ order_id: 'o1', order_status: 'paid', webhook_event_type: type, Product: { product_id: productId, product_name: 'P' }, Customer: { full_name: 'Comprador', email } });
const sign = (raw, token) => createHmac('sha1', token).update(raw).digest('hex');

await call('POST', '/platform/tenants', {
  host: 'localhost',
  body: { platformName: 'Hook Teste', slug: 'hook', ownerName: 'Dona', email: 'dona@h.test', password: 'segredo123' },
});
const owner = await auth('/auth/login', { email: 'dona@h.test' });
const a = await auth('/auth/signup', { name: 'Aluno A', email: 'a@h.test' });
ok(owner && a, 'tokens');

// Curso restrito e turma com outro curso
let r = await call('POST', '/admin/courses', { token: owner, body: { title: 'Curso Pago' } });
const courseId = r.data.course.id;
await call('PATCH', `/admin/courses/${courseId}`, { token: owner, body: { status: 'published', access: 'restricted' } });
r = await call('POST', '/admin/courses', { token: owner, body: { title: 'Curso da Turma' } });
const course2 = r.data.course.id;
await call('PATCH', `/admin/courses/${course2}`, { token: owner, body: { status: 'published', access: 'restricted' } });
r = await call('POST', '/admin/cohorts', { token: owner, body: { name: 'Turma Kiwify' } });
const cohortId = r.data.cohort.id;
await call('PUT', `/admin/cohorts/${cohortId}/courses`, { token: owner, body: { courseIds: [course2] } });
const hasAccess = async (token, id) => (await call('GET', `/courses/${id}`, { token })).data.course.hasAccess;
ok((await hasAccess(a, courseId)) === false, 'aluno começa sem acesso ao curso pago');

// Painel
r = await call('GET', '/admin/integrations', { token: a });
ok(r.status === 403, 'membro não vê integrações');
r = await call('GET', '/admin/integrations', { token: owner });
ok(r.status === 200 && r.data.integrations.length === 2 && r.data.events.length === 0, 'painel lista Hotmart e Kiwify');
const urlOf = (d, p) => d.integrations.find((i) => i.provider === p).webhookUrl;
let hotUrl = urlOf(r.data, 'hotmart');
let kiwUrl = urlOf(r.data, 'kiwify');
ok(/^http:\/\/hook\.localhost(:\d+)?\/api\/webhooks\/hotmart\/[\w-]{20,}$/.test(hotUrl), 'URL do webhook usa o endereço do cliente e uma chave longa');
r = await call('GET', '/admin/integrations', { token: owner });
ok(urlOf(r.data, 'hotmart') === hotUrl, 'a URL não muda a cada consulta');

r = await call('POST', '/admin/integrations/hotmart/products', { token: owner, body: { externalProductId: '111' } });
ok(r.status === 400, 'vínculo sem curso nem turma é rejeitado');
r = await call('POST', '/admin/integrations/hotmart/products', { token: owner, body: { externalProductId: '111', courseId, cohortId } });
ok(r.status === 400, 'vínculo com curso e turma juntos é rejeitado');
r = await call('POST', '/admin/integrations/hotmart/products', { token: owner, body: { externalProductId: '111', courseId: '11111111-1111-4111-8111-111111111111' } });
ok(r.status === 400, 'curso inexistente é rejeitado');
r = await call('POST', '/admin/integrations/stripe/products', { token: owner, body: { externalProductId: '111', courseId } });
ok(r.status === 400, 'plataforma desconhecida é rejeitada');
r = await call('POST', '/admin/integrations/hotmart/products', { token: owner, body: { externalProductId: '111', courseId } });
ok(r.status === 200 && urlOf(r.data, 'hotmart') && r.data.integrations[0].products[0].target.name === 'Curso Pago', 'produto Hotmart 111 -> Curso Pago');
r = await call('POST', '/admin/integrations/hotmart/products', { token: owner, body: { externalProductId: '111', courseId } });
ok(r.status === 400, 'vínculo repetido é rejeitado');
r = await call('POST', '/admin/integrations/kiwify/products', { token: owner, body: { externalProductId: 'kw-9', cohortId } });
const kiwProductLink = r.data.integrations.find((i) => i.provider === 'kiwify').products[0];
ok(r.status === 200 && kiwProductLink.target.type === 'cohort', 'produto Kiwify kw-9 -> Turma');

// Hotmart: chave e hottok
r = await hook(hotUrl.replace(/[\w-]+$/, 'chave-errada'), hotmart('PURCHASE_APPROVED', 111, 'a@h.test'));
ok(r.status === 404, 'chave errada na URL = 404');
ok((await hasAccess(a, courseId)) === false, 'chave errada não libera nada');
r = await hook(hotUrl, hotmart('PURCHASE_APPROVED', 111, 'A@H.test'));
ok(r.status === 200 && r.data.result === 'granted', 'compra aprovada libera (sem segredo cadastrado; e-mail sem diferenciar maiúsculas)');
ok((await hasAccess(a, courseId)) === true, 'aluno agora acessa o curso');
r = await hook(hotUrl, hotmart('PURCHASE_APPROVED', 111, 'a@h.test'));
ok(r.status === 200 && r.data.result === 'granted', 'webhook repetido não quebra');
r = await call('GET', `/admin/courses/${courseId}/enrollments`, { token: owner });
ok(r.data.enrollments.length === 1 && r.data.enrollments[0].source === 'hotmart', 'uma matrícula só, com origem hotmart');

r = await call('PUT', '/admin/integrations/hotmart', { token: owner, body: { secret: 'meu-hottok-123' } });
ok(r.status === 200 && r.data.integrations.find((i) => i.provider === 'hotmart').hasSecret && !JSON.stringify(r.data).includes('meu-hottok'), 'hottok salvo e nunca devolvido');
r = await hook(hotUrl, hotmart('PURCHASE_REFUNDED', 111, 'a@h.test'));
ok(r.status === 401, 'com hottok cadastrado, webhook sem cabeçalho é recusado');
r = await hook(hotUrl, hotmart('PURCHASE_REFUNDED', 111, 'a@h.test'), { 'x-hotmart-hottok': 'errado' });
ok(r.status === 401 && (await hasAccess(a, courseId)) === true, 'hottok errado é recusado e não remove acesso');
r = await hook(hotUrl, hotmart('PURCHASE_REFUNDED', 111, 'a@h.test'), { 'x-hotmart-hottok': 'meu-hottok-123' });
ok(r.status === 200 && r.data.result === 'revoked' && (await hasAccess(a, courseId)) === false, 'reembolso remove o acesso');

// Matrícula manual sobrevive a reembolso
await call('POST', `/admin/courses/${courseId}/enrollments`, { token: owner, body: { email: 'a@h.test' } });
await hook(hotUrl, hotmart('PURCHASE_CHARGEBACK', 111, 'a@h.test'), { 'x-hotmart-hottok': 'meu-hottok-123' });
ok((await hasAccess(a, courseId)) === true, 'reembolso não derruba matrícula feita à mão pelo dono');

// Eventos sem ação e produto sem vínculo
r = await hook(hotUrl, hotmart('PURCHASE_BILLET_PRINTED', 111, 'a@h.test'), { 'x-hotmart-hottok': 'meu-hottok-123' });
ok(r.status === 200 && r.data.result === 'ignored', 'evento sem ação responde 200 e é ignorado');
r = await hook(hotUrl, hotmart('PURCHASE_APPROVED', 999, 'a@h.test'), { 'x-hotmart-hottok': 'meu-hottok-123' });
ok(r.status === 200 && r.data.result === 'ignored', 'produto não vinculado é ignorado');
r = await hook(hotUrl, '{"qualquer":"coisa"}', { 'x-hotmart-hottok': 'meu-hottok-123' });
ok(r.status === 200 && r.data.result === 'ignored', 'corpo inesperado não derruba a API');

// Kiwify: assinatura HMAC-SHA1 do corpo cru
const vector = '{"order_id":"9b1c2d3e-0000-4000-8000-000000000001","order_status":"paid","webhook_event_type":"order_approved"}';
ok(sign(vector, 'kiwify-token-de-teste') === 'bf18f352a4f981b91dfa3f6d8742a81080ab8c86', 'assinatura confere com o exemplo da documentação da Kiwify');
await call('PUT', '/admin/integrations/kiwify', { token: owner, body: { secret: 'kiwify-token-de-teste' } });
let raw = kiwify('order_approved', 'kw-9', 'novo@h.test');
r = await hook(kiwUrl, raw);
ok(r.status === 401, 'Kiwify sem assinatura é recusado');
r = await hook(`${kiwUrl}?signature=${sign(raw + ' ', 'kiwify-token-de-teste')}`, raw);
ok(r.status === 401, 'assinatura de outro corpo é recusada');
r = await hook(`${kiwUrl}?signature=${sign(raw, 'kiwify-token-de-teste')}`, raw);
ok(r.status === 200 && r.data.result === 'pending', 'comprador sem conta fica pendente');
const novo = await auth('/auth/signup', { name: 'Novo Aluno', email: 'novo@h.test' });
ok((await hasAccess(novo, course2)) === true, 'ao se cadastrar com o e-mail da compra, o acesso da turma é liberado');
r = await call('GET', `/admin/cohorts/${cohortId}`, { token: owner });
ok(r.data.cohort.members.length === 1, 'entrou na turma vinculada ao produto');
ok((await hasAccess(novo, courseId)) === false, 'não ganha curso que não comprou');
raw = kiwify('chargeback', 'kw-9', 'novo@h.test');
r = await hook(`${kiwUrl}?signature=${sign(raw, 'kiwify-token-de-teste')}`, raw);
ok(r.data.result === 'revoked' && (await hasAccess(novo, course2)) === false, 'chargeback tira da turma');

// Pendente cancelado antes do cadastro
raw = kiwify('order_approved', 'kw-9', 'desistiu@h.test');
await hook(`${kiwUrl}?signature=${sign(raw, 'kiwify-token-de-teste')}`, raw);
raw = kiwify('order_refunded', 'kw-9', 'desistiu@h.test');
await hook(`${kiwUrl}?signature=${sign(raw, 'kiwify-token-de-teste')}`, raw);
const desistiu = await auth('/auth/signup', { name: 'Desistiu', email: 'desistiu@h.test' });
ok((await hasAccess(desistiu, course2)) === false, 'reembolso antes do cadastro cancela o acesso pendente');

// Histórico, troca de chave, remoção de vínculo
r = await call('GET', '/admin/integrations', { token: owner });
ok(r.data.events.length >= 10 && r.data.events[0].provider === 'kiwify' && r.data.events.some((e) => e.result === 'pending'), 'histórico registra os eventos, mais recente primeiro');
r = await call('POST', '/admin/integrations/hotmart/rotate-key', { token: owner });
const newHotUrl = urlOf(r.data, 'hotmart');
ok(newHotUrl !== hotUrl, 'trocar a chave gera outra URL');
r = await hook(hotUrl, hotmart('PURCHASE_APPROVED', 111, 'a@h.test'), { 'x-hotmart-hottok': 'meu-hottok-123' });
ok(r.status === 404, 'a URL antiga para de funcionar');
r = await call('DELETE', `/admin/integration-products/${kiwProductLink.id}`, { token: owner });
ok(r.status === 200 && r.data.integrations.find((i) => i.provider === 'kiwify').products.length === 0, 'vínculo removido');
r = await call('PUT', '/admin/integrations/hotmart', { token: owner, body: { secret: null } });
ok(r.status === 200 && !r.data.integrations.find((i) => i.provider === 'hotmart').hasSecret, 'segredo pode ser apagado');

// Isolamento
await call('POST', '/platform/tenants', {
  host: 'localhost',
  body: { platformName: 'Outra', slug: 'hook2', ownerName: 'Outro', email: 'o@h2.test', password: 'segredo123' },
});
const res = await fetch(API + new URL(newHotUrl).pathname.replace(/^\/api/, ''), { method: 'POST', headers: { 'x-forwarded-host': 'hook2.localhost', 'content-type': 'application/json' }, body: hotmart('PURCHASE_APPROVED', 111, 'a@h.test') });
ok(res.status === 404, 'chave de um cliente não funciona no endereço de outro');
const res2 = await fetch(API + new URL(newHotUrl).pathname.replace(/^\/api/, ''), { method: 'POST', headers: { 'x-forwarded-host': 'localhost', 'content-type': 'application/json' }, body: '{}' });
ok(res2.status === 404, 'webhook no domínio principal = 404');

console.log(failures ? `\n${failures} FALHA(S)` : '\nTODOS OS TESTES PASSARAM');
process.exit(failures ? 1 : 0);
