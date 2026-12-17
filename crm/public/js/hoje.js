import { api } from './api.js';
import { el, aviso, dataBR } from './ui.js';
import { botaoWhatsApp } from './clientes.js';
import { abrirPainelNegocio } from './painel-negocio.js';

export async function renderHoje(alvo) {
  const { atrasadas, hoje } = await api('GET', '/api/hoje');
  const secao = (titulo, itens, classe) => el('section', { class: `hoje__secao ${classe}`, 'aria-label': titulo },
    el('h2', { class: 'hoje__titulo' }, titulo, el('span', { class: 'hoje__conta', text: String(itens.length) })),
    itens.length ? el('ul', { class: 'hoje__lista' }, itens.map(item)) : el('p', { class: 'vazio', text: 'Nada aqui.' }));

  function item(a) {
    const li = el('li', { class: 'hoje__item' },
      el('div', { class: 'hoje__corpo' },
        el('p', { class: 'hoje__texto', text: a.texto }),
        el('p', { class: 'hoje__meta' },
          el('strong', { text: a.cliente_nome || '' }), ' · ',
          a.negocio_id ? el('button', { type: 'button', class: 'link', text: a.negocio_titulo, onclick: () => abrirPainelNegocio(a.negocio_id) }) : null,
          a.negocio_id ? ' · ' : null, dataBR(a.vencimento))),
      el('div', { class: 'hoje__acoes' }, botaoWhatsApp(a.cliente_telefone),
        el('button', {
          type: 'button', class: 'botao botao--primario botao--peq', text: 'Feito',
          onclick: async (ev) => {
            const botao = ev.currentTarget;
            botao.disabled = true;
            try { await api('PATCH', `/api/atividades/${a.id}`, { concluida: true }); li.remove(); await vazioSeFim(); } catch (e) { botao.disabled = false; aviso(e.message); }
          },
        })));
    return li;
  }
  const vazioSeFim = async () => {
    if (!alvo.querySelector('.hoje__item')) return renderHoje(alvo); // tudo feito: mostra o estado vazio
    for (const s of alvo.querySelectorAll('.hoje__secao')) {
      const ul = s.querySelector('.hoje__lista');
      s.querySelector('.hoje__conta').textContent = String(ul.children.length);
      if (!ul.children.length) ul.replaceWith(el('p', { class: 'vazio', text: 'Nada aqui.' }));
    }
  };

  alvo.replaceChildren(el('div', { class: 'hoje' },
    el('h1', { class: 'barra__titulo', text: 'Hoje' }),
    atrasadas.length + hoje.length === 0 ? el('p', { class: 'vazio vazio--caixa', text: 'Nada para fazer hoje. Tudo em dia!' }) : null,
    atrasadas.length + hoje.length === 0 ? null : [secao('Atrasadas', atrasadas, 'hoje__secao--atrasadas'), secao('Hoje', hoje, 'hoje__secao--hoje')]));
}
