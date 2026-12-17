const test = require('node:test');
const assert = require('node:assert');
const { iniciar } = require('./ajuda');
const { criarUsuario } = require('../src/auth');

const SENHA = 'senha-longa-123';
const HOJE = '2026-06-15';

async function cenario() {
  const t = await iniciar({ hoje: () => HOJE });
  const ana = await criarUsuario(t.db, { nome: 'Ana', email: 'ana@x.com', senha: SENHA, perfil: 'admin' });
  const beto = await criarUsuario(t.db, { nome: 'Beto', email: 'beto@x.com', senha: SENHA, perfil: 'instalador' });
  await criarUsuario(t.db, { nome: 'Caio', email: 'caio@x.com', senha: SENHA, perfil: 'instalador' });
  t.admin = await t.entrar('ana@x.com', SENHA);
  t.inst = await t.entrar('beto@x.com', SENHA);
  t.outro = await t.entrar('caio@x.com', SENHA);
  t.cliente = Number(t.db.prepare("INSERT INTO clientes (nome, telefone, criado_em) VALUES ('Carlos', '1199', '2026-01-01')").run().lastInsertRowid);
  t.cliente2 = Number(t.db.prepare("INSERT INTO clientes (nome, criado_em) VALUES ('Dora', '2026-01-01')").run().lastInsertRowid);
  t.neg = async (extra = {}) => (await t.req(t.admin, 'POST', '/api/negocios', { cliente_id: t.cliente, titulo: 'Casa', responsavel_id: beto, ...extra })).corpo;
  t.ativ = async (cookie, corpo) => t.req(cookie, 'POST', '/api/atividades', corpo);
  return t;
}
const hoje = async (t, cookie) => (await t.req(cookie, 'GET', '/api/hoje')).corpo;

test('Hoje: ontem em atrasadas, hoje em hoje, amanhã em nenhum; ordem e campos', async () => {
  const t = await cenario();
  const n = await t.neg();
  await t.ativ(t.admin, { negocio_id: n.id, tipo: 'followup', texto: 'amanhã', vencimento: '2026-06-16' });
  await t.ativ(t.admin, { negocio_id: n.id, tipo: 'followup', texto: 'hoje', vencimento: HOJE });
  await t.ativ(t.admin, { negocio_id: n.id, tipo: 'manutencao', texto: 'ontem', vencimento: '2026-06-14' });
  await t.ativ(t.admin, { negocio_id: n.id, tipo: 'nota', texto: 'nota' });
  const h = await hoje(t, t.admin);
  assert.deepStrictEqual(h.atrasadas.map((a) => a.texto), ['ontem']);
  assert.deepStrictEqual(h.hoje.map((a) => a.texto), ['hoje']);
  assert.deepStrictEqual(Object.keys(h.hoje[0]).sort(),
    ['cliente_id', 'cliente_nome', 'cliente_telefone', 'id', 'negocio_id', 'negocio_titulo', 'texto', 'tipo', 'vencimento'].sort());
  assert.strictEqual(h.hoje[0].cliente_nome, 'Carlos');
  assert.strictEqual(h.hoje[0].cliente_telefone, '1199');
  assert.strictEqual(h.hoje[0].negocio_titulo, 'Casa');
  await t.fechar();
});

test('concluir remove do Hoje; instalador conclui atividade criada pelo admin; não edita texto', async () => {
  const t = await cenario();
  const n = await t.neg();
  const a = (await t.ativ(t.admin, { negocio_id: n.id, tipo: 'followup', texto: 'x', vencimento: HOJE })).corpo;
  assert.strictEqual((await t.req(t.inst, 'PATCH', `/api/atividades/${a.id}`, { texto: 'y' })).status, 403);
  assert.strictEqual((await t.req(t.outro, 'PATCH', `/api/atividades/${a.id}`, { concluida: true })).status, 404);
  assert.strictEqual((await t.req(t.inst, 'PATCH', `/api/atividades/${a.id}`, { concluida: true })).status, 200);
  assert.strictEqual((await hoje(t, t.admin)).hoje.length, 0);
  await t.fechar();
});

test('negócio arquivado fora do Hoje; instalador só vê os seus; cliente-level', async () => {
  const t = await cenario();
  const n = await t.neg();
  const alheio = await t.neg({ cliente_id: t.cliente2, responsavel_id: null });
  await t.ativ(t.admin, { negocio_id: n.id, tipo: 'followup', texto: 'meu', vencimento: HOJE });
  await t.ativ(t.admin, { negocio_id: alheio.id, tipo: 'followup', texto: 'alheio', vencimento: HOJE });
  await t.ativ(t.admin, { cliente_id: t.cliente, tipo: 'followup', texto: 'cli-meu', vencimento: HOJE });
  await t.ativ(t.admin, { cliente_id: t.cliente2, tipo: 'followup', texto: 'cli-alheio', vencimento: HOJE });
  assert.deepStrictEqual((await hoje(t, t.inst)).hoje.map((a) => a.texto), ['meu', 'cli-meu']);
  assert.strictEqual((await hoje(t, t.admin)).hoje.length, 4);
  await t.req(t.admin, 'POST', `/api/negocios/${n.id}/arquivar`, { motivo: 'x' });
  assert.deepStrictEqual((await hoje(t, t.admin)).hoje.map((a) => a.texto), ['alheio', 'cli-meu', 'cli-alheio']);
  assert.deepStrictEqual((await hoje(t, t.inst)).hoje.map((a) => a.texto), ['cli-meu']);
  await t.fechar();
});

