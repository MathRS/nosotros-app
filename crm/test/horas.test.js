const test = require('node:test');
const assert = require('node:assert');
const { iniciar } = require('./ajuda');
const { criarUsuario } = require('../src/auth');

const SENHA = 'senha-longa-123';
const HOJE = '2026-06-15';

async function cenario() {
  let agora = new Date('2026-06-15T10:00:00Z');
  const t = await iniciar({ hoje: () => HOJE, agora: () => agora });
  t.avancar = (h) => { agora = new Date(agora.getTime() + h * 3600000); };
  const ana = await criarUsuario(t.db, { nome: 'Ana', email: 'ana@x.com', senha: SENHA, perfil: 'admin' });
  const beto = await criarUsuario(t.db, { nome: 'Beto', email: 'beto@x.com', senha: SENHA, perfil: 'instalador' });
  await criarUsuario(t.db, { nome: 'Caio', email: 'caio@x.com', senha: SENHA, perfil: 'instalador' });
  t.ana = ana; t.beto = beto;
  t.admin = await t.entrar('ana@x.com', SENHA);
  t.inst = await t.entrar('beto@x.com', SENHA);
  t.outro = await t.entrar('caio@x.com', SENHA);
  t.cliente = Number(t.db.prepare("INSERT INTO clientes (nome, criado_em) VALUES ('Carlos', '2026-01-01')").run().lastInsertRowid);
  t.obra = (extra = {}) => {
    const o = { titulo: 'Casa', quadro: 'obra', etapa: 'execucao', horas_estimadas: 10, prazo: null, resp: beto, arq: null, ...extra };
    return Number(t.db.prepare(
      `INSERT INTO negocios (cliente_id, titulo, quadro, etapa, etapa_desde, horas_estimadas, prazo, responsavel_id, arquivado_em, criado_em, atualizado_em)
       VALUES (?, ?, ?, ?, '2026-01-01', ?, ?, ?, ?, '2026-01-01', '2026-01-01')`,
    ).run(t.cliente, o.titulo, o.quadro, o.etapa, o.horas_estimadas, o.prazo, o.resp, o.arq).lastInsertRowid);
  };
  t.lanca = (cookie, negocio_id, data, horas) => t.req(cookie, 'POST', '/api/horas', { negocio_id, data, horas });
  return t;
}

test('iniciar fecha o ativo anterior (só um ativo)', async () => {
  const t = await cenario();
  const a = t.obra(); const b = t.obra({ titulo: 'B' });
  assert.strictEqual((await t.req(t.inst, 'POST', '/api/horas/iniciar', { negocio_id: a })).status, 201);
  t.avancar(1.5);
  assert.strictEqual((await t.req(t.inst, 'POST', '/api/horas/iniciar', { negocio_id: b })).status, 201);
  const ativo = (await t.req(t.inst, 'GET', '/api/horas/ativo')).corpo;
  assert.strictEqual(ativo.negocio_id, b);
  const antigo = t.db.prepare('SELECT * FROM apontamentos WHERE negocio_id = ?').get(a);
  assert.strictEqual(antigo.horas, 1.5);
  assert.strictEqual(antigo.data, HOJE);
  assert.strictEqual(t.db.prepare('SELECT COUNT(*) c FROM apontamentos WHERE fim IS NULL').get().c, 1);
  await t.fechar();
});

test('parar: sem ativo 400; com ativo fecha; ativo vira null', async () => {
  const t = await cenario();
  const a = t.obra();
  assert.strictEqual((await t.req(t.inst, 'POST', '/api/horas/parar')).status, 400);
  assert.strictEqual((await t.req(t.inst, 'GET', '/api/horas/ativo')).corpo, null);
  await t.req(t.inst, 'POST', '/api/horas/iniciar', { negocio_id: a });
  t.avancar(2);
  const r = await t.req(t.inst, 'POST', '/api/horas/parar');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.corpo.horas, 2);
  assert.strictEqual((await t.req(t.inst, 'GET', '/api/horas/ativo')).corpo, null);
  await t.fechar();
});

test('iniciar: negócio alheio 404, arquivado 400', async () => {
  const t = await cenario();
  const a = t.obra();
  assert.strictEqual((await t.req(t.outro, 'POST', '/api/horas/iniciar', { negocio_id: a })).status, 404);
  const arq = t.obra({ arq: '2026-06-01T00:00:00Z' });
  assert.strictEqual((await t.req(t.admin, 'POST', '/api/horas/iniciar', { negocio_id: arq })).status, 400);
  await t.fechar();
});

