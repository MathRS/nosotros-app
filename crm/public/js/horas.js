import { api, sessao, mensagemErro } from './api.js';
import { el, campoForm, mostrarErros, aviso, dataBR, hojeLocal, diasEntre, dialogo } from './ui.js';
import { NOMES_ETAPA } from './etapas.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...filhos) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...filhos);
  return e;
};
const nf = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const hh = (h) => (h === null || h === undefined ? '—' : `${nf.format(h)} h`);
const dia = (d) => (d ? dataBR(d) : '—');
const somaDias = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const STATUS = { no_prazo: 'No prazo', em_risco: 'Em risco', atrasado: 'Atrasado', concluido: 'Concluído' };

// Gráfico: acumulado (linha), estimado (horizontal), projeção (pontilhada) e prazo (vertical).
// viewBox = largura real do contêiner, para o texto ficar legível em 390px.
function desenharGrafico(p, hoje, largura) {
  const L = Math.max(300, Math.floor(largura)), A = 280;
  const m = { e: 44, d: 14, t: 16, b: 34 };
  const serie = p.serie;
  const ultimo = serie.length ? serie[serie.length - 1].acumulado : 0;
  const pontos = serie.map((s) => [s.data, s.acumulado]);
  if (serie.length && serie[serie.length - 1].data < hoje) pontos.push([hoje, ultimo]); // plano até hoje
  const datas = [pontos[0][0], hoje, p.termino, p.prazo].filter(Boolean);
  const d0 = datas.reduce((a, b) => (a < b ? a : b));
  const d1 = datas.reduce((a, b) => (a > b ? a : b));
  const span = Math.max(1, diasEntre(d0, d1));
  const topo = Math.max(p.estimado || 0, ultimo, 1) * 1.1;
  const x = (d) => m.e + ((L - m.e - m.d) * diasEntre(d0, d)) / span;
  const y = (v) => A - m.b - ((A - m.b - m.t) * v) / topo;

  const resumo = `Realizado ${hh(p.realizado)}, estimado ${hh(p.estimado)}, término projetado ${dia(p.termino)}, prazo ${dia(p.prazo)}.`;
  const g = svg('svg', { viewBox: `0 0 ${L} ${A}`, width: L, height: A, role: 'img', class: 'grafico__svg', 'aria-label': `${p.titulo}. ${resumo}` },
    svg('title', {}, `${p.titulo}. ${resumo}`));

  const passo = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((s) => topo / s <= 5) || 1000;
  for (let v = 0; v <= topo; v += passo) {
    g.append(svg('line', { x1: m.e, x2: L - m.d, y1: y(v), y2: y(v), class: 'grafico__grade' }),
      svg('text', { x: m.e - 6, y: y(v) + 4, 'text-anchor': 'end', class: 'grafico__rotulo' }, String(v)));
  }
  const nT = L < 500 ? 3 : 5;
  for (let i = 0; i <= nT; i++) {
    const d = somaDias(d0, Math.round((span * i) / nT));
    g.append(svg('text', { x: x(d), y: A - 12, 'text-anchor': i === 0 ? 'start' : i === nT ? 'end' : 'middle', class: 'grafico__rotulo' }, dataBR(d).slice(0, 5)));
  }
  g.append(svg('line', { x1: m.e, x2: L - m.d, y1: y(0), y2: y(0), class: 'grafico__eixo' }));

  if (p.prazo) {
    g.append(svg('line', { x1: x(p.prazo), x2: x(p.prazo), y1: m.t, y2: y(0), class: 'grafico__prazo' }),
      svg('text', { x: x(p.prazo), y: m.t - 4, 'text-anchor': p.prazo === d1 && d1 !== d0 ? 'end' : 'middle', class: 'grafico__rotulo grafico__rotulo--forte' }, 'Prazo'));
  }
  if (p.estimado) {
    g.append(svg('line', { x1: m.e, x2: L - m.d, y1: y(p.estimado), y2: y(p.estimado), class: 'grafico__estimado' }),
      svg('text', { x: m.e + 4, y: y(p.estimado) - 5, class: 'grafico__rotulo grafico__rotulo--forte' }, `Estimado ${hh(p.estimado)}`));
  }
  if (p.termino && p.estimado && serie.length) {
    g.append(svg('line', { x1: x(hoje), y1: y(ultimo), x2: x(p.termino), y2: y(p.estimado), class: 'grafico__proj' }),
      svg('text', { x: x(p.termino), y: y(p.estimado) - 5, 'text-anchor': p.termino === d1 && d1 !== d0 ? 'end' : 'middle', class: 'grafico__rotulo' }, `Término ${dataBR(p.termino).slice(0, 5)}`));
  }
  g.append(svg('polyline', { points: pontos.map(([d, v]) => `${x(d)},${y(v)}`).join(' '), class: 'grafico__linha' }));
  for (const s of serie.length * 24 < L ? serie : []) { // pontos só quando há espaço
    g.append(svg('circle', { cx: x(s.data), cy: y(s.acumulado), r: 3, class: 'grafico__ponto' }, svg('title', {}, `${dataBR(s.data)}: ${hh(s.acumulado)} acumuladas`)));
  }
  return g;
}