test('criação: validação, permissões e cliente_id derivado do negócio', async () => {
  const t = await cenario();
  const n = await t.neg();
  const alheio = await t.neg({ cliente_id: t.cliente2, responsavel_id: null });
  assert.strictEqual((await t.ativ(t.admin, { negocio_id: n.id, tipo: 'nota', texto: 'ok' })).status, 201);
  assert.ok((await t.ativ(t.admin, { negocio_id: n.id, tipo: 'followup', texto: 'x' })).corpo.erros.vencimento);
  assert.strictEqual((await t.ativ(t.admin, { tipo: 'nota', texto: 'x' })).status, 400);
  assert.strictEqual((await t.ativ(t.inst, { negocio_id: alheio.id, tipo: 'nota', texto: 'x' })).status, 404);
  assert.strictEqual((await t.ativ(t.inst, { cliente_id: t.cliente2, tipo: 'nota', texto: 'x' })).status, 404);
  assert.strictEqual((await t.ativ(t.inst, { cliente_id: t.cliente, tipo: 'nota', texto: 'x' })).status, 201);
  const r = (await t.ativ(t.inst, { negocio_id: n.id, cliente_id: t.cliente2, tipo: 'nota', texto: 'x' })).corpo;
  assert.strictEqual(r.cliente_id, t.cliente);
  assert.strictEqual(r.autor_id, t.db.prepare("SELECT id FROM usuarios WHERE email = 'beto@x.com'").get().id);
  await t.fechar();
});

test('PATCH: follow-up não pode ficar sem vencimento; nota pode', async () => {
  const t = await cenario();
  const n = await t.neg();
  const f = (await t.ativ(t.admin, { negocio_id: n.id, tipo: 'followup', texto: 'x', vencimento: HOJE })).corpo;
  const m = (await t.ativ(t.admin, { negocio_id: n.id, tipo: 'manutencao', texto: 'x', vencimento: HOJE })).corpo;
  const nota = (await t.ativ(t.admin, { negocio_id: n.id, tipo: 'nota', texto: 'x', vencimento: HOJE })).corpo;
  for (const a of [f, m]) {
    for (const v of [null, '']) {
      const r = await t.req(t.admin, 'PATCH', `/api/atividades/${a.id}`, { vencimento: v });
      assert.strictEqual(r.status, 400);
      assert.ok(r.corpo.erros.vencimento);
    }
  }
  assert.strictEqual((await t.req(t.admin, 'PATCH', `/api/atividades/${f.id}`, { vencimento: '2026-07-01' })).corpo.vencimento, '2026-07-01');
  assert.strictEqual((await t.req(t.admin, 'PATCH', `/api/atividades/${nota.id}`, { vencimento: null })).status, 200);
  await t.fechar();
});

test('DELETE: autor ou admin; automática -> 403 até para admin; alheio -> 404', async () => {
  const t = await cenario();
  const n = await t.neg();
  const a = (await t.ativ(t.admin, { negocio_id: n.id, tipo: 'nota', texto: 'x' })).corpo;
  const b = (await t.ativ(t.inst, { negocio_id: n.id, tipo: 'nota', texto: 'y' })).corpo;
  assert.strictEqual((await t.req(t.inst, 'DELETE', `/api/atividades/${a.id}`)).status, 403);
  assert.strictEqual((await t.req(t.outro, 'DELETE', `/api/atividades/${b.id}`)).status, 404);
  assert.strictEqual((await t.req(t.inst, 'DELETE', `/api/atividades/${b.id}`)).status, 204);
  assert.strictEqual((await t.req(t.admin, 'DELETE', `/api/atividades/${a.id}`)).status, 204);
  await t.req(t.admin, 'POST', `/api/negocios/${n.id}/mover`, { etapa: 'fechado' });
  const auto = t.db.prepare('SELECT id FROM atividades WHERE automatica = 1').get();
  assert.strictEqual((await t.req(t.admin, 'DELETE', `/api/atividades/${auto.id}`)).status, 403);
  assert.strictEqual((await t.req(t.admin, 'DELETE', '/api/atividades/9999')).status, 404);
  await t.fechar();
});

test('manutenção de projeto concluído e arquivado continua aparecendo em Hoje', async () => {
  let h = HOJE;
  const t = await iniciar({ hoje: () => h });
  await criarUsuario(t.db, { nome: 'Ana', email: 'ana@x.com', senha: SENHA, perfil: 'admin' });
  const admin = await t.entrar('ana@x.com', SENHA);
  const cli = Number(t.db.prepare("INSERT INTO clientes (nome, criado_em) VALUES ('Carlos', '2026-01-01')").run().lastInsertRowid);
  const n = (await t.req(admin, 'POST', '/api/negocios', { cliente_id: cli, titulo: 'Casa', quadro: 'obra', etapa: 'setup' })).corpo;
  await t.req(admin, 'POST', `/api/negocios/${n.id}/mover`, { etapa: 'concluido' });
  await t.req(admin, 'POST', `/api/negocios/${n.id}/arquivar`, { motivo: 'entregue' });
  h = '2027-01-01'; // ~200 dias depois
  const r = (await t.req(admin, 'GET', '/api/hoje')).corpo;
  assert.deepStrictEqual(r.atrasadas.map((a) => a.tipo), ['manutencao']);
  await t.fechar();
});
