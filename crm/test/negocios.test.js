const test = require('node:test');
const assert = require('node:assert');
const { iniciar } = require('./ajuda');
const { criarUsuario } = require('../src/auth');

const SENHA = 'senha-longa-123';

async function cenario(opcoes) {
  const t = await iniciar(opcoes);
  const ana = await criarUsuario(t.db, { nome: 'Ana', email: 'ana@x.com', senha: SENHA, perfil: 'admin' });
  const beto = await criarUsuario(t.db, { nome: 'Beto', email: 'beto@x.com', senha: SENHA, perfil: 'instalador' });
  t.admin = await t.entrar('ana@x.com', SENHA);
  t.inst = await t.entrar('beto@x.com', SENHA);
  t.ids = { ana, beto };
  t.cliente = Number(t.db.prepare("INSERT INTO clientes (nome, criado_em) VALUES ('Carlos', '2026-01-01')").run().lastInsertRowid);
  t.criar = async (extra = {}) => (await t.req(t.admin, 'POST', '/api/negocios', { cliente_id: t.cliente, titulo: 'Casa', ...extra })).corpo;
  t.obra = async (etapa, extra = {}) => t.criar({ quadro: 'obra', etapa, ...extra });
  return t;
}
const lista = async (t, q) => (await t.req(t.admin, 'GET', `/api/negocios?${q}`)).corpo;
const notas = (t, id) => t.db.prepare("SELECT * FROM atividades WHERE negocio_id = ? AND tipo = 'nota' AND automatica = 1").all(id);

test('criar começa em vendas/contato; validações de cliente e usuários', async () => {
  const t = await cenario();
  const n = await t.criar();
  assert.deepStrictEqual([n.quadro, n.etapa], ['vendas', 'contato']);
  const l = await lista(t, 'quadro=vendas');
  assert.strictEqual(l.length, 1);
  assert.strictEqual(l[0].cliente_nome, 'Carlos');
  assert.strictEqual(l[0].dias_parado, 0);
  assert.strictEqual(l[0].comentarios, 0);
  assert.ok((await t.req(t.admin, 'POST', '/api/negocios', { cliente_id: 999, titulo: 'x' })).corpo.erros.cliente_id);
  assert.ok((await t.req(t.admin, 'POST', '/api/negocios', { cliente_id: t.cliente, titulo: 'x', responsavel_id: 999 })).corpo.erros.responsavel_id);
  assert.strictEqual((await t.req(t.admin, 'POST', '/api/negocios', { cliente_id: t.cliente, titulo: 'x', etapa: 'setup' })).status, 400);
  assert.strictEqual((await t.req(t.inst, 'POST', '/api/negocios', { cliente_id: t.cliente, titulo: 'x' })).status, 403);
  await t.fechar();
});

test('fechar leva a obra/preparacao com nota automática; etapa inválida -> 400', async () => {
  const t = await cenario();
  const n = await t.criar();
  assert.strictEqual((await t.req(t.admin, 'POST', `/api/negocios/${n.id}/mover`, { etapa: 'setup' })).status, 400);
  assert.strictEqual((await t.req(t.admin, 'POST', `/api/negocios/${n.id}/mover`, { etapa: 'xyz' })).status, 400);
  const r = await t.req(t.admin, 'POST', `/api/negocios/${n.id}/mover`, { etapa: 'fechado' });
  assert.deepStrictEqual([r.corpo.quadro, r.corpo.etapa], ['obra', 'preparacao']);
  assert.strictEqual((await lista(t, 'quadro=vendas')).length, 0);
  assert.strictEqual((await lista(t, 'quadro=obra')).length, 1);
  const ns = notas(t, n.id);
  assert.strictEqual(ns.length, 1);
  assert.strictEqual(ns[0].texto, 'Movido de Contato para Preparação por Ana');
  assert.strictEqual(ns[0].autor_id, t.ids.ana);
  await t.fechar();
});

test('mover para a mesma etapa é no-op', async () => {
  const t = await cenario();
  const n = await t.obra('execucao');
  const r = await t.req(t.admin, 'POST', `/api/negocios/${n.id}/mover`, { etapa: 'execucao' });
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.corpo.etapa_desde, n.etapa_desde);
  assert.strictEqual(notas(t, n.id).length, 0);
  await t.fechar();
});