function painelGrafico(p, hoje) {
  const caixa = el('div', { class: 'grafico__caixa' });
  const desenhar = () => {
    if (!caixa.clientWidth) return;
    caixa.replaceChildren(desenharGrafico(p, hoje, caixa.clientWidth));
  };
  const legenda = el('ul', { class: 'grafico__legenda' },
    el('li', {}, el('span', { class: 'leg leg--linha' }), 'Realizado (acumulado)'),
    p.estimado ? el('li', {}, el('span', { class: 'leg leg--estimado' }), 'Estimado') : null,
    p.termino ? el('li', {}, el('span', { class: 'leg leg--proj' }), 'Projeção até o término') : null,
    p.prazo ? el('li', {}, el('span', { class: 'leg leg--prazo' }), 'Prazo') : null);
  const raiz = el('section', { class: 'grafico', 'aria-label': `Gráfico de ${p.titulo}` },
    el('h2', { class: 'secao__titulo', text: p.titulo }),
    p.serie.length ? [caixa, legenda] : el('p', { class: 'vazio', text: 'Sem horas lançadas' }));
  if (p.serie.length) {
    requestAnimationFrame(desenhar);
    const ro = new ResizeObserver(() => { if (!raiz.isConnected) ro.disconnect(); else if (Math.abs(caixa.clientWidth - (caixa.firstChild?.getAttribute('width') || 0)) > 1) desenhar(); });
    ro.observe(caixa);
  }
  return raiz;
}

const kpiBloco = (rotulo, valor, tom) => el('div', { class: `kpi${tom ? ` kpi--${tom}` : ''}` },
  el('span', { class: 'kpi__rotulo', text: rotulo }), el('strong', { class: 'kpi__valor', text: valor }));

