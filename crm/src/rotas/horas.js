const { Router } = require('express');
const { validarApontamento, dataValida } = require('../validar');
const { filtroNegocios, podeVerNegocio } = require('../permissoes');
const kpi = require('../kpi-horas');

const NAO_ENCONTRADO = { erro: 'Não encontrado' };
const idDe = (s) => (/^\d+$/.test(String(s)) ? Number(s) : -1);
const ehAdmin = (u) => u.perfil === 'admin';
const r2 = (x) => Math.round(x * 100) / 100;
const soma = (xs) => xs.reduce((s, x) => s + x, 0);

function rotasHoras() {
  const r = Router();
  const ativoDe = (db, uid) => db.prepare('SELECT * FROM apontamentos WHERE usuario_id = ? AND inicio IS NOT NULL AND fim IS NULL').get(uid);
  const buscar = (db, id) => db.prepare('SELECT * FROM apontamentos WHERE id = ?').get(id);
  const fechar = (db, ap, agora) => {
    const fim = agora().toISOString();
    const horas = r2((Date.parse(fim) - Date.parse(ap.inicio)) / 3600000);
    db.prepare('UPDATE apontamentos SET fim = ?, horas = ? WHERE id = ?').run(fim, horas, ap.id);
    return buscar(db, ap.id);
  };
  // negócio visível e não arquivado; senão responde 404/400 e devolve null
  const negocioApontavel = (req, res, id) => {
    const n = Number.isInteger(id) && id > 0 ? podeVerNegocio(req.app.locals.db, req.usuario, id) : null;
    if (!n) { res.status(404).json(NAO_ENCONTRADO); return null; }
    if (n.arquivado_em) { res.status(400).json({ erros: { _: 'negócio arquivado' } }); return null; }
    return n;
  };

  r.post('/iniciar', (req, res) => {
    const { db, agora, hoje } = req.app.locals;
    const n = negocioApontavel(req, res, req.body?.negocio_id);
    if (!n) return;
    const anterior = ativoDe(db, req.usuario.id);
    if (anterior) fechar(db, anterior, agora);
    const id = db.prepare('INSERT INTO apontamentos (negocio_id, usuario_id, data, inicio) VALUES (?, ?, ?, ?)')
      .run(n.id, req.usuario.id, hoje(), agora().toISOString()).lastInsertRowid;
    res.status(201).json(buscar(db, id));
  });

  r.post('/parar', (req, res) => {
    const { db, agora } = req.app.locals;
    const a = ativoDe(db, req.usuario.id);
    if (!a) return res.status(400).json({ erros: { _: 'nenhum cronômetro ativo' } });
    res.json(fechar(db, a, agora));
  });

  r.get('/ativo', (req, res) => res.json(ativoDe(req.app.locals.db, req.usuario.id) ?? null));

  r.post('/', (req, res) => {
    const { db, hoje } = req.app.locals;
    const v = validarApontamento(req.body, { hoje: hoje() });
    if (!v.ok) return res.status(400).json({ erros: v.erros });
    const n = negocioApontavel(req, res, req.body.negocio_id);
    if (!n) return;
    const id = db.prepare('INSERT INTO apontamentos (negocio_id, usuario_id, data, horas, observacao) VALUES (?, ?, ?, ?, ?)')
      .run(n.id, req.usuario.id, v.valor.data, v.valor.horas, v.valor.observacao ?? null).lastInsertRowid;
    res.status(201).json(buscar(db, id));
  });

  // dono ou admin; quem não enxerga o negócio recebe 404, quem enxerga mas não é dono, 403
  const carregar = (req, res) => {
    const { db } = req.app.locals;
    const a = buscar(db, idDe(req.params.id));
    if (!a || !podeVerNegocio(db, req.usuario, a.negocio_id)) { res.status(404).json(NAO_ENCONTRADO); return null; }
    if (!ehAdmin(req.usuario) && a.usuario_id !== req.usuario.id) { res.status(403).json({ erro: 'Sem permissão' }); return null; }
    return a;
  };

  r.patch('/:id', (req, res) => {
    const a = carregar(req, res);
    if (!a) return;
    const { db, hoje } = req.app.locals;
    if (a.inicio && !a.fim) return res.status(400).json({ erros: { _: 'apontamento em andamento' } });
    const { data, horas, observacao } = req.body && typeof req.body === 'object' ? req.body : {};
    const v = validarApontamento({ data, horas, observacao }, { parcial: true, hoje: hoje() });
    if (!v.ok) return res.status(400).json({ erros: v.erros });
    const ks = Object.keys(v.valor); // chaves vêm do validador
    if (ks.length) db.prepare(`UPDATE apontamentos SET ${ks.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...ks.map((k) => v.valor[k]), a.id);
    res.json(buscar(db, a.id));
  });

  r.delete('/:id', (req, res) => {
    const a = carregar(req, res);
    if (!a) return;
    req.app.locals.db.prepare('DELETE FROM apontamentos WHERE id = ?').run(a.id);
    res.status(204).end();
  });

  // Lançamentos concluídos no período; instalador só vê os próprios, admin vê todos.
  r.get('/', (req, res) => {
    const { db, hoje: hojeFn } = req.app.locals;
    const hoje = hojeFn();
    const de = req.query.de ?? kpi.somaDias(hoje, -30);
    const ate = req.query.ate ?? hoje;
    const erros = {};
    if (!dataValida(de)) erros.de = 'data inválida';
    if (!dataValida(ate)) erros.ate = 'data inválida';
    if (Object.keys(erros).length) return res.status(400).json({ erros });
    const f = filtroNegocios(req.usuario, 'n');
    res.json(db.prepare(
      `SELECT a.id, a.negocio_id, a.usuario_id, a.data, a.horas, a.observacao, n.titulo AS negocio_titulo, u.nome AS usuario_nome
       FROM apontamentos a JOIN negocios n ON n.id = a.negocio_id JOIN usuarios u ON u.id = a.usuario_id
       WHERE a.horas IS NOT NULL AND a.data >= ? AND a.data <= ? AND ${f.sql} AND (? OR a.usuario_id = ?)
       ORDER BY a.data DESC, a.id DESC`,
    ).all(de, ate, ...f.params, ehAdmin(req.usuario) ? 1 : 0, req.usuario.id));
  });

  r.get('/resumo', (req, res) => {
    const { db, hoje: hojeFn } = req.app.locals;
    const hoje = hojeFn();
    const de = req.query.de ?? kpi.somaDias(hoje, -30);
    const ate = req.query.ate ?? hoje;
    const erros = {};
    if (!dataValida(de)) erros.de = 'data inválida';
    if (!dataValida(ate)) erros.ate = 'data inválida';
    if (!erros.de && !erros.ate && de > ate) erros.de = 'de deve ser ≤ ate';
    const filtroId = (k) => (req.query[k] === undefined ? null : idDe(req.query[k]));
    const fNeg = filtroId('negocio');
    const fUsu = filtroId('usuario');
    if (fNeg === -1) erros.negocio = 'id inválido';
    if (fUsu === -1) erros.usuario = 'id inválido';
    if (Object.keys(erros).length) return res.status(400).json({ erros });

    const f = filtroNegocios(req.usuario, 'n');
    let negocios = db.prepare(
      `SELECT n.id, n.titulo, n.etapa, n.prazo, n.horas_estimadas, c.nome AS cliente_nome
       FROM negocios n JOIN clientes c ON c.id = n.cliente_id
       WHERE n.quadro = 'obra' AND n.arquivado_em IS NULL AND ${f.sql} ORDER BY n.id`,
    ).all(...f.params);
    if (fNeg !== null) negocios = negocios.filter((n) => n.id === fNeg);
    const aps = new Map(negocios.map((n) => [n.id, []]));
    const todas = negocios.length ? db.prepare(
      `SELECT a.negocio_id, a.usuario_id, a.data, a.horas, u.nome FROM apontamentos a JOIN usuarios u ON u.id = a.usuario_id
       WHERE a.horas IS NOT NULL AND a.negocio_id IN (${negocios.map(() => '?').join(',')}) ORDER BY a.data, a.id`,
    ).all(...negocios.map((n) => n.id)) : [];
    for (const a of todas) aps.get(a.negocio_id).push(a);
    if (fUsu !== null) negocios = negocios.filter((n) => aps.get(n.id).some((a) => a.usuario_id === fUsu));

    const noPeriodo = (a) => a.data >= de && a.data <= ate && (fUsu === null || a.usuario_id === fUsu);
    const projetos = negocios.map((n) => {
      const lista = aps.get(n.id);
      const concluido = n.etapa === 'concluido';
      const est = n.horas_estimadas > 0 ? n.horas_estimadas : null;
      const realizado = soma(lista.map((a) => a.horas));
      const rit = kpi.ritmo(lista, hoje);
      const termino = concluido ? null : kpi.terminoProjetado(realizado, est, rit, hoje);
      const porDia = new Map();
      for (const a of lista) porDia.set(a.data, (porDia.get(a.data) ?? 0) + a.horas);
      let acc = 0;
      const serie = [...porDia].map(([data, h]) => ({ data, acumulado: r2((acc += h)) }));
      return {
        id: n.id, titulo: n.titulo, cliente_nome: n.cliente_nome, etapa: n.etapa, estimado: est,
        realizado: r2(realizado), restante: est === null ? null : r2(Math.max(0, est - realizado)),
        avanco: kpi.avanco(realizado, est, concluido), ritmo: r2(rit), termino, prazo: n.prazo,
        status: kpi.status({ concluido, prazo: n.prazo, termino, hoje }), serie, _real: realizado,
      };
    });

    const doPeriodo = todas.filter((a) => negocios.some((n) => n.id === a.negocio_id) && noPeriodo(a));
    const pessoas = new Map();
    for (const a of doPeriodo) {
      const p = pessoas.get(a.usuario_id) ?? { usuario_id: a.usuario_id, nome: a.nome, horas: 0 };
      p.horas += a.horas;
      pessoas.set(a.usuario_id, p);
    }
    const ativos = projetos.filter((p) => p.status !== 'concluido');
    const comEst = ativos.filter((p) => p.estimado !== null);
    const somaEst = soma(comEst.map((p) => p.estimado));
    const out = {
      kpis: {
        horas_periodo: r2(soma(doPeriodo.map((a) => a.horas))),
        pct_estimado_consumido: somaEst > 0 ? Math.round((100 * soma(comEst.map((p) => p._real))) / somaEst) : null,
        acima_estimado: comEst.filter((p) => p._real > p.estimado).length,
        em_risco: projetos.filter((p) => p.status === 'em_risco').length,
      },
      projetos: projetos.map(({ _real, ...p }) => p),
      por_pessoa: [...pessoas.values()].map((p) => ({ ...p, horas: r2(p.horas) })).sort((a, b) => b.horas - a.horas),
    };
    res.json(out);
  });

  return r;
}

module.exports = rotasHoras;
