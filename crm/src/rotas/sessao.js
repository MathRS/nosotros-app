const { Router } = require('express');
const auth = require('../auth');

const MSG = 'E-mail ou senha inválidos';

function rotasSessao() {
  const r = Router();

  r.post('/', async (req, res, next) => {
    try {
      const { db, agora, limitador } = req.app.locals;
      const { email, senha } = req.body || {};
      if (typeof email !== 'string' || typeof senha !== 'string') return res.status(400).json({ erros: { email: 'obrigatório', senha: 'obrigatório' } });
      const chaveEmail = `e:${email.trim().toLowerCase()}`;
      const chaveIp = `i:${req.ip}`;
      const seg = limitador.bloqueado(chaveEmail, chaveIp);
      if (seg) return res.status(429).json({ erro: 'Muitas tentativas. Tente novamente mais tarde.', tentarEmSegundos: seg });

      // Conta a tentativa já, antes do await: senão requisições em paralelo passam todas pelo bloqueio.
      limitador.falha(chaveEmail, chaveIp);
      const u = db.prepare('SELECT id, nome, perfil, senha_hash, ativo FROM usuarios WHERE email = ?').get(email.trim());
      const certa = senha.length <= 1024 && await auth.verificarSenha(senha, u ? u.senha_hash : await auth.HASH_FALSO);
      if (!u || !u.ativo || !certa) {
        return res.status(401).json({ erro: MSG });
      }
      limitador.sucesso(chaveEmail);
      limitador.desfazer(chaveIp);
      const token = auth.criarSessao(db, u.id, agora());
      res.set('Set-Cookie', auth.cookieSessao(token));
      res.json({ id: u.id, nome: u.nome, perfil: u.perfil });
    } catch (e) { next(e); }
  });

  r.get('/', auth.exigirLogin, (req, res) => res.json(req.usuario));

  r.delete('/', auth.exigirLogin, (req, res) => {
    req.app.locals.db.prepare('DELETE FROM sessoes WHERE token_hash = ?').run(auth.sha256(auth.tokenDoCookie(req)));
    res.set('Set-Cookie', auth.cookieSessao('', 0));
    res.json({ ok: true });
  });

  return r;
}

module.exports = rotasSessao;
