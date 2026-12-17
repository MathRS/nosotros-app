import { api, sessao, mensagemErro } from './api.js';
import { el, reais, centavosDe, valorEditavel, dataBR, aviso, dialogo, pedirTexto } from './ui.js';
import { QUADROS, NOMES_ETAPA, DISPOSITIVOS, corEtapa } from './etapas.js';

const painel = () => document.getElementById('painel');
const TIPOS = { nota: 'Nota', followup: 'Follow-up', manutencao: 'Manutenção' };
let atualId = null;
let focoAntes = null;
let relogio = null;

const avisarMudanca = () => window.dispatchEvent(new CustomEvent('negocio-alterado'));
const dataHora = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const duracao = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const horasTxt = (h) => `${(Math.round((h || 0) * 10) / 10).toLocaleString('pt-BR')} h`;

// Diálogo com as etapas do quadro do negócio; resolve com a chave escolhida ou null.
export function escolherEtapa(n) {
  let escolha = null;
  const lista = el('div', { class: 'lista-etapas' }, QUADROS[n.quadro].map((e) => el('button', {
    type: 'submit', class: `botao-etapa ${corEtapa(e)}`, text: NOMES_ETAPA[e] + (e === n.etapa ? ' (atual)' : ''),
    disabled: e === n.etapa, onclick: () => { escolha = e; },
  })));
  return dialogo(`Mover “${n.titulo}” para…`, lista, { confirmar: null, aoConfirmar: () => escolha });
}

// Move pedindo o motivo quando o destino é o Andon. Devolve true se moveu.
export async function moverNegocio(n, etapa) {
  if (etapa === n.etapa) return false;
  let motivo;
  if (etapa === 'andon') {
    motivo = await pedirTexto('Mover para o Andon', 'Qual é o problema?', { confirmar: 'Mover para o Andon' });
    if (!motivo) return false;
  }
  try {
    await api('POST', `/api/negocios/${n.id}/mover`, motivo ? { etapa, motivo } : { etapa });
  } catch (e) { aviso(mensagemErro(e)); return false; }
  aviso(n.quadro === 'vendas' && etapa === 'fechado' ? 'Negócio fechado: agora está em Obra, Preparação' : `Movido para ${NOMES_ETAPA[etapa]}`, 'ok');
  avisarMudanca();
  return true;
}

export async function abrirPainelNegocio(id) {
  const novo = atualId === null;
  if (novo) focoAntes = document.activeElement;
  atualId = id;
  const ok = await carregar();
  if (!ok) return;
  painel().hidden = false;
  document.body.classList.add('com-painel');
  if (novo) painel().querySelector('.painel__fechar').focus();
}

export function fecharPainel() {
  clearInterval(relogio);
  atualId = null;
  painel().hidden = true;
  painel().replaceChildren();
  document.body.classList.remove('com-painel');
  if (focoAntes && document.contains(focoAntes)) focoAntes.focus();
  focoAntes = null;
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && atualId !== null && !document.querySelector('dialog[open]')) fecharPainel();
});
window.addEventListener('negocio-alterado', () => { if (atualId !== null) carregar(); });

async function carregar() {
  const id = atualId;
  let n, usuarios, ativo, cliente;
  try {
    [n, usuarios, ativo] = await Promise.all([api('GET', `/api/negocios/${id}`), api('GET', '/api/usuarios'), api('GET', '/api/horas/ativo')]);
    cliente = await api('GET', `/api/clientes/${n.cliente_id}`);
  } catch (e) {
    aviso(mensagemErro(e));
    fecharPainel();
    return false;
  }
  if (id !== atualId) return false; // outro painel foi aberto enquanto carregava
  clearInterval(relogio);
  const rolagem = painel().scrollTop;
  painel().replaceChildren(montar(n, usuarios, ativo, cliente));
  painel().scrollTop = rolagem;
  return true;
}

