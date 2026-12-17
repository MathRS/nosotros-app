const test = require('node:test');
const assert = require('node:assert');
const { iniciar } = require('./ajuda');
const { criarUsuario } = require('../src/auth');
const { filtroNegocios, podeVerNegocio, podeVerCliente } = require('../src/permissoes');

const SENHA = 'senha-longa-123';

async function cenario() {
  const t = await iniciar();
  const ana = await criarUsuario(t.db, { nome: 'Ana', email: 'ana@x.com', senha: SENHA, perfil: 'admin' });
  const beto = await criarUsuario(t.db, { nome: 'Beto', email: 'beto@x.com', senha: SENHA, perfil: 'instalador' });
  t.admin = await t.entrar('ana@x.com', SENHA);
  t.inst = await t.entrar('beto@x.com', SENHA);
  t.ids = { ana, beto };
  t.negocio = (clienteId, extra = {}) => t.db.prepare(
    `INSERT INTO negocios (cliente_id, titulo, quadro, etapa, etapa_desde, responsavel_id, participante_id, arquivado_em, criado_em, atualizado_em)
     VALUES (?, 'N', 'obra', 'preparacao', '2026-01-01', ?, ?, ?, '2026-01-01', '2026-01-01')`,
  ).run(clienteId, extra.resp ?? null, extra.part ?? null, extra.arq ?? null).lastInsertRowid;
  return t;
}

test('admin cria, edita e busca por nome e por trecho do telefone', async () => {
  const t = await cenario();
  const c = await t.req(t.admin, 'POST', '/api/clientes', { nome: 'Carlos Silva', telefone: '(11) 98765-4321' });
  assert.strictEqual(c.status, 201);
  assert.strictEqual(c.corpo.telefone, '11987654321');
  const p = await t.req(t.admin, 'PATCH', `/api/clientes/${c.corpo.id}`, { endereco: 'Rua A' });
  assert.strictEqual(p.status, 200);
  assert.strictEqual(p.corpo.endereco, 'Rua A');
  assert.strictEqual(p.corpo.nome, 'Carlos Silva');
  assert.strictEqual((await t.req(t.admin, 'GET', '/api/clientes?busca=6543')).corpo.length, 1);
  assert.strictEqual((await t.req(t.admin, 'GET', '/api/clientes?busca=carl')).corpo.length, 1);
  assert.strictEqual((await t.req(t.admin, 'GET', '/api/clientes?busca=zzz')).corpo.length, 0);
  assert.strictEqual((await t.req(t.admin, 'GET', '/api/clientes?busca=%25')).corpo.length, 0); // % é literal
  assert.strictEqual((await t.req(t.admin, 'PATCH', '/api/clientes/999', { nome: 'x' })).status, 404);
  await t.fechar();
});

test('POST inválido -> 400 com erros.nome', async () => {
  const t = await cenario();
  const r = await t.req(t.admin, 'POST', '/api/clientes', { telefone: '123' });
  assert.strictEqual(r.status, 400);
  assert.ok(r.corpo.erros.nome);
  assert.ok(r.corpo.erros.telefone);
  await t.fechar();
});

