const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');

const p2 = (n) => String(n).padStart(2, '0');

// Cópia consistente (VACUUM INTO) com o servidor rodando; mantém só os `manter` mais recentes.
function fazerBackup(db, pasta, manter = 30) {
  fs.mkdirSync(pasta, { recursive: true });
  const d = new Date(); // hora local
  const nome = `crm-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.db`;
  const arquivo = path.join(pasta, nome);
  db.prepare('VACUUM INTO ?').run(arquivo);
  // O nome tem data ordenável, então ordem alfabética = ordem cronológica.
  const antigos = fs.readdirSync(pasta).filter((f) => /^crm-.*\.db$/.test(f)).sort().slice(0, -manter);
  for (const f of antigos) fs.unlinkSync(path.join(pasta, f));
  return arquivo;
}

module.exports = { fazerBackup };

if (require.main === module) {
  const { abrirBanco } = require('../src/banco');
  const { values } = parseArgs({ options: { pasta: { type: 'string' } } });
  if (!values.pasta) {
    console.error('Uso: npm run backup -- --pasta /caminho/da/pasta');
    process.exit(1);
  }
  const db = abrirBanco(process.env.CRM_BANCO || path.join(__dirname, '..', 'dados', 'crm.db'));
  try {
    console.log(`Backup criado: ${fazerBackup(db, values.pasta)}`);
  } catch (e) {
    console.error(`Falha no backup: ${e.message}`);
    process.exit(1);
  } finally { db.close(); }
}
