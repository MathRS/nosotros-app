const { Router } = require('express');
const { exigirAdmin } = require('../auth');
const { validarCliente } = require('../validar');
const { filtroNegocios, podeVerCliente } = require('../permissoes');

const NAO_ENCONTRADO = { erro: 'Não encontrado' };
const idDe = (req) => (/^\d+$/.test(req.params.id) ? Number(req.params.id) : -1);

function rotasClientes() {
  const r = Router();

  r.get('/', (req, res) => {
    const { db } = req.app.locals;
    const f = filtroNegocios(req.usuario);
    const where = [];
    const params = [];
    if (req.usuario.perfil !== 'admin') {
      where.push(`EXISTS (SELECT 1 FROM negocios n WHERE n.cliente_id = c.id AND ${f.sql})`);
      params.push(...f.params);
    }
    const busca = typeof req.query.busca === 'string' ? req.query.busca.trim() : '';
    if (busca) {
      const lit = (s) => `%${s.replace(/[\\%_]/g, '\\$&')}%`;
      const digitos = busca.replace(/\D/g, '');
      where.push(`(c.nome LIKE ? ESCAPE '\\'${digitos ? " OR c.telefone LIKE ? ESCAPE '\\'" : ''})`);
      params.push(lit(busca));
      if (digitos) params.push(lit(digitos));
    }
    res.json(db.prepare(`SELECT c.* FROM clientes c ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY c.nome COLLATE NOCASE LIMIT 200`).all(...params));
  });

  r.get('/:id', (req, res) => {
    const { db } = req.app.locals;
    const c = podeVerCliente(db, req.usuario, idDe(req));
    if (!c) return res.status(404).json(NAO_ENCONTRADO);
    const f = filtroNegocios(req.usuario);
    const negocios = db.prepare(`SELECT n.* FROM negocios n WHERE n.cliente_id = ? AND ${f.sql} ORDER BY n.id DESC`).all(c.id, ...f.params);
    // Atividades do cliente (só admin: não pertencem a negócio do instalador) + as dos negócios visíveis.
    const atividades = db.prepare(
      `SELECT a.* FROM atividades a
       WHERE a.negocio_id IN (SELECT n.id FROM negocios n WHERE n.cliente_id = ? AND ${f.sql})
          OR (a.negocio_id IS NULL AND a.cliente_id = ?)
       ORDER BY a.criado_em DESC, a.id DESC`,
    ).all(c.id, ...f.params, c.id);
    res.json({ ...c, negocios, atividades });
  });

  r.post('/', exigirAdmin, (req, res) => {
    const { db, agora } = req.app.locals;
    const v = validarCliente(req.body);
    if (!v.ok) return res.status(400).json({ erros: v.erros });
    const d = { telefone: null, email: null, endereco: null, observacoes: null, ...v.valor };
    const id = db.prepare('INSERT INTO clientes (nome, telefone, email, endereco, observacoes, criado_em) VALUES (?, ?, ?, ?, ?, ?)')
      .run(d.nome, d.telefone, d.email, d.endereco, d.observacoes, agora().toISOString()).lastInsertRowid;
    res.status(201).json(db.prepare('SELECT * FROM clientes WHERE id = ?').get(id));
  });

  r.patch('/:id', exigirAdmin, (req, res) => {
    const { db } = req.app.locals;
    const id = idDe(req);
    if (!db.prepare('SELECT 1 FROM clientes WHERE id = ?').get(id)) return res.status(404).json(NAO_ENCONTRADO);
    const v = validarCliente(req.body, { parcial: true });
    if (!v.ok) return res.status(400).json({ erros: v.erros });
    const campos = Object.keys(v.valor); // chaves vêm do validador, nunca do cliente
    if (campos.length) db.prepare(`UPDATE clientes SET ${campos.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...campos.map((k) => v.valor[k]), id);
    res.json(db.prepare('SELECT * FROM clientes WHERE id = ?').get(id));
  });

  r.delete('/:id', exigirAdmin, (req, res) => {
    const { db } = req.app.locals;
    const id = idDe(req);
    if (!db.prepare('SELECT 1 FROM clientes WHERE id = ?').get(id)) return res.status(404).json(NAO_ENCONTRADO);
    if (db.prepare('SELECT 1 FROM negocios WHERE cliente_id = ?').get(id)) return res.status(409).json({ erro: 'Cliente tem negócios' });
    db.prepare('DELETE FROM atividades WHERE cliente_id = ? AND negocio_id IS NULL').run(id);
    db.prepare('DELETE FROM clientes WHERE id = ?').run(id);
    res.status(204).end();
  });

  return r;
}

module.exports = rotasClientes;