test('instalador: lista só clientes dos seus negócios; alheio 404; escrita 403', async () => {
  const t = await cenario();
  const mk = (n) => t.db.prepare("INSERT INTO clientes (nome, criado_em) VALUES (?, '2026-01-01')").run(n).lastInsertRowid;
  const meu = mk('Meu'); const outro = mk('Outro'); const part = mk('Part');
  const n1 = t.negocio(meu, { resp: t.ids.beto });
  t.negocio(outro, { resp: t.ids.ana });
  const n3 = t.negocio(part, { part: t.ids.beto, arq: '2026-02-01' });
  const lista = (await t.req(t.inst, 'GET', '/api/clientes')).corpo.map((c) => c.nome).sort();
  assert.deepStrictEqual(lista, ['Meu', 'Part']);
  assert.strictEqual((await t.req(t.inst, 'GET', `/api/clientes/${outro}`)).status, 404);
  assert.strictEqual((await t.req(t.inst, 'GET', '/api/clientes/999')).status, 404);
  assert.strictEqual((await t.req(t.inst, 'POST', '/api/clientes', { nome: 'X' })).status, 403);
  assert.strictEqual((await t.req(t.inst, 'PATCH', `/api/clientes/${meu}`, { nome: 'X' })).status, 403);
  assert.strictEqual((await t.req(t.inst, 'DELETE', `/api/clientes/${meu}`)).status, 403);

  // ficha: negócios (incl. arquivados) e atividades do cliente + dos negócios; instalador só os dele
  const ins = t.db.prepare("INSERT INTO atividades (negocio_id, cliente_id, tipo, texto, criado_em) VALUES (?, ?, 'nota', ?, '2026-01-01')");
  ins.run(null, meu, 'do cliente'); ins.run(n1, null, 'do negocio');
  const f = (await t.req(t.inst, 'GET', `/api/clientes/${meu}`)).corpo;
  assert.strictEqual(f.nome, 'Meu');
  assert.strictEqual(f.negocios.length, 1);
  assert.strictEqual(f.atividades.length, 2);
  assert.strictEqual((await t.req(t.inst, 'GET', `/api/clientes/${part}`)).corpo.negocios.length, 1); // arquivado incluído

  // admin vê tudo; negócio de outro instalador fica fora da ficha do instalador
  const outro2 = await criarUsuario(t.db, { nome: 'Caio', email: 'caio@x.com', senha: SENHA, perfil: 'instalador' });
  const n4 = t.negocio(meu, { resp: outro2 });
  t.db.prepare("INSERT INTO atividades (negocio_id, tipo, texto, criado_em) VALUES (?, 'nota', 'alheia', '2026-01-01')").run(n4);
  assert.strictEqual((await t.req(t.inst, 'GET', `/api/clientes/${meu}`)).corpo.negocios.length, 1);
  assert.strictEqual((await t.req(t.inst, 'GET', `/api/clientes/${meu}`)).corpo.atividades.length, 2);
  const fa = (await t.req(t.admin, 'GET', `/api/clientes/${meu}`)).corpo;
  assert.strictEqual(fa.negocios.length, 2);
  assert.strictEqual(fa.atividades.length, 3);

  // helpers
  assert.strictEqual(podeVerNegocio(t.db, { id: t.ids.beto, perfil: 'instalador' }, n3).id, n3);
  assert.strictEqual(podeVerNegocio(t.db, { id: t.ids.beto, perfil: 'instalador' }, n4), null);
  assert.strictEqual(podeVerNegocio(t.db, { id: 1, perfil: 'admin' }, 9999), null);
  assert.strictEqual(podeVerCliente(t.db, { id: t.ids.beto, perfil: 'instalador' }, outro), null);
  assert.deepStrictEqual(filtroNegocios({ id: 1, perfil: 'admin' }), { sql: '1=1', params: [] });
  assert.deepStrictEqual(filtroNegocios({ id: 7, perfil: 'instalador' }).params, [7, 7]);
  await t.fechar();
});

test('DELETE: 409 com negócio, 204 sem', async () => {
  const t = await cenario();
  const a = (await t.req(t.admin, 'POST', '/api/clientes', { nome: 'A' })).corpo.id;
  const b = (await t.req(t.admin, 'POST', '/api/clientes', { nome: 'B' })).corpo.id;
  t.negocio(a);
  assert.strictEqual((await t.req(t.admin, 'DELETE', `/api/clientes/${a}`)).status, 409);
  assert.strictEqual((await t.req(t.admin, 'DELETE', `/api/clientes/${b}`)).status, 204);
  assert.strictEqual((await t.req(t.admin, 'DELETE', `/api/clientes/${b}`)).status, 404);
  await t.fechar();
});
