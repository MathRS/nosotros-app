const test = require('node:test');
const assert = require('node:assert');
const { avanco, ritmo, terminoProjetado, status } = require('../src/kpi-horas');

const H = '2026-12-17';

test('avanco', () => {
  assert.strictEqual(avanco(5, 10, false), 50);
  assert.strictEqual(avanco(12, 10, false), 99);
  assert.strictEqual(avanco(3, 10, true), 100);
  assert.strictEqual(avanco(3, 0, false), null);
  assert.strictEqual(avanco(3, null, false), null);
});

test('ritmo: últimos 14 dias (hoje-14, hoje]', () => {
  const ap = [{ data: '2026-12-17', horas: 7 }, { data: '2026-12-04', horas: 7 }, { data: '2026-12-03', horas: 50 }];
  assert.strictEqual(ritmo(ap, H), 1); // 12-03 é hoje-14: fora
});

test('terminoProjetado', () => {
  assert.strictEqual(terminoProjetado(6, 10, 2, H), '2026-12-19');
  assert.strictEqual(terminoProjetado(6, 10, 0, H), null);
  assert.strictEqual(terminoProjetado(10, 10, 0, H), H);
  assert.strictEqual(terminoProjetado(12, 10, 2, H), H);
  assert.strictEqual(terminoProjetado(6, null, 2, H), null);
  assert.strictEqual(terminoProjetado(0, 10, 3, '2026-12-30'), '2027-01-03'); // vira o ano, ceil(10/3)=4
});

test('status', () => {
  assert.strictEqual(status({ concluido: true, prazo: '2020-01-01', termino: null, hoje: H }), 'concluido');
  assert.strictEqual(status({ concluido: false, prazo: '2026-12-16', termino: null, hoje: H }), 'atrasado');
  assert.strictEqual(status({ concluido: false, prazo: '2026-12-20', termino: '2026-12-21', hoje: H }), 'em_risco');
  assert.strictEqual(status({ concluido: false, prazo: '2026-12-20', termino: '2026-12-20', hoje: H }), 'no_prazo');
  assert.strictEqual(status({ concluido: false, prazo: null, termino: '2026-12-20', hoje: H }), 'no_prazo');
});
