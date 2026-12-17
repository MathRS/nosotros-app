import { api, sessao } from './api.js';
import { el, aviso, dataBR, campoForm, mostrarErros, dialogo } from './ui.js';
import { NOMES_ETAPA } from './etapas.js';
import { abrirPainelNegocio } from './painel-negocio.js';

const ehAdmin = () => sessao.usuario.perfil === 'admin';

// wa.me/55<telefone>; sem acrescentar 55 se o número já o tem (12–13 dígitos).
export function linkWhatsApp(telefone) {
  const d = String(telefone || '').replace(/\D/g, '');
  if (!d) return null;
  return `https://wa.me/${/^55\d{10,11}$/.test(d) ? d : `55${d}`}`;
}
export const botaoWhatsApp = (telefone) => {
  const href = linkWhatsApp(telefone);
  return href ? el('a', { class: 'botao botao--leve botao--peq', href, target: '_blank', rel: 'noopener noreferrer', text: 'WhatsApp' }) : null;
};

export async function renderClientes(alvo, id) {
  if (id) return ficha(alvo, id);
  const campo = el('input', { type: 'search', id: 'busca-clientes', placeholder: 'Buscar por nome ou telefone', autocomplete: 'off' });
  const lista = el('div', { class: 'tabela-rolagem' });
  const barra = el('div', { class: 'barra' },
    el('h1', { class: 'barra__titulo', text: 'Clientes' }),
    el('label', { class: 'barra__filtro' }, el('span', { class: 'sr', text: 'Buscar clientes' }), campo),
    ehAdmin() ? el('button', { type: 'button', class: 'botao botao--primario barra__novo', text: 'Novo cliente', onclick: () => novoCliente() }) : null);
  alvo.replaceChildren(barra, lista);

  const carregar = async () => {
    const q = campo.value.trim();
    const clientes = await api('GET', `/api/clientes${q ? `?busca=${encodeURIComponent(q)}` : ''}`);
    lista.replaceChildren(clientes.length
      ? el('table', { class: 'tabela' },
        el('thead', {}, el('tr', {}, ['Nome', 'Telefone', 'E-mail', 'Endereço'].map((t) => el('th', { scope: 'col', text: t })))),
        el('tbody', {}, clientes.map((c) => el('tr', {},
          el('td', {}, el('a', { class: 'link', href: `#/clientes/${c.id}`, text: c.nome })),
          el('td', { text: c.telefone || '' }), el('td', { text: c.email || '' }), el('td', { text: c.endereco || '' })))))
      : el('p', { class: 'vazio vazio--caixa', text: q ? 'Nenhum cliente encontrado.' : 'Nenhum cliente ainda.' }));
  };
  let espera;
  campo.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(() => carregar().catch((e) => aviso(e.message)), 250); });
  await carregar();
}

function formCliente(c, editavel) {
  const erros = {};
  const geral = el('p', { class: 'erro-form', role: 'alert' });
  const f = (rot, nome, extra = {}, largo) => campoForm(erros, rot, nome, el('input', { name: nome, value: c[nome] || '', disabled: !editavel, ...extra }), largo);
  const form = el('form', { class: 'grade-form', novalidate: true },
    f('Nome', 'nome', { required: true, maxlength: '120' }, true),
    f('Telefone', 'telefone', { type: 'tel', inputmode: 'tel', placeholder: '(11) 98888-7777' }),
    f('E-mail', 'email', { type: 'email' }),
    f('Endereço', 'endereco', { maxlength: '300' }, true),
    campoForm(erros, 'Observações', 'observacoes', el('textarea', { name: 'observacoes', rows: '3', maxlength: '2000', value: c.observacoes || '', disabled: !editavel }), true),
    geral);
  return { form, erros, geral };
}
const valoresDe = (form) => Object.fromEntries(['nome', 'telefone', 'email', 'endereco', 'observacoes'].map((k) => [k, form.elements[k].value.trim()]));

function novoCliente() {
  const { form, erros, geral } = formCliente({}, true);
  form.classList.add('dialogo__grade');
  return dialogo('Novo cliente', form, {
    confirmar: 'Criar',
    aoConfirmar: async () => {
      try {
        const corpo = valoresDe(form);
        for (const k of Object.keys(corpo)) if (corpo[k] === '') delete corpo[k];
        const c = await api('POST', '/api/clientes', corpo);
        location.hash = `#/clientes/${c.id}`;
        return c;
      } catch (e) { mostrarErros(erros, geral, e); return null; }
    },
  });
}

