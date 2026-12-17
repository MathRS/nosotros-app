const test = require('node:test');
const assert = require('node:assert');
const { iniciar } = require('./ajuda');
const { criarUsuario } = require('../src/auth');

const SENHA = 'senha-longa-123';

async function cenario() {
  const t = await iniciar();
  const ana = await criarUsuario(t.db, { nome: 'Ana', email: 'ana@x.com', senha: SENHA, perfil: 'admin' });
  const beto = await criarUsuario(t.db, { nome: 'Beto', email: 'beto@x.com', senha: SENHA, perfil: 'instalador' });
  t.admin = await t.entrar('ana@x.com', SENHA);
  t.inst = await t.entrar('beto@x.com', SENHA);
  t.ids = { ana, beto };
  return t;
}

test('GET: admin vê email; instalador vê só id/nome/perfil/ativo dos ativos; nunca senha_hash', async () => {
  const t = await cenario();
  await criarUsuario(t.db, { nome: 'Caio', email: 'caio@x.com', senha: SENHA, perfil: 'instalador' });
  t.db.prepare("UPDATE usuarios SET ativo = 0 WHERE nome = 'Caio'").run();
  const a = await t.req(t.admin, 'GET', '/api/usuarios');
  assert.deepStrictEqual(a.corpo.map((u) => u.nome), ['Ana', 'Beto', 'Caio']);
  assert.strictEqual(a.corpo[0].email, 'ana@x.com');
  const i = await t.req(t.inst, 'GET', '/api/usuarios');
  assert.deepStrictEqual(i.corpo.map((u) => u.nome), ['Ana', 'Beto']);
  assert.deepStrictEqual(Object.keys(i.corpo[0]).sort(), ['ativo', 'id', 'nome', 'perfil']);
  assert.ok(!JSON.stringify([a.corpo, i.corpo]).includes('senha_hash'));
  await t.fechar();
});

test('POST: instalador 403; admin 201 sem senha; e-mail duplicado (case-insensitive) 400; inválido 400', async () => {
  const t = await cenario();
  const novo = { nome: 'Dani', email: 'dani@x.com', senha: SENHA, perfil: 'instalador' };
  assert.strictEqual((await t.req(t.inst, 'POST', '/api/usuarios', novo)).status, 403);
  const r = await t.req(t.admin, 'POST', '/api/usuarios', novo);
  assert.strictEqual(r.status, 201);
  assert.deepStrictEqual(Object.keys(r.corpo).sort(), ['ativo', 'email', 'id', 'nome', 'perfil']);
  assert.strictEqual(r.corpo.ativo, 1);
  await t.entrar('dani@x.com', SENHA);
  const d = await t.req(t.admin, 'POST', '/api/usuarios', { ...novo, email: 'DANI@x.com' });
  assert.strictEqual(d.status, 400);
  assert.ok(d.corpo.erros.email);
  const inv = await t.req(t.admin, 'POST', '/api/usuarios', { nome: 'X', email: 'x', senha: 'curta', perfil: 'root' });
  assert.strictEqual(inv.status, 400);
  assert.ok(inv.corpo.erros.senha && inv.corpo.erros.perfil && inv.corpo.erros.email);
  await t.fechar();
});

test('PATCH: desativar derruba sessão (401) e impede novo login; reativar volta', async () => {
  const t = await cenario();
  const r = await t.req(t.admin, 'PATCH', `/api/usuarios/${t.ids.beto}`, { ativo: false });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.corpo.ativo, 0);
  assert.ok(!('senha_hash' in r.corpo));
  assert.strictEqual((await t.req(t.inst, 'GET', '/api/usuarios')).status, 401);
  await assert.rejects(t.entrar('beto@x.com', SENHA));
  await t.req(t.admin, 'PATCH', `/api/usuarios/${t.ids.beto}`, { ativo: true });
  await t.entrar('beto@x.com', SENHA);
  await t.fechar();
});

