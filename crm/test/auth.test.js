const test = require('node:test');
const assert = require('node:assert');
const { iniciar } = require('./ajuda');
const { criarUsuario, hashSenha, verificarSenha } = require('../src/auth');

const SENHA = 'senha-longa-123';
const login = (url, email, senha, extra = {}) => fetch(url + '/api/sessao', {
  method: 'POST',
  headers: { Origin: url, 'Content-Type': 'application/json', ...extra },
  body: JSON.stringify({ email, senha }),
});

async function cenario(opcoes) {
  const t = await iniciar(opcoes);
  await criarUsuario(t.db, { nome: 'Ana', email: 'ana@x.com', senha: SENHA, perfil: 'admin' });
  await criarUsuario(t.db, { nome: 'Beto', email: 'beto@x.com', senha: SENHA, perfil: 'instalador' });
  return t;
}

test('hash scrypt: formato, verificação e hash malformado', async () => {
  const h = await hashSenha(SENHA);
  assert.match(h, /^scrypt\$[0-9a-f]{32}\$[0-9a-f]+$/);
  assert.strictEqual(await verificarSenha(SENHA, h), true);
  assert.strictEqual(await verificarSenha('outra-senha-x', h), false);
  assert.strictEqual(await verificarSenha(SENHA, 'lixo'), false);
});

test('criarUsuario valida e rejeita e-mail duplicado', async () => {
  const t = await cenario();
  await assert.rejects(criarUsuario(t.db, { nome: 'X', email: 'curta@x.com', senha: 'curta', perfil: 'admin' }));
  await assert.rejects(criarUsuario(t.db, { nome: 'Ana2', email: 'ANA@x.com', senha: SENHA, perfil: 'admin' }));
  await t.fechar();
});