async function ficha(alvo, id) {
  const c = await api('GET', `/api/clientes/${encodeURIComponent(id)}`);
  const admin = ehAdmin();
  const { form, erros, geral } = formCliente(c, admin);
  if (admin) {
    form.append(el('div', { class: 'campo--largo' }, el('button', { type: 'submit', class: 'botao botao--primario', text: 'Salvar alterações' })));
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        // Vazio vira null para limpar o campo no servidor.
        const corpo = Object.fromEntries(Object.entries(valoresDe(form)).map(([k, v]) => [k, v === '' && k !== 'nome' ? null : v]));
        await api('PATCH', `/api/clientes/${c.id}`, corpo);
        aviso('Cliente salvo', 'ok');
        await ficha(alvo, id);
      } catch (e) { mostrarErros(erros, geral, e); }
    });
  }

  const apagar = admin ? el('button', {
    type: 'button', class: 'botao botao--leve', text: 'Excluir cliente',
    onclick: async () => {
      if (!confirm(`Excluir o cliente “${c.nome}”?`)) return;
      try { await api('DELETE', `/api/clientes/${c.id}`); location.hash = '#/clientes'; } catch (e) { aviso(e.message); }
    },
  }) : null;

  const negocios = el('ul', { class: 'lista-simples' }, c.negocios.map((n) => el('li', { class: 'linha-negocio' },
    el('button', { type: 'button', class: 'link', text: n.titulo, onclick: () => abrirPainelNegocio(n.id) }),
    el('span', { class: 'etiqueta', text: `${n.quadro === 'vendas' ? 'Vendas' : 'Obra'} · ${NOMES_ETAPA[n.etapa]}` }),
    n.arquivado_em ? el('span', { class: 'selo selo--neutro', text: 'Arquivado' }) : null,
    n.arquivado_em && (admin || n.responsavel_id === sessao.usuario.id) ? el('button', {
      type: 'button', class: 'botao botao--leve botao--peq', text: 'Desarquivar',
      onclick: async () => {
        try { await api('POST', `/api/negocios/${n.id}/desarquivar`); aviso('Negócio desarquivado', 'ok'); await ficha(alvo, id); } catch (e) { aviso(e.message); }
      },
    }) : null)));

  const nota = el('textarea', { name: 'texto', rows: '2', maxlength: '2000', required: true, 'aria-label': 'Nova anotação', placeholder: 'Nova anotação' });
  const erroNota = el('p', { class: 'erro-form', role: 'alert' });
  const formNota = el('form', { class: 'nova-nota' }, nota, erroNota, el('button', { type: 'submit', class: 'botao botao--primario', text: 'Adicionar anotação' }));
  formNota.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      await api('POST', '/api/atividades', { cliente_id: c.id, tipo: 'nota', texto: nota.value.trim() });
      await ficha(alvo, id);
    } catch (e) { erroNota.textContent = e.erros ? Object.values(e.erros).join('; ') : e.message; }
  });
  const rotulo = { nota: 'Nota', followup: 'Follow-up', manutencao: 'Manutenção' };
  const atividades = el('ul', { class: 'atividades' }, c.atividades.map((a) => el('li', { class: `atividade${a.automatica ? ' atividade--auto' : ''}` },
    el('div', { class: 'atividade__meta' },
      el('span', { class: 'atividade__tipo', text: rotulo[a.tipo] || a.tipo }), el('span', { text: dataBR(a.criado_em) }),
      a.vencimento ? el('span', { text: `vence ${dataBR(a.vencimento)}${a.concluida ? ' (feito)' : ''}` }) : null),
    el('p', { class: 'atividade__texto', text: a.texto }))));

  alvo.replaceChildren(el('div', { class: 'ficha' },
    el('a', { class: 'link', href: '#/clientes', text: '← Clientes' }),
    el('div', { class: 'barra' }, el('h1', { class: 'barra__titulo', text: c.nome }), botaoWhatsApp(c.telefone), apagar),
    el('section', { class: 'painel__secao' }, el('h2', { class: 'painel__subtitulo', text: 'Dados' }), form),
    el('section', { class: 'painel__secao' }, el('h2', { class: 'painel__subtitulo', text: 'Negócios' }),
      c.negocios.length ? negocios : el('p', { class: 'vazio', text: 'Nenhum negócio.' })),
    el('section', { class: 'painel__secao' }, el('h2', { class: 'painel__subtitulo', text: 'Anotações' }), formNota,
      c.atividades.length ? atividades : el('p', { class: 'vazio', text: 'Sem anotações.' }))));
}
