import { api, sessao } from './api.js';
import { aviso } from './ui.js';
import { renderVendas, renderObra } from './kanban.js';
import { renderClientes } from './clientes.js';
import { renderHoje } from './hoje.js';
import { renderHoras } from './horas.js';
import { renderUsuarios } from './usuarios.js';

const TELAS = {
  vendas: renderVendas, obra: renderObra, clientes: renderClientes,
  hoje: renderHoje, horas: renderHoras, usuarios: renderUsuarios,
};
const conteudo = document.getElementById('conteudo');

function rotaAtual() {
  const [, tela = '', param] = location.hash.split('/');
  return { tela, param: param ? decodeURIComponent(param) : undefined };
}

async function rotear() {
  const { tela, param } = rotaAtual();
  const ehAdmin = sessao.usuario.perfil === 'admin';
  if (!TELAS[tela] || (tela === 'usuarios' && !ehAdmin)) { location.replace('#/vendas'); return; }
  for (const a of document.querySelectorAll('.lateral a')) {
    if (a.dataset.rota === tela) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  document.querySelector('.topo__busca').hidden = !(tela === 'vendas' || tela === 'obra');
  try {
    await TELAS[tela](conteudo, param);
  } catch (e) {
    aviso(e.message || 'Erro ao carregar a tela');
  }
}

async function iniciar() {
  sessao.usuario = await api('GET', '/api/sessao');
  document.getElementById('usuario-nome').textContent = sessao.usuario.nome;
  document.querySelector('[data-so-admin]').hidden = sessao.usuario.perfil !== 'admin';

  document.getElementById('sair').addEventListener('click', async () => {
    try { await api('DELETE', '/api/sessao'); } finally { location.href = '/login.html'; }
  });

  let espera;
  document.getElementById('busca').addEventListener('input', () => {
    clearTimeout(espera);
    espera = setTimeout(rotear, 250);
  });
  window.addEventListener('hashchange', rotear);
  // Painel do negócio avisa quando algo mudou: recarrega a tela atual.
  window.addEventListener('negocio-alterado', rotear);
  await rotear();
}

iniciar();
