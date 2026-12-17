import { api, sessao, mensagemErro } from './api.js';
import { el, reais, centavosDe, hojeLocal, dataBR, diasEntre, avatar, aviso, dialogo } from './ui.js';
import { QUADROS, NOMES_ETAPA, corEtapa } from './etapas.js';
import { abrirPainelNegocio, escolherEtapa, moverNegocio } from './painel-negocio.js';

// Preferências da sessão, compartilhadas entre os dois quadros.
const estado = { modo: 'kanban', responsavel: '', arquivados: false };
const TITULOS = { vendas: 'Vendas', obra: 'Obra' };
const SEM_MAIS = ['andon', 'fechado']; // Andon exige motivo; Fechado em Vendas já passa para Obra

export const renderVendas = (alvo) => renderQuadro(alvo, 'vendas');
export const renderObra = (alvo) => renderQuadro(alvo, 'obra');

const ehAdmin = () => sessao.usuario.perfil === 'admin';

export function seloPrazo(prazo) {
  if (!prazo) return el('span', { class: 'selo selo--neutro', text: 'Sem prazo' });
  const d = diasEntre(hojeLocal(), prazo);
  const titulo = `Prazo: ${dataBR(prazo)}`;
  if (d < 0) return el('span', { class: 'selo selo--vencido', title: titulo, text: `-${-d} ${d === -1 ? 'dia' : 'dias'}` });
  if (d <= 1) return el('span', { class: 'selo selo--proximo', title: titulo, text: d === 0 ? 'Hoje' : 'Amanhã' });
  return el('span', { class: 'selo selo--neutro', title: titulo, text: dataBR(prazo).slice(0, 5) });
}

const etiquetasDe = (n) => { try { return JSON.parse(n.etiquetas || '[]'); } catch { return []; } };

async function escolherEMover(n) {
  const etapa = await escolherEtapa(n);
  if (etapa) await moverNegocio(n, etapa);
}

function cartao(n) {
  const parado = n.dias_parado > 7 && n.etapa !== 'andon' && n.etapa !== 'concluido';
  const pessoas = [
    n.responsavel_nome ? avatar(n.responsavel_nome, 'Responsável') : null,
    n.participante_nome ? avatar(n.participante_nome, 'Participante') : null,
  ];
  const c = el('article', { class: `cartao${parado ? ' cartao--parado' : ''}`, draggable: 'true' },
    el('h3', { class: 'cartao__titulo' },
      el('button', { type: 'button', class: 'cartao__abrir', text: n.titulo, onclick: () => abrirPainelNegocio(n.id) })),
    el('p', { class: 'cartao__cliente', text: n.cliente_nome }),
    n.etapa === 'andon' && n.motivo_andon ? el('p', { class: 'cartao__andon', text: n.motivo_andon }) : null,
    parado ? el('p', { class: 'cartao__parado', text: `Parado há ${n.dias_parado} dias` }) : null,
    el('div', { class: 'cartao__selos' }, seloPrazo(n.prazo), etiquetasDe(n).map((t) => el('span', { class: 'etiqueta', text: `#${t}` }))),
    el('div', { class: 'cartao__rodape' },
      el('div', { class: 'cartao__pessoas' }, pessoas),
      n.comentarios ? el('span', { class: 'cartao__comentarios', title: `${n.comentarios} comentário(s)`, text: String(n.comentarios) }) : null,
      el('button', {
        type: 'button', class: 'cartao__mover', title: 'Mover para…', 'aria-label': `Mover “${n.titulo}” para…`,
        text: '⋯', onclick: () => escolherEMover(n),
      })));
  // Clique no corpo do card também abre (os botões têm ação própria).
  c.addEventListener('click', (e) => { if (!e.target.closest('button')) abrirPainelNegocio(n.id); });
  c.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', String(n.id));
    e.dataTransfer.effectAllowed = 'move';
    c.classList.add('cartao--arrastando');
  });
  c.addEventListener('dragend', () => c.classList.remove('cartao--arrastando'));
  return c;
}

