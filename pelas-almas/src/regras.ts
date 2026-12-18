import { Festa, festasDoAno } from './calendario';

type Notificacao = { hora: string; texto: string; diasSemana?: number[] };
export type Penitencia = {
  id: string;
  titulo: string;
  tipo: 'sempre' | 'dias_semana' | 'exceto_festas';
  dias?: number[];
  avisoApps?: boolean;
  textoLiberado?: string;
  notificacao?: Notificacao;
  notificacaoVespera?: Notificacao;
};
type Acrescimos = {
  penitencias: Penitencia[];
  festasExtras: { data: string; nome: string }[];
  festasRemovidas: string[];
};
export type Missao = Acrescimos & { id: string; nome: string; link?: string };
export type Regras = Acrescimos & { ano: number; missoes: Missao[] };
export type Dia = {
  data: string;
  festa: Festa | null;
  penitencias: { id: string; titulo: string; texto?: string }[];
  avisoApps: boolean;
};

const HORA = /^\d{2}:\d{2}$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;
const ehDiasSemana = (x: unknown) => Array.isArray(x) && x.every(n => Number.isInteger(n) && n >= 0 && n <= 6);
const notificacaoOk = (n: any) =>
  n === undefined || (n && HORA.test(n.hora) && typeof n.texto === 'string' && (n.diasSemana === undefined || ehDiasSemana(n.diasSemana)));

const penitenciasOk = (lista: any) =>
  Array.isArray(lista) && lista.every((p: any) =>
    p && typeof p.id === 'string' && typeof p.titulo === 'string' &&
    ['sempre', 'dias_semana', 'exceto_festas'].includes(p.tipo) &&
    (p.tipo !== 'dias_semana' || ehDiasSemana(p.dias)) &&
    (p.textoLiberado === undefined || typeof p.textoLiberado === 'string') &&
    notificacaoOk(p.notificacao) && notificacaoOk(p.notificacaoVespera));

// Penitências e festas extras/removidas, iguais nas regras gerais e em cada missão; null se malformado.
function acrescimos(x: any): Acrescimos | null {
  const penitencias = x.penitencias ?? [];
  const festasExtras = x.festasExtras ?? [];
  const festasRemovidas = x.festasRemovidas ?? [];
  if (!penitenciasOk(penitencias)) return null;
  if (!Array.isArray(festasExtras) || !festasExtras.every((f: any) => f && DATA.test(f.data) && typeof f.nome === 'string')) return null;
  if (!Array.isArray(festasRemovidas) || !festasRemovidas.every((d: any) => DATA.test(d))) return null;
  return { penitencias, festasExtras, festasRemovidas };
}

// O arquivo vem da internet e é editado à mão: tudo que não bate com o formato é recusado.
export function validarRegras(x: any): Regras | null {
  if (!x || !Number.isInteger(x.ano) || !Array.isArray(x.penitencias) || !x.penitencias.length) return null;
  const geral = acrescimos(x);
  const missoes = (Array.isArray(x.missoes) ? x.missoes : x.missoes === undefined ? [] : null)?.map((m: any) =>
    m && typeof m.id === 'string' && typeof m.nome === 'string' && (m.link === undefined || typeof m.link === 'string') && acrescimos(m)
      ? { id: m.id, nome: m.nome, ...(m.link ? { link: m.link } : {}), ...acrescimos(m)! } : null);
  if (!geral || !missoes || missoes.includes(null)) return null;
  return { ano: x.ano, ...geral, missoes };
}

// Soma às regras gerais o que a missão escolhida acrescenta; missão desconhecida = só as gerais.
export function regrasDaMissao(regras: Regras, missaoId: string | null): Regras {
  const m = regras.missoes.find(x => x.id === missaoId);
  if (!m) return regras;
  return {
    ...regras,
    penitencias: [...regras.penitencias, ...m.penitencias],
    festasExtras: [...regras.festasExtras, ...m.festasExtras],
    festasRemovidas: [...regras.festasRemovidas, ...m.festasRemovidas],
  };
}

export function festasComAjustes(ano: number, regras: Regras): Festa[] {
  return [
    ...festasDoAno(ano).filter(f => !regras.festasRemovidas.includes(f.data)),
    ...regras.festasExtras.filter(f => f.data.startsWith(`${ano}-`)).map(f => ({ ...f, grau: 'festa' as const })),
  ].sort((a, b) => a.data.localeCompare(b.data));
}

export const diaDaSemana = (data: string) => new Date(`${data}T00:00:00Z`).getUTCDay();

export function penitenciasDoDia(data: string, regras: Regras): Dia {
  const festa = festasComAjustes(Number(data.slice(0, 4)), regras).find(f => f.data === data) ?? null;
  const semana = diaDaSemana(data);
  const valem = regras.penitencias.filter(p => p.tipo !== 'dias_semana' || p.dias!.includes(semana));
  return {
    data,
    festa,
    penitencias: valem.map(p => ({
      id: p.id,
      titulo: p.titulo,
      ...(festa && p.tipo === 'exceto_festas' && p.textoLiberado ? { texto: p.textoLiberado.replace('{festa}', festa.nome) } : {}),
    })),
    avisoApps: valem.some(p => p.avisoApps),
  };
}