test('manual: validações, 404 alheio, arquivado', async () => {
  const t = await cenario();
  const a = t.obra();
  assert.strictEqual((await t.lanca(t.inst, a, HOJE, 25)).status, 400);
  assert.strictEqual((await t.lanca(t.inst, a, '2026-06-16', 1)).status, 400);
  assert.strictEqual((await t.lanca(t.outro, a, HOJE, 1)).status, 404);
  const r = await t.lanca(t.inst, a, HOJE, 2.5);
  assert.strictEqual(r.status, 201);
  assert.strictEqual(r.corpo.usuario_id, t.beto);
  await t.fechar();
});

test('PATCH/DELETE: dono ou admin; outro 403/404; ativo 400', async () => {
  const t = await cenario();
  const a = t.obra({ resp: t.beto });
  t.db.prepare('UPDATE negocios SET participante_id = (SELECT id FROM usuarios WHERE nome = ?) WHERE id = ?').run('Caio', a);
  const id = (await t.lanca(t.inst, a, HOJE, 1)).corpo.id;
  assert.strictEqual((await t.req(t.outro, 'PATCH', `/api/horas/${id}`, { horas: 2 })).status, 403);
  assert.strictEqual((await t.req(t.outro, 'DELETE', `/api/horas/${id}`)).status, 403);
  assert.strictEqual((await t.req(t.inst, 'PATCH', `/api/horas/${id}`, { horas: 30 })).status, 400);
  assert.strictEqual((await t.req(t.inst, 'PATCH', `/api/horas/${id}`, { horas: 3, observacao: 'x' })).corpo.horas, 3);
  assert.strictEqual((await t.req(t.admin, 'PATCH', `/api/horas/${id}`, { horas: 4 })).status, 200);
  const b = t.obra({ resp: t.beto, titulo: 'Q' });
  const id2 = (await t.lanca(t.inst, b, HOJE, 1)).corpo.id;
  assert.strictEqual((await t.req(t.outro, 'DELETE', `/api/horas/${id2}`)).status, 404);
  await t.req(t.inst, 'POST', '/api/horas/iniciar', { negocio_id: a });
  const ativoId = (await t.req(t.inst, 'GET', '/api/horas/ativo')).corpo.id;
  assert.strictEqual((await t.req(t.inst, 'PATCH', `/api/horas/${ativoId}`, { horas: 1 })).status, 400);
  assert.strictEqual((await t.req(t.inst, 'DELETE', `/api/horas/${id}`)).status, 204);
  await t.fechar();
});

test('resumo: avanço, projeção, série, KPIs e por_pessoa', async () => {
  const t = await cenario();
  const a = t.obra({ prazo: '2026-06-30' });
  await t.lanca(t.inst, a, '2026-06-14', 3);
  await t.lanca(t.admin, a, HOJE, 1);
  const r = (await t.req(t.admin, 'GET', '/api/horas/resumo')).corpo;
  const p = r.projetos[0];
  assert.strictEqual(p.avanco, 40);
  assert.strictEqual(p.realizado, 4);
  assert.strictEqual(p.restante, 6);
  assert.strictEqual(p.cliente_nome, 'Carlos');
  assert.strictEqual(p.ritmo, 0.29);
  assert.strictEqual(p.termino, '2026-07-06'); // ceil(6 / (4/14)) = 21 dias
  assert.strictEqual(p.status, 'em_risco');
  assert.deepStrictEqual(p.serie, [{ data: '2026-06-14', acumulado: 3 }, { data: HOJE, acumulado: 4 }]);
  assert.strictEqual(r.kpis.horas_periodo, 4);
  assert.strictEqual(r.kpis.pct_estimado_consumido, 40);
  assert.strictEqual(r.kpis.em_risco, 1);
  assert.strictEqual(r.kpis.acima_estimado, 0);
  assert.deepStrictEqual(r.por_pessoa.map((x) => [x.nome, x.horas]), [['Beto', 3], ['Ana', 1]]);
  await t.fechar();
});

