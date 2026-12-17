// Filtros por perfil. Admin vê tudo; instalador só negócios em que é responsável ou participante.
// Instalador recebe null (-> 404) para o que não é dele.
function filtroNegocios(usuario, alias = 'n') {
  if (usuario.perfil === 'admin') return { sql: '1=1', params: [] };
  return { sql: `(${alias}.responsavel_id = ? OR ${alias}.participante_id = ?)`, params: [usuario.id, usuario.id] };
}

function podeVerNegocio(db, usuario, negocioId) {
  const f = filtroNegocios(usuario);
  return db.prepare(`SELECT n.* FROM negocios n WHERE n.id = ? AND ${f.sql}`).get(negocioId, ...f.params) ?? null;
}

function podeVerCliente(db, usuario, clienteId) {
  const c = db.prepare('SELECT * FROM clientes WHERE id = ?').get(clienteId) ?? null;
  if (!c || usuario.perfil === 'admin') return c;
  const f = filtroNegocios(usuario);
  const tem = db.prepare(`SELECT 1 FROM negocios n WHERE n.cliente_id = ? AND ${f.sql} LIMIT 1`).get(clienteId, ...f.params);
  return tem ? c : null;
}

module.exports = { filtroNegocios, podeVerNegocio, podeVerCliente };