function coluna(quadro, etapa, negocios, porId, usuarios) {
  const nome = NOMES_ETAPA[etapa];
  const soma = negocios.reduce((s, n) => s + (n.valor_centavos || 0), 0);
  const corpo = el('div', { class: 'coluna__corpo' },
    negocios.length ? negocios.map(cartao) : el('p', { class: 'coluna__vazia', text: 'Arraste um card para cá' }));
  const col = el('section', { class: 'coluna', 'aria-label': `${nome}, ${negocios.length} negócio(s)` },
    el('header', { class: `coluna__cabeca ${corEtapa(etapa)}` },
      el('h2', { class: 'coluna__nome', text: nome }),
      el('span', { class: 'coluna__contagem', text: String(negocios.length) })),
    el('div', { class: 'coluna__info' },
      el('span', { class: 'coluna__soma', text: reais(soma) }),
      ehAdmin() && !SEM_MAIS.includes(etapa)
        ? el('button', { type: 'button', class: 'coluna__mais', 'aria-label': `Novo negócio em ${nome}`, title: 'Novo negócio', text: '+', onclick: () => novoNegocio(quadro, etapa, usuarios) })
        : null),
    corpo);
  col.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; col.classList.add('coluna--alvo'); });
  col.addEventListener('dragleave', (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove('coluna--alvo'); });
  col.addEventListener('drop', (e) => {
    e.preventDefault();
    col.classList.remove('coluna--alvo');
    const n = porId.get(Number(e.dataTransfer.getData('text/plain')));
    if (n) moverNegocio(n, etapa);
  });
  return col;
}

function tabela(negocios) {
  if (!negocios.length) return el('p', { class: 'vazio', text: estado.arquivados ? 'Nenhum negócio arquivado.' : 'Nenhum negócio encontrado.' });
  const th = (t) => el('th', { scope: 'col', text: t });
  return el('div', { class: 'tabela-rolagem' }, el('table', { class: 'tabela' },
    el('thead', {}, el('tr', {}, ['Título', 'Cliente', 'Etapa', 'Prazo', 'Valor', 'Responsável', estado.arquivados ? 'Motivo do arquivo' : ''].map(th))),
    el('tbody', {}, negocios.map((n) => el('tr', {},
      el('td', {}, el('button', { type: 'button', class: 'link', text: n.titulo, onclick: () => abrirPainelNegocio(n.id) })),
      el('td', { text: n.cliente_nome }),
      el('td', {}, el('span', { class: `ponto ${corEtapa(n.etapa)}`, 'aria-hidden': 'true' }), NOMES_ETAPA[n.etapa]),
      el('td', {}, seloPrazo(n.prazo)),
      el('td', { class: 'num', text: reais(n.valor_centavos) }),
      el('td', { text: n.responsavel_nome || '—' }),
      el('td', {}, estado.arquivados
        ? (n.motivo_arquivo || '')
        : el('button', { type: 'button', class: 'botao botao--leve botao--peq', text: 'Mover para…', onclick: () => escolherEMover(n) })))))));
}

