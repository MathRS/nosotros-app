const DISPOSITIVOS = ['iluminacao', 'cortinas', 'som', 'cameras', 'fechaduras', 'climatizacao', 'rede', 'outros'];

const ehObjeto = (c) => c !== null && typeof c === 'object' && !Array.isArray(c);
const tem = (c, k) => Object.hasOwn(c, k);
const vazio = (x) => x === undefined || x === null || (typeof x === 'string' && x.trim() === '');

function dataValida(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const hojeLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Cada regra: [campo, {obrig, norm(valor, corpo, ctx) -> valor | throws string}]
// norm lança string com a mensagem de erro; devolve o valor normalizado.
function montar(regras, extra) {
  return (corpo, { parcial = false, hoje } = {}) => {
    if (!ehObjeto(corpo)) return { ok: false, erros: { _: 'corpo inválido' } };
    const erros = {};
    const valor = {};
    for (const [campo, { obrig, norm }] of Object.entries(regras)) {
      if (!tem(corpo, campo) || corpo[campo] === undefined) {
        if (obrig && !parcial) erros[campo] = 'obrigatório';
        continue;
      }
      try { valor[campo] = norm(corpo[campo], { hoje: hoje || hojeLocal() }); } catch (e) { if (typeof e !== 'string') throw e; erros[campo] = e; }
    }
    if (extra) extra(corpo, erros, parcial);
    return Object.keys(erros).length ? { ok: false, erros } : { ok: true, valor };
  };
}

const texto = (min, max) => (x) => {
  if (typeof x !== 'string') throw 'deve ser texto';
  const s = x.trim();
  if (s.length < min) throw 'obrigatório';
  if (s.length > max) throw `máximo ${max} caracteres`;
  return s;
};
const textoOpc = (max) => (x) => (vazio(x) ? null : texto(0, max)(x));
const email = (x) => {
  const s = texto(1, 160)(x);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) throw 'e-mail inválido';
  return s;
};
const emailOpc = (x) => (vazio(x) ? null : email(x));
const inteiroPos = (x) => { if (!Number.isInteger(x) || x <= 0) throw 'deve ser inteiro positivo'; return x; };
const idOpc = (x) => (x === null ? null : inteiroPos(x));
const dataOpc = (x) => { if (x === null) return null; if (!dataValida(x)) throw 'data inválida'; return x; };
const enumDe = (lista) => (x) => { if (!lista.includes(x)) throw 'valor inválido'; return x; };

const validarCliente = montar({
  nome: { obrig: true, norm: texto(1, 120) },
  telefone: {
    norm: (x) => {
      if (vazio(x)) return null;
      if (typeof x !== 'string') throw 'deve ser texto';
      const d = x.replace(/\D/g, '');
      if (d.length < 10 || d.length > 13) throw 'telefone deve ter 10 a 13 dígitos';
      return d;
    },
  },
  email: { norm: emailOpc },
  endereco: { norm: textoOpc(300) },
  observacoes: { norm: textoOpc(2000) },
});

const validarNegocio = montar({
  cliente_id: { obrig: true, norm: inteiroPos },
  titulo: { obrig: true, norm: texto(1, 120) },
  valor_centavos: { norm: (x) => { if (!Number.isInteger(x) || x < 0 || x > 10_000_000_000) throw 'valor inválido'; return x; } },
  comodos: { norm: textoOpc(500) },
  dispositivos: {
    norm: (x) => {
      if (!Array.isArray(x) || x.some((d) => !DISPOSITIVOS.includes(d))) throw 'dispositivos inválidos';
      return JSON.stringify([...new Set(x)]);
    },
  },
  etiquetas: {
    norm: (x) => {
      if (!Array.isArray(x) || x.length > 10 || x.some((e) => typeof e !== 'string' || !/^\S{1,30}$/.test(e))) throw 'até 10 etiquetas de 1 a 30 caracteres, sem espaço';
      return JSON.stringify([...new Set(x)]);
    },
  },
  data_instalacao: { norm: dataOpc },
  prazo: { norm: dataOpc },
  horas_estimadas: {
    norm: (x) => {
      if (x === null) return null;
      if (typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > 10000) throw 'horas inválidas';
      return x;
    },
  },
  responsavel_id: { norm: idOpc },
  participante_id: { norm: idOpc },
});

const TIPOS_ATIVIDADE = ['nota', 'followup', 'manutencao'];
const validarAtividade = montar({
  tipo: { obrig: true, norm: enumDe(TIPOS_ATIVIDADE) },
  texto: { obrig: true, norm: texto(1, 2000) },
  vencimento: { norm: dataOpc },
}, (corpo, erros, parcial) => {
  // Em edição parcial o tipo atual pode não vir; só cobra quando ambos dependem do corpo.
  if (!parcial && TIPOS_ATIVIDADE.includes(corpo.tipo) && corpo.tipo !== 'nota' && vazio(corpo.vencimento)) erros.vencimento = 'obrigatório';
});

const validarApontamento = montar({
  data: {
    obrig: true,
    norm: (x, { hoje }) => {
      if (!dataValida(x)) throw 'data inválida';
      if (x > hoje) throw 'data não pode ser futura';
      return x;
    },
  },
  horas: { obrig: true, norm: (x) => { if (typeof x !== 'number' || !Number.isFinite(x) || x <= 0 || x > 24) throw 'horas deve ser > 0 e ≤ 24'; return x; } },
  observacao: { norm: textoOpc(500) },
});

const validarUsuario = montar({
  nome: { obrig: true, norm: texto(1, 120) },
  email: { obrig: true, norm: email },
  senha: { obrig: true, norm: (x) => { if (typeof x !== 'string' || x.length < 10) throw 'mínimo 10 caracteres'; if (x.length > 1024) throw 'máximo 1024 caracteres'; return x; } },
  perfil: { obrig: true, norm: enumDe(['admin', 'instalador']) },
});

module.exports = { DISPOSITIVOS, dataValida, validarCliente, validarNegocio, validarAtividade, validarApontamento, validarUsuario };