function tabelaProjetos(projetos, aoAbrir, selecionado) {
  if (!projetos.length) return el('p', { class: 'vazio vazio--caixa', text: 'Nenhum projeto no filtro.' });
  const cols = ['Projeto', 'Etapa', 'Estimado', 'Realizado', 'Restante', 'Avanço', 'Ritmo (h/dia)', 'Término', 'Prazo', 'Status'];
  const linha = (p) => el('tr', { class: `linha-clicavel${p.id === selecionado ? ' linha-sel' : ''}`, onclick: () => aoAbrir(p) },
    el('td', {}, el('button', { type: 'button', class: 'link', 'aria-expanded': String(p.id === selecionado), text: p.titulo, onclick: (ev) => { ev.stopPropagation(); aoAbrir(p); } }),
      el('div', { class: 'sub', text: p.cliente_nome })),
    el('td', { text: NOMES_ETAPA[p.etapa] || p.etapa }),
    el('td', { class: 'num', text: hh(p.estimado) }), el('td', { class: 'num', text: hh(p.realizado) }), el('td', { class: 'num', text: hh(p.restante) }),
    el('td', {}, p.avanco === null ? '—' : el('div', { class: 'avanco' },
      el('progress', { max: 100, value: p.avanco, 'aria-label': `Avanço ${p.avanco}%` }), el('span', { text: `${p.avanco}%` }))),
    el('td', { class: 'num', text: p.ritmo > 0 ? nf.format(p.ritmo) : 'sem ritmo' }), el('td', { text: p.ritmo > 0 ? dia(p.termino) : '—' }), el('td', { text: dia(p.prazo) }),
    el('td', {}, el('span', { class: `status status--${p.status}`, text: STATUS[p.status] || p.status })));
  return el('div', { class: 'tabela-rolagem' }, el('table', { class: 'tabela' },
    el('thead', {}, el('tr', {}, cols.map((c, i) => el('th', { class: i >= 2 && i <= 4 || i === 6 ? 'num' : '', text: c })))),
    el('tbody', {}, projetos.map(linha))));
}

