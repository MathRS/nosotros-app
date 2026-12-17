// Utilidades de DOM. Texto do usuário entra só via textContent (nunca innerHTML).
export function el(tag, attrs = {}, ...filhos) {
  const e = document.createElement(tag);
  // Filhos antes dos atributos: assim `value` de <select> encontra as opções.
  for (const f of filhos.flat()) if (f !== null && f !== undefined && f !== false) e.append(f);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value' || (k in e && typeof v !== 'string')) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  return e;
}

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const reais = (centavos) => BRL.format((centavos || 0) / 100);

// "1.500,00" / "1500" / "1500,5" -> centavos; null se inválido.
export function centavosDe(texto) {
  const s = String(texto).trim().replace(/^R\$\s*/, '');
  if (s === '') return 0;
  if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(s)) return null;
  const [inteiro, frac = ''] = s.replace(/\./g, '').split(',');
  return Number(inteiro) * 100 + Number(frac.padEnd(2, '0'));
}
export const valorEditavel = (c) => ((c || 0) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function hojeLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
// 'YYYY-MM-DD' vira dd/mm/aaaa direto; timestamp ISO (com hora, UTC) vira a data local.
export const dataBR = (s) => (!s ? '' : s.length > 10 ? new Date(s).toLocaleDateString('pt-BR') : s.split('-').reverse().join('/'));
export const diasEntre = (de, ate) => Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86400000);

export function iniciais(nome) {
  const p = String(nome || '?').trim().split(/\s+/);
  return ((p[0][0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}
export function avatar(nome, papel) {
  return el('span', { class: 'avatar', title: `${papel}: ${nome}`, 'aria-label': `${papel}: ${nome}`, text: iniciais(nome) });
}

let avisoTimer;
export function aviso(texto, tipo = 'erro') {
  const a = document.getElementById('aviso');
  a.textContent = texto;
  a.className = `aviso aviso--${tipo} aviso--visivel`;
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => a.classList.remove('aviso--visivel'), 4000);
}

// Diálogo modal genérico; resolve com o valor de `aoConfirmar` ou null se cancelado.
export function dialogo(titulo, corpo, { confirmar = 'Salvar', aoConfirmar = () => true } = {}) {
  return new Promise((resolve) => {
    const erro = el('p', { class: 'erro-form', role: 'alert' });
    const form = el('form', { class: 'dialogo__form', method: 'dialog' },
      el('h2', { class: 'dialogo__titulo', text: titulo }), corpo, erro,
      el('div', { class: 'dialogo__acoes' },
        el('button', { type: 'button', class: 'botao botao--leve', text: 'Cancelar', onclick: () => d.close() }),
        confirmar ? el('button', { type: 'submit', class: 'botao botao--primario', text: confirmar }) : null));
    const d = el('dialog', { class: 'dialogo' }, form);
    let resultado = null;
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      erro.textContent = '';
      try {
        const r = await aoConfirmar(form);
        if (r === undefined || r === null || r === false) return;
        resultado = r;
        d.close();
      } catch (e) { erro.textContent = e.message || String(e); }
    });
    d.addEventListener('close', () => { d.remove(); resolve(resultado); });
    document.body.append(d);
    d.showModal();
  });
}

export function pedirTexto(titulo, rotulo, { confirmar = 'Confirmar', max = 300 } = {}) {
  const campo = el('textarea', { name: 'texto', required: true, maxlength: String(max), rows: '3' });
  return dialogo(titulo, el('label', { class: 'campo' }, el('span', { text: rotulo }), campo), {
    confirmar, aoConfirmar: () => campo.value.trim() || null,
  });
}

export function emBreve(alvo, titulo) {
  alvo.replaceChildren(el('section', { class: 'em-breve' },
    el('h1', { text: titulo }), el('p', { text: 'Em breve.' })));
}

// Campo de formulário com espaço para o erro da API; `erros` acumula os <span> por nome.
export function campoForm(erros, rotulo, nome, controle, largo) {
  erros[nome] = el('span', { class: 'erro-campo', id: `erro-${nome}` });
  controle.setAttribute('aria-describedby', `erro-${nome}`);
  return el('label', { class: `campo${largo ? ' campo--largo' : ''}` }, el('span', { text: rotulo }), controle, erros[nome]);
}
// Distribui `{erros}` da API nos campos; o que não tem campo vai para `geral`.
export function mostrarErros(erros, geral, e) {
  for (const s of Object.values(erros)) s.textContent = '';
  geral.textContent = '';
  const outros = [];
  for (const [k, v] of Object.entries((e && e.erros) || {})) { if (erros[k]) erros[k].textContent = v; else outros.push(v); }
  if (!e || !e.erros) outros.push((e && e.message) || 'Erro inesperado');
  geral.textContent = outros.join('; ');
}