test('resumo: período, filtros, concluído, sem estimativa, acima do estimado', async () => {
  const t = await cenario();
  const a = t.obra(); const c = t.obra({ titulo: 'C', etapa: 'concluido' }); const s = t.obra({ titulo: 'S', horas_estimadas: null });
  await t.lanca(t.admin, a, '2026-01-10', 12);
  await t.lanca(t.admin, a, HOJE, 1);
  await t.lanca(t.admin, c, HOJE, 5);
  await t.lanca(t.inst, s, HOJE, 2);
  let r = (await t.req(t.admin, 'GET', '/api/horas/resumo')).corpo;
  const por = Object.fromEntries(r.projetos.map((p) => [p.titulo, p]));
  assert.strictEqual(por.Casa.realizado, 13);
  assert.strictEqual(por.Casa.avanco, 99);
  assert.strictEqual(por.Casa.status, 'no_prazo');
  assert.strictEqual(por.C.status, 'concluido');
  assert.strictEqual(por.C.avanco, 100);
  assert.strictEqual(por.S.restante, null);
  assert.strictEqual(por.S.avanco, null);
  assert.strictEqual(por.S.termino, null);
  assert.strictEqual(r.kpis.acima_estimado, 1);
  assert.strictEqual(r.kpis.horas_periodo, 8); // 12h de janeiro fora dos 30 dias
  assert.strictEqual(r.kpis.pct_estimado_consumido, 130); // 13 / 10 (só ativos com estimativa)
  r = (await t.req(t.admin, 'GET', `/api/horas/resumo?negocio=${s}`)).corpo;
  assert.deepStrictEqual(r.projetos.map((p) => p.titulo), ['S']);
  assert.strictEqual(r.kpis.horas_periodo, 2);
  r = (await t.req(t.admin, 'GET', `/api/horas/resumo?usuario=${t.beto}`)).corpo;
  assert.deepStrictEqual(r.por_pessoa.map((x) => x.nome), ['Beto']);
  assert.deepStrictEqual(r.projetos.map((p) => p.titulo), ['S']);
  r = (await t.req(t.admin, 'GET', '/api/horas/resumo?de=2026-01-01&ate=2026-01-31')).corpo;
  assert.strictEqual(r.kpis.horas_periodo, 12);
  assert.strictEqual((await t.req(t.admin, 'GET', '/api/horas/resumo?de=lixo')).status, 400);
  assert.strictEqual((await t.req(t.admin, 'GET', '/api/horas/resumo?de=2026-02-01&ate=2026-01-01')).status, 400);
  await t.fechar();
});

test('resumo: sem estimativa em lugar nenhum -> pct null; arquivado e instalador', async () => {
  const t = await cenario();
  const s = t.obra({ horas_estimadas: null });
  await t.lanca(t.admin, s, HOJE, 1);
  assert.strictEqual((await t.req(t.admin, 'GET', '/api/horas/resumo')).corpo.kpis.pct_estimado_consumido, null);
  const arq = t.obra({ titulo: 'Arq', arq: '2026-06-01T00:00:00Z' });
  t.db.prepare("INSERT INTO apontamentos (negocio_id, usuario_id, data, horas) VALUES (?, ?, ?, 9)").run(arq, t.ana, HOJE);
  const alheio = t.obra({ titulo: 'Alheio', resp: t.ana });
  await t.lanca(t.admin, alheio, HOJE, 4);
  const adm = (await t.req(t.admin, 'GET', '/api/horas/resumo')).corpo;
  assert.ok(!adm.projetos.some((p) => p.titulo === 'Arq'));
  assert.strictEqual(adm.kpis.horas_periodo, 5);
  const ins = (await t.req(t.inst, 'GET', '/api/horas/resumo')).corpo;
  assert.deepStrictEqual(ins.projetos.map((p) => p.titulo), ['Casa']);
  assert.strictEqual(ins.kpis.horas_periodo, 1);
  await t.fechar();
});

test('GET /api/horas: lançamentos finalizados do período; instalador só os seus', async () => {
  const t = await cenario();
  const a = t.obra();
  await t.lanca(t.inst, a, '2026-06-10', 2);
  await t.lanca(t.admin, a, '2026-06-14', 1);
  await t.lanca(t.inst, a, '2026-05-01', 5); // fora do período padrão
  await t.req(t.inst, 'POST', '/api/horas/iniciar', { negocio_id: a }); // em andamento: fora
  const adm = (await t.req(t.admin, 'GET', '/api/horas')).corpo;
  assert.deepStrictEqual(adm.map((x) => [x.data, x.usuario_nome, x.negocio_titulo]), [['2026-06-14', 'Ana', 'Casa'], ['2026-06-10', 'Beto', 'Casa']]);
  const meu = (await t.req(t.inst, 'GET', '/api/horas?de=2026-01-01&ate=2026-06-15')).corpo;
  assert.deepStrictEqual(meu.map((x) => x.horas), [2, 5]);
  assert.strictEqual((await t.req(t.outro, 'GET', '/api/horas')).corpo.length, 0);
  assert.strictEqual((await t.req(t.admin, 'GET', '/api/horas?de=x')).status, 400);
  await t.fechar();
});
