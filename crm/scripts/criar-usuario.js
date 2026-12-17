const path = require('node:path');
const readline = require('node:readline');
const { parseArgs } = require('node:util');
const { abrirBanco } = require('../src/banco');
const { criarUsuario } = require('../src/auth');

// Lê a senha sem eco quando há terminal; em pipe lê uma linha normal.
function pedirSenha(pergunta) {
  return new Promise((resolve) => {
    process.stdout.write(pergunta);
    const rl = readline.createInterface({ input: process.stdin, terminal: false });
    const tty = process.stdin.isTTY;
    if (tty) process.stdin.setRawMode(true);
    let buf = '';
    if (tty) {
      process.stdin.on('data', function aoDigitar(d) {
        for (const c of d.toString()) {
          if (c === '\r' || c === '\n' || c === '\u0004') { process.stdin.setRawMode(false); process.stdin.off('data', aoDigitar); process.stdout.write('\n'); rl.close(); return resolve(buf); }
          if (c === '\u0003') process.exit(130);
          if (c === '\u007f') buf = buf.slice(0, -1); else buf += c;
        }
      });
    } else rl.once('line', (l) => { rl.close(); resolve(l); });
  });
}

(async () => {
  const { values } = parseArgs({ options: { nome: { type: 'string' }, email: { type: 'string' }, perfil: { type: 'string', default: 'instalador' } } });
  if (!values.nome || !values.email) {
    console.error('Uso: npm run criar-usuario -- --nome "X" --email x@y --perfil admin|instalador');
    process.exit(1);
  }
  const senha = await pedirSenha('Senha (mínimo 10 caracteres): ');
  const db = abrirBanco(process.env.CRM_BANCO || path.join(__dirname, '..', 'dados', 'crm.db'));
  try {
    const id = await criarUsuario(db, { ...values, senha });
    console.log(`Usuário ${id} criado.`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
})();
