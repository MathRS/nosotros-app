const test = require('node:test');
const assert = require('node:assert');
const { QUADROS, NOMES_ETAPA, etapaValida, aplicarMovimento } = require('../src/etapas');

const neg = (quadro, etapa, extra = {}) => ({ quadro, etapa, etapa_antes_andon: null, motivo_andon: null, ...extra });

test('etapaValida', () => {
  assert.strictEqual(etapaValida('vendas', 'setup'), false);
  assert.strictEqual(etapaValida('obra', 'setup'), true);
  assert.strictEqual(etapaValida('vendas', 'xyz'), false);
  assert.strictEqual(etapaValida('nada', 'andon'), false);
});

test('quadros e nomes', () => {
  assert.deepStrictEqual(QUADROS.vendas, ['andon', 'contato', 'visita', 'orcamento', 'fechado']);
  assert.strictEqual(QUADROS.obra.length, 8);
  assert.strictEqual(NOMES_ETAPA.visita, 'Visita técnica');
  assert.strictEqual(NOMES_ETAPA.fila_validacao, 'Fila de validação');
  for (const e of [...QUADROS.vendas, ...QUADROS.obra]) assert.ok(NOMES_ETAPA[e], e);
});

test('vendas -> fechado vai para obra/preparacao', () => {
  const r = aplicarMovimento(neg('vendas', 'orcamento'), 'fechado');
  assert.strictEqual(r.quadro, 'obra');
  assert.strictEqual(r.etapa, 'preparacao');
  assert.strictEqual(r.criarManutencao, false);
});

test('andon exige motivo e guarda etapa anterior', () => {
  assert.ok(aplicarMovimento(neg('obra', 'execucao'), 'andon').erro);
  assert.ok(aplicarMovimento(neg('obra', 'execucao'), 'andon', { motivo: '  ' }).erro);
  const r = aplicarMovimento(neg('obra', 'execucao'), 'andon', { motivo: 'falta cabo' });
  assert.strictEqual(r.etapa, 'andon');
  assert.strictEqual(r.etapa_antes_andon, 'execucao');
  assert.strictEqual(r.motivo_andon, 'falta cabo');
});

test('sair do andon limpa campos', () => {
  const r = aplicarMovimento(neg('obra', 'andon', { etapa_antes_andon: 'execucao', motivo_andon: 'x' }), 'execucao');
  assert.strictEqual(r.etapa, 'execucao');
  assert.strictEqual(r.etapa_antes_andon, null);
  assert.strictEqual(r.motivo_andon, null);
});

test('etapa de outro quadro ou inexistente dá erro', () => {
  assert.ok(aplicarMovimento(neg('vendas', 'contato'), 'setup').erro);
  assert.ok(aplicarMovimento(neg('obra', 'execucao'), 'xyz').erro);
});

test('concluido cria manutencao, outras não', () => {
  assert.strictEqual(aplicarMovimento(neg('obra', 'setup'), 'concluido').criarManutencao, true);
  assert.strictEqual(aplicarMovimento(neg('obra', 'setup'), 'execucao').criarManutencao, false);
});
