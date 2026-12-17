const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizarOrigem } = require('../src/servidor');

test('normalizarOrigem tira barra final e caminho; rejeita lixo', () => {
  assert.equal(normalizarOrigem('https://a.b.ts.net/'), 'https://a.b.ts.net');
  assert.equal(normalizarOrigem('https://a.b.ts.net/x?y'), 'https://a.b.ts.net');
  assert.equal(normalizarOrigem('servidor'), null);
  assert.equal(normalizarOrigem(''), null);
});