test('login certo: 200 e cookie com flags; banco guarda só o hash', async () => {
  const t = await cenario();
  const r = await login(t.url, 'ana@x.com', SENHA);
  assert.strictEqual(r.status, 200);
  const c = r.headers.get('set-cookie');
  for (const f of ['crm_sessao=', 'HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) assert.ok(c.includes(f), f);
  assert.deepStrictEqual(await r.json(), { id: 1, nome: 'Ana', perfil: 'admin' });
  const token = c.split(';')[0].split('=')[1];
  const linhas = t.db.prepare('SELECT token_hash FROM sessoes').all();
  assert.strictEqual(linhas.length, 1);
  assert.notStrictEqual(linhas[0].token_hash, token);
  assert.strictEqual(linhas[0].token_hash.length, 64);
  await t.fechar();
});

test('senha errada e e-mail inexistente: 401 com a mesma mensagem', async () => {
  const t = await cenario();
  const a = await login(t.url, 'ana@x.com', 'errada-errada');
  const b = await login(t.url, 'nao@x.com', 'errada-errada');
  assert.strictEqual(a.status, 401);
  assert.strictEqual(b.status, 401);
  assert.deepStrictEqual(await a.json(), { erro: 'E-mail ou senha inválidos' });
  assert.deepStrictEqual(await b.json(), { erro: 'E-mail ou senha inválidos' });
  await t.fechar();
});

test('login com corpo inválido: 400; senha enorme: 401', async () => {
  const t = await cenario();
  const r = await fetch(t.url + '/api/sessao', { method: 'POST', headers: { Origin: t.url, 'Content-Type': 'application/json' }, body: '{"email":1}' });
  assert.strictEqual(r.status, 400);
  const r2 = await login(t.url, 'ana@x.com', 'x'.repeat(5000));
  assert.strictEqual(r2.status, 401);
  await t.fechar();
});

test('usuário inativo: 401', async () => {
  const t = await cenario();
  t.db.prepare('UPDATE usuarios SET ativo = 0 WHERE email = ?').run('beto@x.com');
  assert.strictEqual((await login(t.url, 'beto@x.com', SENHA)).status, 401);
  await t.fechar();
});

test('usuário desativado perde a sessão existente', async () => {
  const t = await cenario();
  const cookie = await t.entrar('beto@x.com', SENHA);
  t.db.prepare('UPDATE usuarios SET ativo = 0 WHERE email = ?').run('beto@x.com');
  assert.strictEqual((await t.req(cookie, 'GET', '/api/sessao')).status, 401);
  await t.fechar();
});

test('5 falhas no mesmo e-mail: 6ª tentativa (senha certa) dá 429', async () => {
  const t = await cenario();
  for (let i = 0; i < 5; i++) assert.strictEqual((await login(t.url, 'ana@x.com', 'errada-errada')).status, 401);
  const r = await login(t.url, 'ana@x.com', SENHA);
  assert.strictEqual(r.status, 429);
  const c = await r.json();
  assert.ok(c.erro && c.tentarEmSegundos > 0 && c.tentarEmSegundos <= 900);
  await t.fechar();
});

test('rajada paralela não fura o bloqueio', async () => {
  const t = await cenario();
  const rs = await Promise.all(Array.from({ length: 10 }, () => login(t.url, 'ana@x.com', 'errada-errada')));
  const st = rs.map((r) => r.status);
  assert.strictEqual(st.filter((s) => s === 401).length, 5);
  assert.strictEqual(st.filter((s) => s === 429).length, 5);
  assert.strictEqual((await login(t.url, 'ana@x.com', SENHA)).status, 429);
  await t.fechar();
});

test('login certo não acumula falhas no IP', async () => {
  const t = await cenario();
  for (let i = 0; i < 8; i++) assert.strictEqual((await login(t.url, 'ana@x.com', SENHA)).status, 200);
  await t.fechar();
});

test('bloqueio expira após 15 minutos', async () => {
  let agora = new Date('2026-01-01T12:00:00Z');
  const t = await cenario({ agora: () => agora });
  for (let i = 0; i < 5; i++) await login(t.url, 'ana@x.com', 'errada-errada');
  assert.strictEqual((await login(t.url, 'ana@x.com', SENHA)).status, 429);
  agora = new Date(agora.getTime() + 15 * 60 * 1000 + 1000);
  assert.strictEqual((await login(t.url, 'ana@x.com', SENHA)).status, 200);
  await t.fechar();
});

test('e-mail bloqueado não diferencia maiúsculas', async () => {
  const t = await cenario();
  for (let i = 0; i < 5; i++) await login(t.url, 'ANA@x.com', 'errada-errada');
  assert.strictEqual((await login(t.url, 'ana@x.com', SENHA)).status, 429);
  await t.fechar();
});

test('Review Focus 1: bloqueio por IP usa X-Forwarded-For, não trava os outros', async () => {
  const t = await cenario();
  const ip1 = { 'X-Forwarded-For': '100.64.0.1' };
  const ip2 = { 'X-Forwarded-For': '100.64.0.2' };
  for (let i = 0; i < 5; i++) await login(t.url, 'ana@x.com', 'errada-errada', ip1);
  assert.strictEqual((await login(t.url, 'beto@x.com', SENHA, ip2)).status, 200);
  // o próprio IP 1 fica bloqueado mesmo para outro e-mail
  assert.strictEqual((await login(t.url, 'beto@x.com', SENHA, ip1)).status, 429);
  await t.fechar();
});

test('sem cookie: 401 em /api; com Origin errado: 403', async () => {
  const t = await cenario();
  assert.strictEqual((await t.req(null, 'GET', '/api/clientes')).status, 401);
  const r = await fetch(t.url + '/api/sessao', { method: 'POST', headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'ana@x.com', senha: SENHA }) });
  assert.strictEqual(r.status, 403);
  const semOrigin = await fetch(t.url + '/api/sessao', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.strictEqual(semOrigin.status, 403);
  const cookie = await t.entrar('ana@x.com', SENHA);
  const del = await fetch(t.url + '/api/sessao', { method: 'DELETE', headers: { Origin: 'https://evil.example', Cookie: cookie } });
  assert.strictEqual(del.status, 403);
  await t.fechar();
});

test('cabeçalhos de segurança em todas as respostas', async () => {
  const t = await cenario();
  for (const caminho of ['/api/clientes', '/login.html', '/inexistente']) {
    const r = await fetch(t.url + caminho);
    assert.strictEqual(r.headers.get('content-security-policy'), "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; frame-ancestors 'none'", caminho);
    assert.strictEqual(r.headers.get('x-frame-options'), 'DENY');
    assert.strictEqual(r.headers.get('referrer-policy'), 'same-origin');
    assert.strictEqual(r.headers.get('strict-transport-security'), 'max-age=31536000');
    assert.strictEqual(r.headers.get('x-content-type-options'), 'nosniff');
  }
  await t.fechar();
});

test('GET /api/sessao devolve o usuário; logout invalida o cookie', async () => {
  const t = await cenario();
  const cookie = await t.entrar('ana@x.com', SENHA);
  const g = await t.req(cookie, 'GET', '/api/sessao');
  assert.deepStrictEqual(g.corpo, { id: 1, nome: 'Ana', perfil: 'admin' });
  assert.strictEqual((await t.req(cookie, 'DELETE', '/api/sessao')).status, 200);
  assert.strictEqual((await t.req(cookie, 'GET', '/api/sessao')).status, 401);
  assert.strictEqual(t.db.prepare('SELECT COUNT(*) n FROM sessoes').get().n, 0);
  await t.fechar();
});

test('sessão expirada: 401 e linha apagada', async () => {
  const t = await cenario();
  const cookie = await t.entrar('ana@x.com', SENHA);
  t.db.prepare("UPDATE sessoes SET expira_em = '2000-01-01T00:00:00.000Z'").run();
  assert.strictEqual((await t.req(cookie, 'GET', '/api/sessao')).status, 401);
  assert.strictEqual(t.db.prepare('SELECT COUNT(*) n FROM sessoes').get().n, 0);
  await t.fechar();
});

test('sessão renova para 7 dias a partir de agora quando resta menos de 6', async () => {
  const agora = new Date('2026-03-01T12:00:00Z');
  const t = await cenario({ agora: () => agora });
  const cookie = await t.entrar('ana@x.com', SENHA);
  const sete = new Date(agora.getTime() + 7 * 864e5).toISOString();
  assert.strictEqual(t.db.prepare('SELECT expira_em e FROM sessoes').get().e, sete);
  const dois = new Date(agora.getTime() + 2 * 864e5).toISOString();
  t.db.prepare('UPDATE sessoes SET expira_em = ?').run(dois);
  const r = await fetch(t.url + '/api/sessao', { headers: { Cookie: cookie } });
  assert.strictEqual(t.db.prepare('SELECT expira_em e FROM sessoes').get().e, sete);
  assert.match(r.headers.get('set-cookie'), /^crm_sessao=[^;]+;.*Max-Age=604800/);
  const r2 = await fetch(t.url + '/api/sessao', { headers: { Cookie: cookie } });
  assert.strictEqual(r2.headers.get('set-cookie'), null);
  await t.fechar();
});

test('exigirAdmin: 403 para instalador', async () => {
  const { exigirAdmin } = require('../src/auth');
  let status;
  const res = { status(s) { status = s; return this; }, json() {} };
  exigirAdmin({ usuario: { perfil: 'instalador' } }, res, () => { status = 'next'; });
  assert.strictEqual(status, 403);
  exigirAdmin({ usuario: { perfil: 'admin' } }, res, () => { status = 'next'; });
  assert.strictEqual(status, 'next');
});

test('JSON inválido: 400; estático: / redireciona sem sessão e serve com sessão', async () => {
  const t = await cenario();
  const r = await fetch(t.url + '/api/sessao', { method: 'POST', headers: { Origin: t.url, 'Content-Type': 'application/json' }, body: '{x' });
  assert.strictEqual(r.status, 400);
  const raiz = await fetch(t.url + '/', { redirect: 'manual' });
  assert.strictEqual(raiz.status, 302);
  assert.strictEqual(raiz.headers.get('location'), '/login.html');
  assert.strictEqual((await fetch(t.url + '/index.html', { redirect: 'manual' })).status, 302);
  assert.strictEqual((await fetch(t.url + '/login.html')).status, 200);
  const cookie = await t.entrar('ana@x.com', SENHA);
  assert.strictEqual((await fetch(t.url + '/', { headers: { Cookie: cookie }, redirect: 'manual' })).status, 200);
  await t.fechar();
});
