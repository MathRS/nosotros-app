const http = require('node:http');
const { abrirBanco } = require('../src/banco');
const { criarApp } = require('../src/app');

async function iniciar({ hoje, agora } = {}) {
  const db = abrirBanco(':memory:');
  const servidor = http.createServer();
  servidor.unref(); // teste que falha sem chamar fechar() não prende o processo
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${servidor.address().port}`;
  servidor.on('request', criarApp({ db, origem: url, hoje, agora }));

  async function req(cookie, metodo, caminho, corpo) {
    const headers = { Origin: url };
    if (cookie) headers.Cookie = cookie;
    if (corpo !== undefined) headers['Content-Type'] = 'application/json';
    const r = await fetch(url + caminho, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    const t = await r.text();
    let c = t;
    try { c = JSON.parse(t); } catch { /* corpo não-JSON */ }
    return { status: r.status, corpo: c };
  }

  async function entrar(email, senha) {
    const r = await fetch(url + '/api/sessao', {
      method: 'POST',
      headers: { Origin: url, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, senha }),
    });
    if (r.status !== 200) throw new Error(`login falhou: ${r.status}`);
    return r.headers.get('set-cookie').split(';')[0];
  }

  return {
    url, db, req, entrar,
    fechar: () => new Promise((r) => { servidor.closeAllConnections(); servidor.close(() => { db.close(); r(); }); }),
  };
}

module.exports = { iniciar };
