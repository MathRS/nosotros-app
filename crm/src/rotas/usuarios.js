const { Router } = require('express');
const { exigirAdmin, hashSenha } = require('../auth');
const { validarUsuario } = require('../validar');

const NAO_ENCONTRADO = { erro: 'Não encontrado' };
const idDe = (req) => (/^\d+$/.test(req.params.id) ? Number(req.params.id) : -1);
const PUBLICO = 'id, nome, email, perfil, ativo';
const emailEmUso = (db, email, ignorarId) => !!db.prepare('SELECT 1 FROM usuarios WHERE email = ? COLLATE NOCASE AND id != ?').get(email, ignorarId);

function rotasUsuarios() {
  const r = Router();

  r.get('/', (req, res) => {
    const { db } = req.app.locals;
    res.json(req.usuario.perfil === 'admin'
      ? db.prepare(`SELECT ${PUBLICO} FROM usuarios ORDER BY nome COLLATE NOCASE, id`).all()
      : db.prepare('SELECT id, nome, perfil, ativo FROM usuarios WHERE ativo = 1 ORDER BY nome COLLATE NOCASE, id').all());
  });

  r.post('/', exigirAdmin, async (req, res) => {
    const { db, agora } = req.app.locals;
    const v = validarUsuario(req.body);
    if (!v.ok) return res.status(400).json({ erros: v.erros });
    const { nome, email, senha, perfil } = v.valor;
    if (emailEmUso(db, email, -1)) return res.status(400).json({ erros: { email: 'e-mail já cadastrado' } });
    const id = db.prepare('INSERT INTO usuarios (nome, email, senha_hash, perfil, criado_em) VALUES (?, ?, ?, ?, ?)')
      .run(nome, email, await hashSenha(senha), perfil, agora().toISOString()).lastInsertRowid;
    res.status(201).json(db.prepare(`SELECT ${PUBLICO} FROM usuarios WHERE id = ?`).get(id));
  });

  r.patch('/:id', exigirAdmin, async (req, res) => {
    const { db } = req.app.locals;
    const id = idDe(req);
    const atual = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id);
    if (!atual) return res.status(404).json(NAO_ENCONTRADO);
    const v = validarUsuario(req.body, { parcial: true });
    if (!v.ok) return res.status(400).json({ erros: v.erros });
    const valor = { ...v.valor };
    if (Object.hasOwn(req.body, 'ativo')) {
      if (typeof req.body.ativo !== 'boolean') return res.status(400).json({ erros: { ativo: 'deve ser verdadeiro ou falso' } });
      valor.ativo = req.body.ativo ? 1 : 0;
    }
    if (valor.email && emailEmUso(db, valor.email, id)) return res.status(400).json({ erros: { email: 'e-mail já cadastrado' } });

    const final = { perfil: valor.perfil ?? atual.perfil, ativo: valor.ativo ?? atual.ativo };
    const eraAdminAtivo = atual.perfil === 'admin' && atual.ativo === 1;
    if (eraAdminAtivo && !(final.perfil === 'admin' && final.ativo === 1)) {
      if (id === req.usuario.id) return res.status(400).json({ erros: { _: 'Você não pode desativar nem rebaixar a si mesmo' } });
      const outros = db.prepare("SELECT COUNT(*) n FROM usuarios WHERE perfil = 'admin' AND ativo = 1 AND id != ?").get(id).n;
      if (!outros) return res.status(400).json({ erros: { _: 'Deve restar ao menos um admin ativo' } });
    }

    if (valor.senha !== undefined) { valor.senha_hash = await hashSenha(valor.senha); delete valor.senha; }
    const campos = Object.keys(valor); // chaves vêm do validador/código, nunca do cliente
    if (campos.length) db.prepare(`UPDATE usuarios SET ${campos.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...campos.map((k) => valor[k]), id);
    if (valor.senha_hash || valor.ativo === 0) db.prepare('DELETE FROM sessoes WHERE usuario_id = ?').run(id);
    res.json(db.prepare(`SELECT ${PUBLICO} FROM usuarios WHERE id = ?`).get(id));
  });

  return r;
}

module.exports = rotasUsuarios;
