const test = require('node:test');
const assert = require('node:assert');
const { abrirBanco } = require('../src/banco');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('cria as 6 tabelas e liga foreign_keys', () => {
  const db = abrirBanco(':memory:');
  const t = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name);
  for (const n of ['usuarios', 'sessoes', 'clientes', 'negocios', 'atividades', 'apontamentos']) assert.ok(t.includes(n), n);
  assert.strictEqual(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
});

test('schema idempotente e cria pasta', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-'));
  const arq = path.join(dir, 'sub', 'crm.db');
  abrirBanco(arq).close();
  assert.doesNotThrow(() => abrirBanco(arq).close());
});
