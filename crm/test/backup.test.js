const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { abrirBanco } = require('../src/banco');
const { fazerBackup } = require('../scripts/backup');

const pastaTemp = () => fs.mkdtempSync(path.join(os.tmpdir(), "crm-bkp-it's-"));

test('backup gera cópia legível com os dados, criando a pasta', () => {
  const db = abrirBanco(':memory:');
  db.prepare("INSERT INTO clientes (nome, criado_em) VALUES ('Ana', '2026-01-01T00:00:00Z')").run();
  const pasta = path.join(pastaTemp(), 'sub');
  const arquivo = fazerBackup(db, pasta);
  assert.match(path.basename(arquivo), /^crm-\d{4}-\d{2}-\d{2}-\d{6}\.db$/);
  const copia = abrirBanco(arquivo);
  assert.equal(copia.prepare('SELECT nome FROM clientes').get().nome, 'Ana');
  copia.close();
});

test('mantém só os 30 mais recentes e não toca em outros arquivos', () => {
  const db = abrirBanco(':memory:');
  const pasta = pastaTemp();
  for (let i = 1; i <= 32; i++) fs.writeFileSync(path.join(pasta, `crm-2020-01-${String(i).padStart(2, '0')}-000000.db`), 'x');
  fs.writeFileSync(path.join(pasta, 'outro.txt'), 'x');
  const novo = fazerBackup(db, pasta);
  const bds = fs.readdirSync(pasta).filter((f) => /^crm-.*\.db$/.test(f));
  assert.equal(bds.length, 30);
  assert.ok(bds.includes(path.basename(novo)));
  assert.ok(!bds.includes('crm-2020-01-01-000000.db'));
  assert.ok(fs.existsSync(path.join(pasta, 'outro.txt')));
});