export async function renderHoras(alvo) {
  const hoje = hojeLocal();
  const [obras, usuarios] = await Promise.all([api('GET', '/api/negocios?quadro=obra'), api('GET', '/api/usuarios')]);
  const f = { de: somaDias(hoje, -30), ate: hoje, negocio: '', usuario: '' };
  let aberto = null;

  const campo = (rotulo, tipo, chave, extra = {}) => el('label', { class: 'campo' }, el('span', { text: rotulo }),
    el('input', { type: tipo, value: f[chave], ...extra, onchange: (ev) => { if (!ev.target.value) { ev.target.value = f[chave]; return; } f[chave] = ev.target.value; carregar(); } }));
  const seletor = (rotulo, chave, itens) => el('label', { class: 'campo' }, el('span', { text: rotulo }),
    el('select', { value: f[chave], onchange: (ev) => { f[chave] = ev.target.value; aberto = null; carregar(); } },
      el('option', { value: '', text: 'Todos' }), itens.map(([v, t]) => el('option', { value: String(v), text: t }))));

  const corpo = el('div', { class: 'horas__corpo', 'aria-live': 'polite' });
  const filtros = el('div', { class: 'horas__filtros' }, campo('De', 'date', 'de', { max: hoje }), campo('Até', 'date', 'ate', { max: hoje }),
    seletor('Projeto', 'negocio', obras.map((n) => [n.id, n.titulo])),
    seletor('Pessoa', 'usuario', usuarios.filter((u) => u.ativo).map((u) => [u.id, u.nome])));

  let seq = 0; // descarta respostas antigas quando os filtros mudam rápido
  async function carregar() {
    const id = ++seq;
    const q = new URLSearchParams({ de: f.de, ate: f.ate });
    if (f.negocio) q.set('negocio', f.negocio);
    if (f.usuario) q.set('usuario', f.usuario);
    let r;
    try { r = await api('GET', `/api/horas/resumo?${q}`); } catch (e) { if (id !== seq) return; corpo.replaceChildren(el('p', { class: 'erro-form', text: mensagemErro(e) })); return; }
    if (id !== seq) return;
    const k = r.kpis;
    const graficoBox = el('div', { class: 'horas__grafico' });
    const abrir = (p) => {
      aberto = aberto === p.id ? null : p.id;
      desenharTudo();
    };
    function desenharTudo() {
      const p = r.projetos.find((x) => x.id === aberto);
      graficoBox.replaceChildren(p ? painelGrafico(p, hoje) : '');
      tabelaBox.replaceChildren(tabelaProjetos(r.projetos, abrir, aberto));
    }
    const tabelaBox = el('div');
    corpo.replaceChildren(
      el('div', { class: 'kpis' },
        kpiBloco('Horas no período', hh(k.horas_periodo)),
        kpiBloco('% do estimado consumido', k.pct_estimado_consumido === null ? '—' : `${k.pct_estimado_consumido}%`),
        kpiBloco('Acima do estimado', String(k.acima_estimado), k.acima_estimado ? 'alerta' : ''),
        kpiBloco('Em risco', String(k.em_risco), k.em_risco ? 'alerta' : '')),
      el('h2', { class: 'secao__titulo', text: 'Projetos' }), tabelaBox, graficoBox,
      el('h2', { class: 'secao__titulo', text: 'Horas por pessoa' }),
      r.por_pessoa.length ? el('div', { class: 'tabela-rolagem horas__pessoas' }, el('table', { class: 'tabela' },
        el('thead', {}, el('tr', {}, el('th', { text: 'Pessoa' }), el('th', { class: 'num', text: 'Horas' }))),
        el('tbody', {}, r.por_pessoa.map((p) => el('tr', {}, el('td', { text: p.nome }), el('td', { class: 'num', text: hh(p.horas) })))))) : el('p', { class: 'vazio', text: 'Sem horas no período.' }));
    desenharTudo();
    await carregarLanc(id);
  }

  // Lançamentos do período: corrigir ou apagar (ex.: cronômetro esquecido ligado)
  const lancBox = el('div', { class: 'horas__corpo' });
  const txtHoras = (h) => String(h).replace('.', ',');
  const lerHoras = (v) => { const t = v.trim().replace(',', '.'); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; };
  function editar(a) {
    const e = {};
    const geral = el('p', { class: 'erro-form', role: 'alert' });
    const inD = el('input', { type: 'date', name: 'data', required: true, value: a.data, max: hoje });
    const inH = el('input', { type: 'text', name: 'horas', required: true, inputmode: 'decimal', value: txtHoras(a.horas), autocomplete: 'off' });
    const inO = el('input', { type: 'text', name: 'observacao', maxlength: '300', value: a.observacao || '' });
    return dialogo(`Editar lançamento — ${a.negocio_titulo}`, el('div', { class: 'dialogo__grade' }, campoForm(e, 'Data', 'data', inD), campoForm(e, 'Horas', 'horas', inH),
      campoForm(e, 'Observação', 'observacao', inO, true), geral), {
      aoConfirmar: async () => {
        const horas = lerHoras(inH.value);
        if (Number.isNaN(horas)) { mostrarErros(e, geral, { erros: { horas: 'informe um número, ex.: 2,5' } }); return null; }
        try {
          await api('PATCH', `/api/horas/${a.id}`, { data: inD.value, horas, observacao: inO.value.trim() || null });
          return true;
        } catch (er) { mostrarErros(e, geral, er); return null; }
      },
    }).then((ok) => { if (ok) { aviso('Lançamento atualizado', 'ok'); carregar(); } });
  }
  async function apagar(a) {
    if (!confirm(`Apagar ${hh(a.horas)} de ${dataBR(a.data)} em “${a.negocio_titulo}”?`)) return;
    try { await api('DELETE', `/api/horas/${a.id}`); aviso('Lançamento apagado', 'ok'); await carregar(); } catch (er) { aviso(mensagemErro(er)); }
  }
  async function carregarLanc(id) {
    let l;
    try { l = await api('GET', `/api/horas?${new URLSearchParams({ de: f.de, ate: f.ate })}`); } catch (e) { if (id === seq) lancBox.replaceChildren(el('p', { class: 'erro-form', text: mensagemErro(e) })); return; }
    if (id !== seq) return;
    const admin = sessao.usuario.perfil === 'admin';
    const pode = (a) => admin || a.usuario_id === sessao.usuario.id;
    lancBox.replaceChildren(l.length ? el('div', { class: 'tabela-rolagem' }, el('table', { class: 'tabela' },
      el('thead', {}, el('tr', {}, ['Data', 'Projeto', 'Pessoa', 'Horas', 'Observação', ''].map((c, i) => el('th', { class: i === 3 ? 'num' : '', text: c })))),
      el('tbody', {}, l.map((a) => el('tr', {},
        el('td', { text: dataBR(a.data) }), el('td', { text: a.negocio_titulo }), el('td', { text: a.usuario_nome }),
        el('td', { class: 'num', text: hh(a.horas) }), el('td', { text: a.observacao || '' }),
        el('td', {}, pode(a) ? el('div', { class: 'acoes' },
          el('button', { type: 'button', class: 'botao botao--leve botao--peq', text: 'Editar', 'aria-label': `Editar lançamento de ${dataBR(a.data)} em ${a.negocio_titulo}`, onclick: () => editar(a) }),
          el('button', { type: 'button', class: 'botao botao--leve botao--peq', text: 'Apagar', 'aria-label': `Apagar lançamento de ${dataBR(a.data)} em ${a.negocio_titulo}`, onclick: () => apagar(a) })) : null)))))) 
      : el('p', { class: 'vazio', text: 'Sem lançamentos no período.' }));
  }

  // Lançamento manual
  const erros = {};
  const geral = el('p', { class: 'erro-form', role: 'alert' });
  const selNeg = el('select', { name: 'negocio_id', required: true }, el('option', { value: '', text: 'Selecione…' }), obras.filter((n) => !n.arquivado_em).map((n) => el('option', { value: String(n.id), text: n.titulo })));
  const inData = el('input', { type: 'date', name: 'data', required: true, value: hoje, max: hoje });
  const inHoras = el('input', { type: 'text', name: 'horas', required: true, inputmode: 'decimal', placeholder: 'ex.: 2,5', autocomplete: 'off' });
  const inObs = el('input', { type: 'text', name: 'observacao', maxlength: '300' });
  const form = el('form', { class: 'horas__form', novalidate: true, onsubmit: async (ev) => {
    ev.preventDefault();
    const txt = inHoras.value.trim().replace(',', '.');
    const corpoReq = { negocio_id: Number(selNeg.value), data: inData.value, horas: /^\d+(\.\d+)?$/.test(txt) ? Number(txt) : NaN };
    if (inObs.value.trim()) corpoReq.observacao = inObs.value.trim();
    if (!selNeg.value) return mostrarErros(erros, geral, { erros: { negocio_id: 'escolha um projeto' } });
    if (Number.isNaN(corpoReq.horas)) return mostrarErros(erros, geral, { erros: { horas: 'informe um número, ex.: 2,5' } });
    try {
      await api('POST', '/api/horas', corpoReq);
      mostrarErros(erros, geral, { erros: {} });
      inHoras.value = ''; inObs.value = '';
      aviso('Horas lançadas', 'ok');
      await carregar();
    } catch (e) { mostrarErros(erros, geral, e); }
  } },
  campoForm(erros, 'Projeto', 'negocio_id', selNeg), campoForm(erros, 'Data', 'data', inData),
  campoForm(erros, 'Horas', 'horas', inHoras), campoForm(erros, 'Observação', 'observacao', inObs),
  el('button', { type: 'submit', class: 'botao botao--primario', text: 'Lançar' }), geral);

  alvo.replaceChildren(el('div', { class: 'horas' },
    el('h1', { class: 'barra__titulo', text: 'Horas' }), filtros, corpo,
    el('section', { class: 'horas__lanc', 'aria-label': 'Lançamentos' }, el('h2', { class: 'secao__titulo', text: 'Lançamentos' }), lancBox),
    el('section', { class: 'horas__lanc', 'aria-label': 'Lançar horas' }, el('h2', { class: 'secao__titulo', text: 'Lançar horas' }), form)));
  await carregar();
}
