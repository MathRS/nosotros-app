const path = require('node:path');
const express = require('express');
const auth = require('./auth');
const { cabecalhos, exigirOrigem } = require('./seguranca');
const rotasSessao = require('./rotas/sessao');
const rotasClientes = require('./rotas/clientes');
const rotasNegocios = require('./rotas/negocios');
const { rotasAtividades, rotaHoje } = require('./rotas/atividades');
const rotasHoras = require('./rotas/horas');
const rotasUsuarios = require('./rotas/usuarios');

const PUBLICO = path.join(__dirname, '..', 'public');

function hojeLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function criarApp({ db, origem, hoje = hojeLocal, agora = () => new Date() }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback'); // tailscale serve chega como 127.0.0.1; IP real vem em X-Forwarded-For
  app.locals = Object.assign(app.locals, { db, origem, hoje, agora, limitador: auth.criarLimitador(agora) });

  app.use(cabecalhos);
  app.use('/api', exigirOrigem(origem), express.json({ limit: '100kb' }));
  // Só o login é público dentro de /api.
  app.use('/api', (req, res, next) => (req.method === 'POST' && req.path === '/sessao' ? next() : auth.exigirLogin(req, res, next)));
  app.use('/api/sessao', rotasSessao());
  app.use('/api/clientes', rotasClientes());
  app.use('/api/negocios', rotasNegocios());
  app.use('/api/atividades', rotasAtividades());
  app.use('/api/hoje', rotaHoje());
  app.use('/api/horas', rotasHoras());
  app.use('/api/usuarios', rotasUsuarios());
  app.use('/api', (req, res) => res.status(404).json({ erro: 'Não encontrado' }));

  const paginaPrivada = (req, res) => (auth.usuarioDaSessao(req, res)
    ? res.sendFile(path.join(PUBLICO, 'index.html'))
    : res.redirect('/login.html'));
  app.get(['/', '/index.html'], paginaPrivada);
  app.use(express.static(PUBLICO, { index: false }));

  app.use((req, res) => res.status(404).type('text').send('Não encontrado')); // o 404 padrão do Express apagaria os cabeçalhos

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') return res.status(400).json({ erros: { _: 'JSON inválido' } });
    if (err.type === 'entity.too.large') return res.status(413).json({ erro: 'Corpo grande demais' });
    console.error(err);
    res.status(500).json({ erro: 'Erro interno' });
  });
  return app;
}

module.exports = { criarApp };
