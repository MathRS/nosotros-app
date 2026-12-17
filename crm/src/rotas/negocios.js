const { Router } = require('express');
const { exigirAdmin } = require('../auth');
const { validarNegocio } = require('../validar');
const { filtroNegocios, podeVerNegocio } = require('../permissoes');
const { NOMES_ETAPA, etapaValida, aplicarMovimento } = require('../etapas');

const NAO_ENCONTRADO = { erro: 'Não encontrado' };
const idDe = (req) => (/^\d+$/.test(req.params.id) ? Number(req.params.id) : -1);
const DIA_MS = 86_400_000;

// hoje + 6 meses; se o dia não existe no mês de destino, vai para o último dia dele.
function maisSeisMeses(hoje) {
  const [a, m, d] = hoje.split('-').map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + 6, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimo));
  return alvo.toISOString().slice(0, 10);
}

// etapa_desde é ISO UTC; compara a data local (fuso do servidor) com hoje.
const dataLocal = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const diasParado = (etapaDesde, hoje) => Math.max(0, Math.round((Date.parse(`${hoje}T00:00:00Z`) - Date.parse(`${dataLocal(etapaDesde)}T00:00:00Z`)) / DIA_MS));

function rotasNegocios() {
  const r = Router();
  const carregar = (req, res) => {
    const n = podeVerNegocio(req.app.locals.db, req.usuario, idDe(req));
    if (!n) res.status(404).json(NAO_ENCONTRADO);
    return n;
  };
  const nota = (db, negocioId, autorId, texto, agora) => db.prepare(
    "INSERT INTO atividades (negocio_id, tipo, texto, automatica, autor_id, criado_em) VALUES (?, 'nota', ?, 1, ?, ?)",
  ).run(negocioId, texto, autorId, agora);

  r.get('/', (req, res) => {
    const { db, hoje } = req.app.locals;
    const f = filtroNegocios(req.usuario);
    const where = [f.sql];
    const params = [...f.params];
    if (req.query.arquivados !== '1') where.push('n.arquivado_em IS NULL');
    if (req.query.quadro === 'vendas' || req.query.quadro === 'obra') { where.push('n.quadro = ?'); params.push(req.query.quadro); }
    if (/^\d+$/.test(req.query.responsavel ?? '')) { where.push('n.responsavel_id = ?'); params.push(Number(req.query.responsavel)); }
    const busca = typeof req.query.busca === 'string' ? req.query.busca.trim() : '';
    if (busca) {
      where.push("(n.titulo LIKE ? ESCAPE '\\' OR c.nome LIKE ? ESCAPE '\\')");
      const lit = `%${busca.replace(/[\\%_]/g, '\\$&')}%`;
      params.push(lit, lit);
    }
    const linhas = db.prepare(
      `SELECT n.*, c.nome AS cliente_nome, ur.nome AS responsavel_nome, up.nome AS participante_nome,
              (SELECT COUNT(*) FROM atividades a WHERE a.negocio_id = n.id AND a.tipo = 'nota' AND a.automatica = 0) AS comentarios
       FROM negocios n JOIN clientes c ON c.id = n.cliente_id
       LEFT JOIN usuarios ur ON ur.id = n.responsavel_id LEFT JOIN usuarios up ON up.id = n.participante_id
       WHERE ${where.join(' AND ')} ORDER BY n.id DESC`,
    ).all(...params);
    const h = hoje();
    res.json(linhas.map((n) => ({ ...n, dias_parado: diasParado(n.etapa_desde, h) })));
  });

  r.get('/:id', (req, res) => {
    const n = carregar(req, res);
    if (!n) return;
    const { db } = req.app.locals;
    const atividades = db.prepare('SELECT * FROM atividades WHERE negocio_id = ? ORDER BY criado_em DESC, id DESC').all(n.id);
    const { h } = db.prepare('SELECT COALESCE(SUM(horas), 0) AS h FROM apontamentos WHERE negocio_id = ?').get(n.id);
    res.json({ ...n, atividades, horas_realizadas: h });
  });

  r.post('/', exigirAdmin, (req, res) => {
    const { db, agora } = req.app.locals;
    const v = validarNegocio(req.body, { hoje: req.app.locals.hoje() });
    const erros = v.ok ? {} : { ...v.erros };
    const corpo = req.body && typeof req.body === 'object' ? req.body : {};
    const quadro = corpo.quadro ?? 'vendas';
    const etapa = corpo.etapa ?? 'contato';
    if (!etapaValida(quadro, etapa)) erros.etapa = 'etapa inválida para o quadro';
    if (v.ok) {
      if (!db.prepare('SELECT 1 FROM clientes WHERE id = ?').get(v.valor.cliente_id)) erros.cliente_id = 'cliente não encontrado';
      for (const k of ['responsavel_id', 'participante_id']) {
        if (v.valor[k] != null && !db.prepare('SELECT 1 FROM usuarios WHERE id = ? AND ativo = 1').get(v.valor[k])) erros[k] = 'usuário não encontrado';
      }
    }
    if (Object.keys(erros).length) return res.status(400).json({ erros });
    const t = agora().toISOString();
    const d = {
      valor_centavos: 0, comodos: null, dispositivos: '[]', etiquetas: '[]', data_instalacao: null, prazo: null,
      horas_estimadas: null, responsavel_id: null, participante_id: null, ...v.valor,
    };
    const id = db.prepare(
      `INSERT INTO negocios (cliente_id, titulo, quadro, etapa, etapa_desde, valor_centavos, comodos, dispositivos, etiquetas,
         data_instalacao, prazo, horas_estimadas, responsavel_id, participante_id, criado_em, atualizado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(d.cliente_id, d.titulo, quadro, etapa, t, d.valor_centavos, d.comodos, d.dispositivos, d.etiquetas,
      d.data_instalacao, d.prazo, d.horas_estimadas, d.responsavel_id, d.participante_id, t, t).lastInsertRowid;
    res.status(201).json(db.prepare('SELECT * FROM negocios WHERE id = ?').get(id));
  });

  r.patch('/:id', (req, res) => {
    const n = carregar(req, res);
    if (!n) return;
    const { db, agora, hoje } = req.app.locals;
    const v = validarNegocio(req.body, { parcial: true, hoje: hoje() });
    if (!v.ok) return res.status(400).json({ erros: v.erros });
    if (req.usuario.perfil !== 'admin') for (const k of ['cliente_id', 'responsavel_id', 'participante_id', 'valor_centavos']) delete v.valor[k];
    const erros = {};
    if (v.valor.cliente_id !== undefined && !db.prepare('SELECT 1 FROM clientes WHERE id = ?').get(v.valor.cliente_id)) erros.cliente_id = 'cliente não encontrado';
    for (const k of ['responsavel_id', 'participante_id']) {
      if (v.valor[k] != null && !db.prepare('SELECT 1 FROM usuarios WHERE id = ? AND ativo = 1').get(v.valor[k])) erros[k] = 'usuário não encontrado';
    }
    if (Object.keys(erros).length) return res.status(400).json({ erros });
    const campos = Object.keys(v.valor); // chaves vêm do validador, nunca do cliente
    db.prepare(`UPDATE negocios SET ${[...campos, 'atualizado_em'].map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
      .run(...campos.map((k) => v.valor[k]), agora().toISOString(), n.id);
    res.json(db.prepare('SELECT * FROM negocios WHERE id = ?').get(n.id));
  });

  // Troca de etapa comum a mover e resolver-andon.
  function aplicar(req, res, n, mov) {
    const { db, agora, hoje } = req.app.locals;
    const t = agora().toISOString();
    const nomeNovo = NOMES_ETAPA[mov.etapa];
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE negocios SET quadro = ?, etapa = ?, etapa_desde = ?, etapa_antes_andon = ?, motivo_andon = ?, atualizado_em = ? WHERE id = ?')
        .run(mov.quadro, mov.etapa, t, mov.etapa_antes_andon, mov.motivo_andon, t, n.id);
      nota(db, n.id, req.usuario.id,
        `Movido de ${NOMES_ETAPA[n.etapa]} para ${nomeNovo} por ${req.usuario.nome}${mov.etapa === 'andon' ? ` — Motivo: ${mov.motivo_andon}` : ''}`, t);
      if (mov.criarManutencao && !db.prepare("SELECT 1 FROM atividades WHERE negocio_id = ? AND tipo = 'manutencao' AND automatica = 1 AND concluida = 0").get(n.id)) {
        db.prepare("INSERT INTO atividades (negocio_id, cliente_id, tipo, texto, vencimento, automatica, autor_id, criado_em) VALUES (?, ?, 'manutencao', ?, ?, 1, ?, ?)")
          .run(n.id, n.cliente_id, `Manutenção preventiva — ${n.titulo}`, maisSeisMeses(hoje()), req.usuario.id, t);
      }
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    res.json(db.prepare('SELECT * FROM negocios WHERE id = ?').get(n.id));
  }

  r.post('/:id/mover', (req, res) => {
    const n = carregar(req, res);
    if (!n) return;
    if (n.arquivado_em) return res.status(400).json({ erros: { _: 'negócio arquivado' } });
    const { etapa, motivo } = req.body && typeof req.body === 'object' ? req.body : {};
    if (typeof etapa !== 'string') return res.status(400).json({ erros: { etapa: 'obrigatório' } });
    const mov = aplicarMovimento(n, etapa, { motivo: typeof motivo === 'string' ? motivo : undefined });
    if (mov.erro) return res.status(400).json({ erros: { [etapa === 'andon' && etapaValida(n.quadro, etapa) ? 'motivo' : 'etapa']: mov.erro } });
    if (etapa === n.etapa) return res.json(n); // no-op
    aplicar(req, res, n, mov);
  });

  r.post('/:id/resolver-andon', (req, res) => {
    const n = carregar(req, res);
    if (!n) return;
    if (n.arquivado_em) return res.status(400).json({ erros: { _: 'negócio arquivado' } });
    if (n.etapa !== 'andon' || !n.etapa_antes_andon) return res.status(400).json({ erros: { etapa: 'negócio não está no Andon' } });
    aplicar(req, res, n, { quadro: n.quadro, etapa: n.etapa_antes_andon, etapa_antes_andon: null, motivo_andon: null, criarManutencao: false });
  });

  const podeArquivar = (u, n) => u.perfil === 'admin' || n.responsavel_id === u.id;

  r.post('/:id/arquivar', (req, res) => {
    const n = carregar(req, res);
    if (!n) return;
    if (!podeArquivar(req.usuario, n)) return res.status(403).json({ erro: 'Sem permissão' });
    const m = req.body?.motivo;
    const motivo = typeof m === 'string' ? m.trim() : '';
    if (!motivo || motivo.length > 300) return res.status(400).json({ erros: { motivo: 'informe o motivo (1 a 300 caracteres)' } });
    const { db, agora } = req.app.locals;
    const t = agora().toISOString();
    db.prepare('UPDATE negocios SET arquivado_em = ?, motivo_arquivo = ?, atualizado_em = ? WHERE id = ?').run(t, motivo, t, n.id);
    res.json(db.prepare('SELECT * FROM negocios WHERE id = ?').get(n.id));
  });

  r.post('/:id/desarquivar', (req, res) => {
    const n = carregar(req, res);
    if (!n) return;
    if (!podeArquivar(req.usuario, n)) return res.status(403).json({ erro: 'Sem permissão' });
    const { db, agora } = req.app.locals;
    db.prepare('UPDATE negocios SET arquivado_em = NULL, motivo_arquivo = NULL, atualizado_em = ? WHERE id = ?').run(agora().toISOString(), n.id);
    res.json(db.prepare('SELECT * FROM negocios WHERE id = ?').get(n.id));
  });

  r.delete('/:id', exigirAdmin, (req, res) => {
    const { db } = req.app.locals;
    const id = idDe(req);
    if (!db.prepare('SELECT 1 FROM negocios WHERE id = ?').get(id)) return res.status(404).json(NAO_ENCONTRADO);
    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM atividades WHERE negocio_id = ?').run(id);
      db.prepare('DELETE FROM apontamentos WHERE negocio_id = ?').run(id);
      db.prepare('DELETE FROM negocios WHERE id = ?').run(id);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    res.status(204).end();
  });

  return r;
}

module.exports = rotasNegocios;