function montar(n, usuarios, ativo, cliente) {
  const u = sessao.usuario;
  const admin = u.perfil === 'admin';
  const podeArquivar = admin || n.responsavel_id === u.id;
  const nomeDe = (uid) => usuarios.find((x) => x.id === uid)?.nome || '';

  const cabeca = el('header', { class: 'painel__cabeca' },
    el('div', {},
      el('span', { class: `etapa-selo ${corEtapa(n.etapa)}`, text: `${n.quadro === 'vendas' ? 'Vendas' : 'Obra'}: ${NOMES_ETAPA[n.etapa]}` }),
      el('h2', { class: 'painel__titulo', text: n.titulo }),
      el('a', { class: 'painel__cliente', href: `#/clientes/${n.cliente_id}`, text: cliente.nome, onclick: fecharPainel })),
    el('button', { type: 'button', class: 'painel__fechar', 'aria-label': 'Fechar painel', text: '×', onclick: fecharPainel }));

  const faixas = [];
  if (n.arquivado_em) {
    faixas.push(el('div', { class: 'faixa faixa--cinza' },
      el('p', {}, el('strong', { text: `Arquivado em ${dataBR(n.arquivado_em)}. ` }), n.motivo_arquivo || ''),
      podeArquivar ? el('button', { type: 'button', class: 'botao botao--leve', text: 'Desarquivar', onclick: () => acao(`/api/negocios/${n.id}/desarquivar`, {}, 'Negócio desarquivado') }) : null));
  } else if (n.etapa === 'andon') {
    faixas.push(el('div', { class: 'faixa faixa--andon' },
      el('p', {}, el('strong', { text: 'Andon: ' }), n.motivo_andon || ''),
      n.etapa_antes_andon ? el('button', {
        type: 'button', class: 'botao botao--branco', text: `Resolver Andon (volta para ${NOMES_ETAPA[n.etapa_antes_andon]})`,
        onclick: () => acao(`/api/negocios/${n.id}/resolver-andon`, {}, 'Andon resolvido'),
      }) : null));
  }

  const acoes = el('div', { class: 'painel__acoes' },
    n.arquivado_em ? null : el('button', {
      type: 'button', class: 'botao botao--leve', text: 'Mover para…',
      onclick: async () => { const e = await escolherEtapa(n); if (e) moverNegocio(n, e); },
    }),
    !n.arquivado_em && podeArquivar ? el('button', {
      type: 'button', class: 'botao botao--leve', text: 'Arquivar',
      onclick: async () => {
        const motivo = await pedirTexto('Arquivar negócio', 'Motivo do arquivamento', { confirmar: 'Arquivar' });
        if (motivo) acao(`/api/negocios/${n.id}/arquivar`, { motivo }, 'Negócio arquivado');
      },
    }) : null);

  return el('div', { class: 'painel__interno' }, cabeca, faixas, acoes,
    cronometro(n, ativo), formulario(n, usuarios, admin), atividades(n, nomeDe));
}

async function acao(caminho, corpo, ok) {
  try {
    await api('POST', caminho, corpo);
    aviso(ok, 'ok');
    avisarMudanca();
  } catch (e) { aviso(mensagemErro(e)); }
}

function parar(ativo) {
  const h = (Date.now() - Date.parse(ativo.inicio)) / 3600000;
  if (h > 12 && !confirm(`O cronômetro está ligado há ${horasTxt(h)}. Parar e lançar tudo isso? Se foi esquecimento, pare e corrija o lançamento na página Horas.`)) return;
  return acao('/api/horas/parar', {}, 'Cronômetro parado');
}

function cronometro(n, ativo) {
  const aqui = ativo && ativo.negocio_id === n.id;
  const tempo = el('span', { class: 'cronometro__tempo', 'aria-live': 'off' });
  if (aqui) {
    const tick = () => { tempo.textContent = duracao(Date.now() - Date.parse(ativo.inicio)); };
    tick();
    relogio = setInterval(tick, 1000);
  }
  const est = n.horas_estimadas;
  return el('section', { class: `cronometro${aqui ? ' cronometro--ativo' : ''}`, 'aria-label': 'Horas' },
    el('div', {},
      el('p', { class: 'cronometro__total', text: `${horasTxt(n.horas_realizadas)} lançadas${est ? ` de ${horasTxt(est)} estimadas` : ''}` }),
      ativo && !aqui ? el('p', { class: 'cronometro__dica', text: 'Seu cronômetro está ligado em outro negócio; iniciar aqui para o outro.' }) : null),
    aqui ? tempo : null,
    n.arquivado_em ? null : el('button', {
      type: 'button', class: `botao ${aqui ? 'botao--parar' : 'botao--primario'}`, text: aqui ? 'Parar' : 'Iniciar',
      onclick: () => (aqui ? parar(ativo)  : acao('/api/horas/iniciar', { negocio_id: n.id }, 'Cronômetro iniciado')),
    }));
}

