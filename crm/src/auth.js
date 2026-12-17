const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { validarUsuario } = require('./validar');

const scrypt = promisify(crypto.scrypt);
const DIA = 864e5;
const SESSAO_MS = 7 * DIA;
const MAX_FALHAS = 5;
const BLOQUEIO_MS = 15 * 60 * 1000;

async function hashSenha(senha) {
  const sal = crypto.randomBytes(16);
  const h = await scrypt(senha, sal, 64);
  return `scrypt$${sal.toString('hex')}$${h.toString('hex')}`;
}

async function verificarSenha(senha, hash) {
  const [alg, salHex, hHex] = String(hash).split('$');
  if (alg !== 'scrypt' || !/^[0-9a-f]+$/.test(salHex || '') || !/^[0-9a-f]+$/.test(hHex || '')) return false;
  const esperado = Buffer.from(hHex, 'hex');
  const h = await scrypt(senha, Buffer.from(salHex, 'hex'), esperado.length);
  return crypto.timingSafeEqual(h, esperado);
}

// Hash de mentira para gastar o mesmo tempo quando o e-mail não existe.
const HASH_FALSO = hashSenha('senha-falsa-para-igualar-tempo');

async function criarUsuario(db, corpo) {
  const v = validarUsuario(corpo);
  if (!v.ok) throw new Error(`usuário inválido: ${JSON.stringify(v.erros)}`);
  const { nome, email, senha, perfil } = v.valor;
  const r = db.prepare('INSERT INTO usuarios (nome, email, senha_hash, perfil, criado_em) VALUES (?, ?, ?, ?, ?)')
    .run(nome, email, await hashSenha(senha), perfil, new Date().toISOString());
  return Number(r.lastInsertRowid);
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

function tokenDoCookie(req) {
  const m = /(?:^|;\s*)crm_sessao=([A-Za-z0-9_-]+)/.exec(req.headers.cookie || '');
  return m ? m[1] : null;
}

function criarSessao(db, usuarioId, agora) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO sessoes (token_hash, usuario_id, expira_em) VALUES (?, ?, ?)')
    .run(sha256(token), usuarioId, new Date(agora.getTime() + SESSAO_MS).toISOString());
  return token;
}

function cookieSessao(token, maxAgeS = SESSAO_MS / 1000) {
  return `crm_sessao=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAgeS}`;
}

// Devolve {id, nome, perfil} ou null; apaga sessão expirada e renova (com throttle de escrita).
function usuarioDaSessao(req, res) {
  const { db, agora } = req.app.locals;
  const token = tokenDoCookie(req);
  if (!token) return null;
  const hash = sha256(token);
  const s = db.prepare(`SELECT s.expira_em, u.id, u.nome, u.perfil, u.ativo FROM sessoes s
    JOIN usuarios u ON u.id = s.usuario_id WHERE s.token_hash = ?`).get(hash);
  if (!s) return null;
  const agoraMs = agora().getTime();
  const resta = new Date(s.expira_em).getTime() - agoraMs;
  if (!(resta > 0)) { db.prepare('DELETE FROM sessoes WHERE token_hash = ?').run(hash); return null; }
  if (!s.ativo) return null;
  if (resta < 6 * DIA) {
    db.prepare('UPDATE sessoes SET expira_em = ? WHERE token_hash = ?').run(new Date(agoraMs + SESSAO_MS).toISOString(), hash);
    if (res) res.set('Set-Cookie', cookieSessao(token)); // o Max-Age do navegador também precisa renovar
  }
  return { id: s.id, nome: s.nome, perfil: s.perfil };
}

function exigirLogin(req, res, next) {
  const u = usuarioDaSessao(req, res);
  if (!u) return res.status(401).json({ erro: 'Não autenticado' });
  req.usuario = u;
  next();
}

function exigirAdmin(req, res, next) {
  if (req.usuario?.perfil !== 'admin') return res.status(403).json({ erro: 'Acesso negado' });
  next();
}

// shortcut: zera ao reiniciar o processo, suficiente para 15 usuários numa tailnet
function criarLimitador(agora) {
  const mapa = new Map(); // chave -> {n, ate, ultimo}
  const vivo = (e, t) => e && (e.ate > t || t - e.ultimo < BLOQUEIO_MS);
  return {
    // segundos restantes de bloqueio para qualquer das chaves, ou 0
    bloqueado(...chaves) {
      const t = agora().getTime();
      let max = 0;
      for (const c of chaves) { const e = mapa.get(c); if (e && e.ate > t) max = Math.max(max, e.ate - t); }
      return Math.ceil(max / 1000);
    },
    falha(...chaves) {
      const t = agora().getTime();
      if (mapa.size > 5000) for (const [k, e] of mapa) if (!vivo(e, t)) mapa.delete(k);
      for (const c of chaves) {
        let e = mapa.get(c);
        if (!vivo(e, t)) e = { n: 0, ate: 0, ultimo: t };
        e.n += 1; e.ultimo = t;
        if (e.n >= MAX_FALHAS) e.ate = t + BLOQUEIO_MS;
        mapa.set(c, e);
      }
    },
    sucesso(...chaves) { for (const c of chaves) mapa.delete(c); },
    // desfaz uma falha contada antecipadamente (login que acabou dando certo)
    desfazer(...chaves) {
      for (const c of chaves) {
        const e = mapa.get(c);
        if (!e) continue;
        e.n = Math.max(0, e.n - 1);
        if (e.n < MAX_FALHAS) e.ate = 0;
      }
    },
  };
}

module.exports = {
  hashSenha, verificarSenha, criarUsuario, exigirLogin, exigirAdmin, usuarioDaSessao,
  criarSessao, cookieSessao, tokenDoCookie, sha256, criarLimitador, HASH_FALSO,
};
