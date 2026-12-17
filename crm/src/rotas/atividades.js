const { Router } = require('express');
const { validarAtividade } = require('../validar');
const { filtroNegocios, podeVerNegocio, podeVerCliente } = require('../permissoes');

const NAO_ENCONTRADO = { erro: 'Não encontrado' };
const idDe = (s) => (/^\d+$/.test(s) ? Number(s) : -1);
const ehAdmin = (u) => u.perfil === 'admin';

function rotasAtividades() {
  const r = Router();
  const ver = (db, u, a) => (a.negocio_id ? podeVerNegocio(db, u, a.negocio_id) : podeVerCliente(db, u, a.cliente_id));
  // Carrega a atividade só se o usuário enxerga o negócio (ou cliente) dela; senão 404.
  const carregar = (req, res) => {
    const { db } = req.app.locals;
    const a = db.prepare('SELECT * FROM atividades WHERE id = ?').get(idDe(req.params.id));
    if (!a || !ver(db, req.usuario, a)) { res.status(404).json(NAO_ENCONTRADO); return null; }
    return a;
  };

  r.post('/', (req, res) => {
    const { db, agora, hoje } = req.app.locals;
    const v = validarAtividade(req.body, { hoje: hoje() });
    if (!v.ok) return res.status(400).json({ erros: v.erros });
    const { negocio_id: nid, cliente_id: cid } = req.body;
    const temId = (x) => Number.isInteger(x) && x > 0;
    if (!temId(nid) && !temId(cid)) return res.status(400).json({ erros: { negocio_id: 'informe negocio_id ou cliente_id' } });
    let negocioId = null;
    let clienteId;
    if (temId(nid)) { // o negócio manda: permissão e cliente vêm dele
      const n = podeVerNegocio(db, req.usuario, nid);
      if (!n) return res.status(404).json(NAO_ENCONTRADO);
      negocioId = n.id;
      clienteId = n.cliente_id;
    } else {
      if (!podeVerCliente(db, req.usuario, cid)) return res.status(404).json(NAO_ENCONTRADO);
      clienteId = cid;
    }
    const id = db.prepare(
      'INSERT INTO atividades (negocio_id, cliente_id, tipo, texto, vencimento, autor_id, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(negocioId, clienteId, v.valor.tipo, v.valor.texto, v.valor.vencimento ?? null, req.usuario.id, agora().toISOString()).lastInsertRowid;
    res.status(201).json(db.prepare('SELECT * FROM atividades WHERE id = ?').get(id));
  });

  r.patch('/:id', (req, res) => {
    const a = carregar(req, res);
    if (!a) return;
    const { db } = req.app.locals;
    const corpo = req.body && typeof req.body === 'object' ? req.body : {};
    const { concluida, texto, vencimento } = corpo; // tipo não é editável
    const v = validarAtividade({ texto, vencimento }, { parcial: true, hoje: req.app.locals.hoje() });
    const erros = v.ok ? {} : { ...v.erros };
    if (concluida !== undefined && typeof concluida !== 'boolean') erros.concluida = 'deve ser booleano';
    const campos = v.ok ? { ...v.valor } : {};
    if (a.tipo !== 'nota' && 'vencimento' in campos && campos.vencimento == null) erros.vencimento = 'obrigatório';
    if (Object.keys(erros).length) return res.status(400).json({ erros });
    if (('texto' in campos || 'vencimento' in campos) && !ehAdmin(req.usuario) && a.autor_id !== req.usuario.id) {
      return res.status(403).json({ erro: 'Sem permissão' });
    }
    if (concluida !== undefined) campos.concluida = concluida ? 1 : 0;
    const ks = Object.keys(campos); // chaves vêm do validador, nunca do cliente
    if (ks.length) db.prepare(`UPDATE atividades SET ${ks.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...ks.map((k) => campos[k]), a.id);
    res.json(db.prepare('SELECT * FROM atividades WHERE id = ?').get(a.id));
  });

  r.delete('/:id', (req, res) => {
    const a = carregar(req, res);
    if (!a) return;
    if (a.automatica || (!ehAdmin(req.usuario) && a.autor_id !== req.usuario.id)) return res.status(403).json({ erro: 'Sem permissão' });
    req.app.locals.db.prepare('DELETE FROM atividades WHERE id = ?').run(a.id);
    res.status(204).end();
  });

  return r;
}

function rotaHoje() {
  const r = Router();
  r.get('/', (req, res) => {
    const { db, hoje } = req.app.locals;
    const h = hoje();
    const f = filtroNegocios(req.usuario, 'n');
    const f2 = filtroNegocios(req.usuario, 'n2');
    const linhas = db.prepare(
      `SELECT a.id, a.tipo, a.texto, a.vencimento, a.negocio_id, n.titulo AS negocio_titulo,
              c.id AS cliente_id, c.nome AS cliente_nome, c.telefone AS cliente_telefone
       FROM atividades a
       LEFT JOIN negocios n ON n.id = a.negocio_id
       JOIN clientes c ON c.id = COALESCE(a.cliente_id, n.cliente_id)
       WHERE a.tipo IN ('followup', 'manutencao') AND a.concluida = 0 AND a.vencimento <= ?
         AND CASE WHEN a.negocio_id IS NULL
               THEN (? OR EXISTS (SELECT 1 FROM negocios n2 WHERE n2.cliente_id = c.id AND ${f2.sql}))
               ELSE (n.arquivado_em IS NULL OR a.tipo = 'manutencao') AND ${f.sql} END
       ORDER BY a.vencimento, a.id`,
    ).all(h, ehAdmin(req.usuario) ? 1 : 0, ...f2.params, ...f.params);
    res.json({ atrasadas: linhas.filter((l) => l.vencimento < h), hoje: linhas.filter((l) => l.vencimento === h) });
  });
  return r;
}

module.exports = { rotasAtividades, rotaHoje };