function formulario(n, usuarios, admin) {
  const erros = {};
  const campo = (rotulo, nome, controle, largo) => {
    erros[nome] = el('span', { class: 'erro-campo', id: `erro-${nome}` });
    controle.setAttribute('aria-describedby', `erro-${nome}`);
    return el('label', { class: `campo${largo ? ' campo--largo' : ''}` }, el('span', { text: rotulo }), controle, erros[nome]);
  };
  const ativos = usuarios.filter((x) => x.ativo || x.id === n.responsavel_id || x.id === n.participante_id);
  const pessoa = (nome, atual) => el('select', { name: nome, disabled: !admin, value: atual ? String(atual) : '' },
    el('option', { value: '', text: 'Ninguém' }), ativos.map((x) => el('option', { value: String(x.id), text: x.nome })));
  const dispositivos = JSON.parse(n.dispositivos || '[]');
  const etiquetas = JSON.parse(n.etiquetas || '[]');
  const geral = el('p', { class: 'erro-form', role: 'alert' });

  const selResp = pessoa('responsavel_id', n.responsavel_id);
  const selPart = pessoa('participante_id', n.participante_id);

  const form = el('form', { class: 'painel__form grade-form', novalidate: true },
    campo('Título', 'titulo', el('input', { name: 'titulo', value: n.titulo, required: true, maxlength: '120' }), true),
    campo('Valor (R$)', 'valor_centavos', el('input', { name: 'valor', value: valorEditavel(n.valor_centavos), inputmode: 'decimal', disabled: !admin, title: admin ? null : `Valor: ${reais(n.valor_centavos)}` })),
    campo('Horas estimadas', 'horas_estimadas', el('input', { name: 'horas_estimadas', type: 'number', min: '0', step: '0.5', value: n.horas_estimadas ?? '' })),
    campo('Prazo', 'prazo', el('input', { name: 'prazo', type: 'date', value: n.prazo || '' })),
    campo('Instalação', 'data_instalacao', el('input', { name: 'data_instalacao', type: 'date', value: n.data_instalacao || '' })),
    campo('Responsável', 'responsavel_id', selResp),
    campo('Participante', 'participante_id', selPart),
    campo('Cômodos', 'comodos', el('textarea', { name: 'comodos', rows: '2', maxlength: '500', value: n.comodos || '' }), true),
    el('fieldset', { class: 'campo--largo dispositivos' },
      el('legend', { text: 'Dispositivos' }),
      Object.entries(DISPOSITIVOS).map(([k, nome]) => el('label', { class: 'check' },
        el('input', { type: 'checkbox', name: 'dispositivos', value: k, checked: dispositivos.includes(k) }), el('span', { text: nome })))),
    campo('Etiquetas (separe por espaço)', 'etiquetas', el('input', { name: 'etiquetas', value: etiquetas.map((t) => `#${t}`).join(' '), placeholder: '#imprevisto #material' }), true),
    geral,
    el('div', { class: 'campo--largo' }, el('button', { type: 'submit', class: 'botao botao--primario', text: 'Salvar alterações' })));

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    for (const e of Object.values(erros)) e.textContent = '';
    geral.textContent = '';
    const f = form.elements;
    const corpo = {
      titulo: f.titulo.value,
      prazo: f.prazo.value || null,
      data_instalacao: f.data_instalacao.value || null,
      horas_estimadas: f.horas_estimadas.value === '' ? null : Number(f.horas_estimadas.value),
      comodos: f.comodos.value,
      dispositivos: [...form.querySelectorAll('input[name=dispositivos]:checked')].map((c) => c.value),
      etiquetas: f.etiquetas.value.split(/[\s,]+/).map((t) => t.replace(/^#+/, '')).filter(Boolean),
    };
    if (admin) {
      const valor = centavosDe(f.valor.value);
      if (valor === null) { erros.valor_centavos.textContent = 'Use o formato 1.500,00'; return; }
      Object.assign(corpo, {
        valor_centavos: valor,
        responsavel_id: f.responsavel_id.value ? Number(f.responsavel_id.value) : null,
        participante_id: f.participante_id.value ? Number(f.participante_id.value) : null,
      });
    }
    try {
      await api('PATCH', `/api/negocios/${n.id}`, corpo);
      aviso('Alterações salvas', 'ok');
      avisarMudanca();
    } catch (e) {
      if (!e.erros) { geral.textContent = mensagemErro(e); return; }
      for (const [k, msg] of Object.entries(e.erros)) (erros[k] || geral).textContent = erros[k] ? msg : `${k === '_' ? '' : `${k}: `}${msg}`;
    }
  });
  return el('section', { class: 'painel__secao', 'aria-label': 'Dados do negócio' }, el('h3', { class: 'painel__subtitulo', text: 'Dados' }), form);
}