test('Andon exige motivo; resolver volta à etapa anterior; dias_parado', async () => {
  const t = await cenario({ hoje: () => '2026-03-10', agora: () => new Date('2026-03-05T12:00:00Z') });
  const n = await t.obra('execucao');
  assert.strictEqual((await t.req(t.admin, 'POST', `/api/negocios/${n.id}/mover`, { etapa: 'andon' })).status, 400);
  assert.strictEqual((await t.req(t.admin, 'POST', `/api/negocios/${n.id}/resolver-andon`)).status, 400);
  const a = await t.req(t.admin, 'POST', `/api/negocios/${n.id}/mover`, { etapa: 'andon', motivo: 'Falta cabo' });
  assert.strictEqual(a.corpo.etapa, 'andon');
  assert.strictEqual(a.corpo.etapa_antes_andon, 'execucao');
  assert.strictEqual(notas(t, n.id)[0].texto, 'Movido de Execução para Andon por Ana — Motivo: Falta cabo');
  const dup = await t.req(t.admin, 'POST', `/api/negocios/${n.id}/mover`, { etapa: 'andon', motivo: 'outro' });
  assert.strictEqual(dup.status, 200);
  assert.strictEqual(dup.corpo.etapa_desde, a.corpo.etapa_desde);
  assert.strictEqual(dup.corpo.motivo_andon, 'Falta cabo');
  assert.strictEqual(notas(t, n.id).length, 1);
  assert.strictEqual((await lista(t, 'quadro=obra'))[0].dias_parado, 5);
  const r = await t.req(t.admin, 'POST', `/api/negocios/${n.id}/resolver-andon`);
  assert.strictEqual(r.corpo.etapa, 'execucao');
  assert.strictEqual(r.corpo.motivo_andon, null);
  assert.ok(notas(t, n.id).some((x) => x.texto === 'Movido de Andon para Execução por Ana'));
  await t.fechar();
});

test('concluido cria manutenção em hoje + 6 meses (fim do mês)', async () => {
  const t = await cenario({ hoje: () => '2026-08-31' });
  const n = await t.obra('setup');
  await t.req(t.admin, 'POST', `/api/negocios/${n.id}/mover`, { etapa: 'concluido' });
  const m = t.db.prepare("SELECT * FROM atividades WHERE negocio_id = ? AND tipo = 'manutencao'").get(n.id);
  assert.strictEqual(m.vencimento, '2027-02-28');
  assert.strictEqual(m.texto, 'Manutenção preventiva — Casa');
  assert.strictEqual(m.cliente_id, t.cliente);
  assert.strictEqual(m.automatica, 1);
  await t.fechar();
});

test('arquivar: motivo, permissões, listagem, desarquivar, não move arquivado', async () => {
  const t = await cenario();
  const n = await t.obra('execucao', { responsavel_id: t.ids.beto });
  const outro = await t.obra('execucao', { participante_id: t.ids.beto });
  assert.strictEqual((await t.req(t.admin, 'POST', `/api/negocios/${n.id}/arquivar`, {})).status, 400);
  assert.strictEqual((await t.req(t.inst, 'POST', `/api/negocios/${outro.id}/arquivar`, { motivo: 'x' })).status, 403);
  const x = await t.req(t.inst, 'POST', `/api/negocios/${n.id}/arquivar`, { motivo: 'Cancelado' });
  assert.strictEqual(x.status, 200);
  assert.strictEqual(x.corpo.motivo_arquivo, 'Cancelado');
  assert.ok(x.corpo.arquivado_em);
  assert.strictEqual((await lista(t, 'quadro=obra')).length, 1);
  assert.strictEqual((await lista(t, 'quadro=obra&arquivados=1')).length, 2);
  const cli = await t.req(t.admin, 'GET', `/api/clientes/${t.cliente}`);
  assert.strictEqual(cli.corpo.negocios.length, 2);
  assert.strictEqual((await t.req(t.admin, 'POST', `/api/negocios/${n.id}/mover`, { etapa: 'setup' })).status, 400);
  const d = await t.req(t.admin, 'POST', `/api/negocios/${n.id}/desarquivar`);
  assert.strictEqual(d.corpo.arquivado_em, null);
  assert.strictEqual(d.corpo.motivo_arquivo, null);
  assert.strictEqual((await lista(t, 'quadro=obra')).length, 2);
  await t.fechar();
});