test('PATCH: trocar senha apaga sessões e vale a nova; senha curta 400', async () => {
  const t = await cenario();
  assert.strictEqual((await t.req(t.admin, 'PATCH', `/api/usuarios/${t.ids.beto}`, { senha: 'curta' })).status, 400);
  assert.strictEqual((await t.req(t.admin, 'PATCH', `/api/usuarios/${t.ids.beto}`, { senha: 'outra-senha-456' })).status, 200);
  assert.strictEqual((await t.req(t.inst, 'GET', '/api/usuarios')).status, 401);
  await assert.rejects(t.entrar('beto@x.com', SENHA));
  await t.entrar('beto@x.com', 'outra-senha-456');
  await t.fechar();
});

test('PATCH: nome/email/perfil; e-mail duplicado 400; 404; instalador 403', async () => {
  const t = await cenario();
  assert.strictEqual((await t.req(t.inst, 'PATCH', `/api/usuarios/${t.ids.beto}`, { nome: 'x' })).status, 403);
  const r = await t.req(t.admin, 'PATCH', `/api/usuarios/${t.ids.beto}`, { nome: 'Beto S', email: 'b2@x.com', perfil: 'admin' });
  assert.strictEqual(r.status, 200);
  assert.deepStrictEqual([r.corpo.nome, r.corpo.email, r.corpo.perfil], ['Beto S', 'b2@x.com', 'admin']);
  const d = await t.req(t.admin, 'PATCH', `/api/usuarios/${t.ids.beto}`, { email: 'ANA@x.com' });
  assert.strictEqual(d.status, 400);
  assert.ok(d.corpo.erros.email);
  assert.strictEqual((await t.req(t.admin, 'PATCH', `/api/usuarios/${t.ids.beto}`, { email: 'b2@x.com' })).status, 200); // o próprio e-mail
  assert.strictEqual((await t.req(t.admin, 'PATCH', '/api/usuarios/999', { nome: 'x' })).status, 404);
  assert.strictEqual((await t.req(t.admin, 'PATCH', `/api/usuarios/${t.ids.beto}`, { ativo: 'sim' })).status, 400);
  await t.fechar();
});

test('PATCH: admin não desativa nem rebaixa a si; sempre sobra um admin ativo', async () => {
  const t = await cenario();
  const a = await t.req(t.admin, 'PATCH', `/api/usuarios/${t.ids.ana}`, { ativo: false });
  assert.strictEqual(a.status, 400);
  assert.ok(a.corpo.erros._);
  assert.strictEqual((await t.req(t.admin, 'PATCH', `/api/usuarios/${t.ids.ana}`, { perfil: 'instalador' })).status, 400);
  // com 2 admins, o outro pode ser rebaixado, mas o último não
  await t.req(t.admin, 'PATCH', `/api/usuarios/${t.ids.beto}`, { perfil: 'admin' });
  assert.strictEqual((await t.req(t.admin, 'PATCH', `/api/usuarios/${t.ids.beto}`, { perfil: 'instalador' })).status, 200);
  assert.strictEqual((await t.req(t.admin, 'PATCH', `/api/usuarios/${t.ids.ana}`, { nome: 'Ana B' })).status, 200);
  assert.strictEqual(t.db.prepare("SELECT COUNT(*) n FROM usuarios WHERE perfil='admin' AND ativo=1").get().n, 1);
  await t.fechar();
});

test('erro do banco depois do await vira 500, sem derrubar o processo', async () => {
  const t = await cenario();
  t.db.exec('CREATE TRIGGER falha BEFORE INSERT ON usuarios BEGIN SELECT RAISE(ABORT, \'boom\'); END');
  const orig = console.error; console.error = () => {};
  try {
    const r = await t.req(t.admin, 'POST', '/api/usuarios', { nome: 'Z', email: 'z@x.com', senha: SENHA, perfil: 'instalador' });
    assert.strictEqual(r.status, 500);
  } finally { console.error = orig; }
  t.db.exec('DROP TRIGGER falha');
  t.db.exec('CREATE TRIGGER falha2 BEFORE UPDATE ON usuarios BEGIN SELECT RAISE(ABORT, \'boom\'); END');
  console.error = () => {};
  try {
    assert.strictEqual((await t.req(t.admin, 'PATCH', `/api/usuarios/${t.ids.beto}`, { senha: 'outra-senha-456' })).status, 500);
  } finally { console.error = orig; }
  assert.strictEqual((await t.req(t.admin, 'GET', '/api/usuarios')).status, 200); // servidor segue de pé
  await t.fechar();
});