function atividades(n, nomeDe) {
  const vence = el('input', { name: 'vencimento', type: 'date' });
  const campoVence = el('label', { class: 'campo', hidden: true }, el('span', { text: 'Vencimento' }), vence);
  const tipo = el('select', { name: 'tipo', onchange: () => { campoVence.hidden = tipo.value === 'nota'; } },
    el('option', { value: 'nota', text: 'Nota' }), el('option', { value: 'followup', text: 'Follow-up' }));
  const texto = el('textarea', { name: 'texto', rows: '2', maxlength: '2000', required: true, placeholder: 'Escreva uma nota ou o que fazer' });
  const erro = el('p', { class: 'erro-form', role: 'alert' });
  const form = el('form', { class: 'nova-atividade' },
    el('label', { class: 'campo' }, el('span', { text: 'Tipo' }), tipo),
    campoVence,
    el('label', { class: 'campo campo--largo' }, el('span', { text: 'Texto' }), texto),
    erro,
    el('div', {}, el('button', { type: 'submit', class: 'botao botao--primario', text: 'Adicionar' })));
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    erro.textContent = '';
    const corpo = { negocio_id: n.id, tipo: tipo.value, texto: texto.value };
    if (tipo.value !== 'nota') corpo.vencimento = vence.value || null;
    try {
      await api('POST', '/api/atividades', corpo);
      avisarMudanca();
    } catch (e) { erro.textContent = mensagemErro(e); }
  });

  const itens = n.atividades.map((a) => el('li', { class: `atividade${a.automatica ? ' atividade--auto' : ''}` },
    el('div', { class: 'atividade__meta' },
      el('span', { class: `atividade__tipo atividade__tipo--${a.tipo}`, text: TIPOS[a.tipo] }),
      el('span', { text: a.automatica ? 'Automática' : nomeDe(a.autor_id) }),
      el('time', { datetime: a.criado_em, text: dataHora(a.criado_em) })),
    el('p', { class: 'atividade__texto', text: a.texto }),
    a.tipo === 'nota' ? null : el('label', { class: 'check atividade__feito' },
      el('input', {
        type: 'checkbox', checked: !!a.concluida,
        onchange: async (e) => {
          try { await api('PATCH', `/api/atividades/${a.id}`, { concluida: e.target.checked }); } catch (er) { aviso(mensagemErro(er)); e.target.checked = !e.target.checked; }
        },
      }),
      el('span', { text: `Feito (vence em ${dataBR(a.vencimento)})` }))));

  return el('section', { class: 'painel__secao', 'aria-label': 'Atividades' },
    el('h3', { class: 'painel__subtitulo', text: 'Atividades' }), form,
    itens.length ? el('ul', { class: 'atividades' }, itens) : el('p', { class: 'vazio', text: 'Nenhuma atividade ainda.' }));
}