test('instalador: negócio alheio -> 404; campos restritos ignorados', async () => {
  const t = await cenario();
  const alheio = await t.criar({ responsavel_id: t.ids.ana });
  const meu = await t.criar({ responsavel_id: t.ids.beto, valor_centavos: 5000 });
  for (const [m, c, corpo] of [['GET', '', undefined], ['PATCH', '', { titulo: 'y' }], ['POST', '/mover', { etapa: 'visita' }],
    ['POST', '/resolver-andon', {}], ['POST', '/arquivar', { motivo: 'x' }], ['POST', '/desarquivar', {}]]) {
    assert.strictEqual((await t.req(t.inst, m, `/api/negocios/${alheio.id}${c}`, corpo)).status, 404, `${m} ${c}`);
  }
  assert.strictEqual((await t.req(t.inst, 'DELETE', `/api/negocios/${meu.id}`)).status, 403);
  assert.strictEqual((await t.req(t.inst, 'GET', '/api/negocios')).corpo.length, 1);
  const p = await t.req(t.inst, 'PATCH', `/api/negocios/${meu.id}`, { titulo: 'Novo', valor_centavos: 1, responsavel_id: t.ids.ana, participante_id: t.ids.ana });
  assert.strictEqual(p.status, 200);
  const outroCli = Number(t.db.prepare("INSERT INTO clientes (nome, criado_em) VALUES ('Outro', '2026-01-01')").run().lastInsertRowid);
  const pc = await t.req(t.inst, 'PATCH', `/api/negocios/${meu.id}`, { cliente_id: outroCli });
  assert.strictEqual(pc.status, 200);
  assert.strictEqual(pc.corpo.cliente_id, t.cliente);
  assert.strictEqual((await t.req(t.inst, 'GET', `/api/clientes/${outroCli}`)).status, 404);
  assert.deepStrictEqual([p.corpo.titulo, p.corpo.valor_centavos, p.corpo.responsavel_id, p.corpo.participante_id], ['Novo', 5000, t.ids.beto, null]);
  const g = await t.req(t.inst, 'GET', `/api/negocios/${meu.id}`);
  assert.strictEqual(g.corpo.horas_realizadas, 0);
  assert.ok(Array.isArray(g.corpo.atividades));
  await t.fechar();
});

test('admin PATCH e DELETE; busca com curinga literal', async () => {
  const t = await cenario();
  const n = await t.criar();
  const p = await t.req(t.admin, 'PATCH', `/api/negocios/${n.id}`, { valor_centavos: 9900, cliente_id: 999 });
  assert.ok(p.corpo.erros.cliente_id);
  assert.strictEqual((await t.req(t.admin, 'PATCH', `/api/negocios/${n.id}`, { valor_centavos: 9900 })).corpo.valor_centavos, 9900);
  assert.strictEqual((await lista(t, 'busca=carl')).length, 1);
  assert.strictEqual((await lista(t, 'busca=%25')).length, 0);
  assert.strictEqual((await t.req(t.admin, 'DELETE', `/api/negocios/${n.id}`)).status, 204);
  assert.strictEqual((await t.req(t.admin, 'GET', `/api/negocios/${n.id}`)).status, 404);
  await t.fechar();
});

test('reconcluir não duplica manutenção automática aberta', async () => {
  const t = await cenario({ hoje: () => '2026-08-31' });
  const n = await t.obra('setup');
  const mover = (etapa) => t.req(t.admin, 'POST', `/api/negocios/${n.id}/mover`, { etapa });
  await mover('concluido');
  await mover('execucao');
  await mover('concluido');
  const q = () => t.db.prepare("SELECT COUNT(*) c FROM atividades WHERE negocio_id = ? AND tipo = 'manutencao'").get(n.id).c;
  assert.strictEqual(q(), 1);
  t.db.prepare("UPDATE atividades SET concluida = 1 WHERE negocio_id = ? AND tipo = 'manutencao'").run(n.id);
  await mover('execucao');
  await mover('concluido');
  assert.strictEqual(q(), 2);
  await t.fechar();
});