async function novoNegocio(quadro, etapa, usuarios) {
  const clientes = await api('GET', '/api/clientes');
  if (!clientes.length) {
    aviso('Cadastre um cliente antes de criar um negócio.');
    location.hash = '#/clientes';
    return;
  }
  const ativos = usuarios.filter((u) => u.ativo);
  const corpo = el('div', { class: 'grade-form' },
    el('label', { class: 'campo campo--largo' }, el('span', { text: 'Título' }), el('input', { name: 'titulo', required: true, maxlength: '120' })),
    el('label', { class: 'campo campo--largo' }, el('span', { text: 'Cliente' }),
      el('select', { name: 'cliente_id', required: true }, el('option', { value: '', text: 'Escolha o cliente' }),
        clientes.map((c) => el('option', { value: String(c.id), text: c.nome })))),
    el('label', { class: 'campo' }, el('span', { text: 'Valor (R$)' }), el('input', { name: 'valor', inputmode: 'decimal', placeholder: '1.500,00' })),
    el('label', { class: 'campo' }, el('span', { text: 'Prazo' }), el('input', { name: 'prazo', type: 'date' })),
    el('label', { class: 'campo campo--largo' }, el('span', { text: 'Responsável' }),
      el('select', { name: 'responsavel_id' }, el('option', { value: '', text: 'Ninguém' }),
        ativos.map((u) => el('option', { value: String(u.id), text: u.nome })))));
  const criado = await dialogo(`Novo negócio em ${NOMES_ETAPA[etapa]}`, corpo, {
    confirmar: 'Criar negócio',
    aoConfirmar: async (f) => {
      const valor = centavosDe(f.valor.value);
      if (valor === null) throw new Error('Valor inválido. Use o formato 1.500,00.');
      const dados = { titulo: f.titulo.value, cliente_id: Number(f.cliente_id.value), valor_centavos: valor, quadro, etapa };
      if (f.prazo.value) dados.prazo = f.prazo.value;
      if (f.responsavel_id.value) dados.responsavel_id = Number(f.responsavel_id.value);
      try { return await api('POST', '/api/negocios', dados); } catch (e) { throw new Error(mensagemErro(e)); }
    },
  });
  if (criado) {
    aviso('Negócio criado', 'ok');
    window.dispatchEvent(new CustomEvent('negocio-alterado'));
  }
}

async function renderQuadro(alvo, quadro) {
  const params = new URLSearchParams({ quadro });
  if (estado.responsavel) params.set('responsavel', estado.responsavel);
  const busca = document.getElementById('busca').value.trim();
  if (busca) params.set('busca', busca);
  if (estado.arquivados) params.set('arquivados', '1');
  const [todos, usuarios] = await Promise.all([api('GET', `/api/negocios?${params}`), api('GET', '/api/usuarios')]);
  const negocios = estado.arquivados ? todos.filter((n) => n.arquivado_em) : todos;
  const porId = new Map(negocios.map((n) => [n.id, n]));

  const aba = (modo, texto) => el('button', {
    type: 'button', class: 'abas__item', 'aria-pressed': String(estado.modo === modo), text: texto,
    onclick: () => { estado.modo = modo; renderQuadro(alvo, quadro); },
  });
  const barra = el('div', { class: 'barra' },
    el('h1', { class: 'barra__titulo', text: TITULOS[quadro] }),
    estado.arquivados ? null : el('div', { class: 'abas', role: 'group', 'aria-label': 'Visualização' }, aba('kanban', 'Kanban'), aba('lista', 'Lista')),
    el('label', { class: 'barra__filtro' }, el('span', { text: 'Responsável' }),
      el('select', {
        value: estado.responsavel,
        onchange: (e) => { estado.responsavel = e.target.value; renderQuadro(alvo, quadro); },
      }, el('option', { value: '', text: 'Todos' }), usuarios.map((u) => el('option', { value: String(u.id), text: u.nome })))),
    el('label', { class: 'barra__check' },
      el('input', { type: 'checkbox', checked: estado.arquivados, onchange: (e) => { estado.arquivados = e.target.checked; renderQuadro(alvo, quadro); } }),
      el('span', { text: 'Arquivados' })),
    ehAdmin() ? el('button', { type: 'button', class: 'botao botao--primario barra__novo', text: 'Novo negócio', onclick: () => novoNegocio(quadro, quadro === 'vendas' ? 'contato' : 'preparacao', usuarios) }) : null);

  let corpo;
  if (estado.modo === 'lista' || estado.arquivados) {
    corpo = tabela(negocios);
  } else {
    corpo = el('div', { class: 'quadro__colunas' },
      QUADROS[quadro].map((etapa) => coluna(quadro, etapa, negocios.filter((n) => n.etapa === etapa), porId, usuarios)));
  }
  // Recarregar após mover não deve jogar a rolagem horizontal de volta ao início.
  const rolagem = alvo.querySelector('.quadro__colunas')?.scrollLeft ?? 0;
  alvo.replaceChildren(el('div', { class: 'quadro' }, barra, corpo));
  if (corpo.classList.contains('quadro__colunas')) corpo.scrollLeft = rolagem;
}
