// Usuário logado (preenchido por app.js antes de qualquer tela).
export const sessao = { usuario: null };

// Chamada à API. 401 -> tela de login; 400 -> lança {erros}; outros erros -> Error(mensagem).
export async function api(metodo, caminho, corpo) {
  const opcoes = { method: metodo, credentials: 'same-origin', headers: {} };
  if (corpo !== undefined) {
    opcoes.headers['Content-Type'] = 'application/json';
    opcoes.body = JSON.stringify(corpo);
  }
  const r = await fetch(caminho, opcoes);
  if (r.status === 401) {
    location.href = '/login.html';
    throw new Error('Sessão encerrada');
  }
  const dados = r.status === 204 ? null : await r.json().catch(() => null);
  if (r.status === 400) throw { erros: (dados && dados.erros) || {} };
  if (!r.ok) throw new Error((dados && dados.erro) || `Erro ${r.status}`);
  return dados;
}

// Texto de um erro vindo de api(), para mostrar ao usuário.
export function mensagemErro(e) {
  if (e && e.erros) {
    const msgs = Object.entries(e.erros).map(([k, v]) => (k === '_' ? v : `${k.replace(/_id$/, '').replace(/_/g, ' ')}: ${v}`));
    return msgs.join('; ') || 'Dados inválidos';
  }
  return (e && e.message) || 'Erro inesperado';
}
