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
export type Regras = {
  ano: number;
  penitencias: Penitencia[];
  festasExtras: { data: string; nome: string }[];
  festasRemovidas: string[];
};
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

// O arquivo vem da internet e é editado à mão: tudo que não bate com o formato é recusado.
export function validarRegras(x: any): Regras | null {
  if (!x || !Number.isInteger(x.ano) || !Array.isArray(x.penitencias) || !x.penitencias.length) return null;
  for (const p of x.penitencias) {
    if (!p || typeof p.id !== 'string' || typeof p.titulo !== 'string') return null;
    if (!['sempre', 'dias_semana', 'exceto_festas'].includes(p.tipo)) return null;
    if (p.tipo === 'dias_semana' && !ehDiasSemana(p.dias)) return null;
    if (p.textoLiberado !== undefined && typeof p.textoLiberado !== 'string') return null;
    if (!notificacaoOk(p.notificacao) || !notificacaoOk(p.notificacaoVespera)) return null;
  }
  const extras = x.festasExtras ?? [];
  const removidas = x.festasRemovidas ?? [];
  if (!Array.isArray(extras) || !extras.every((f: any) => f && DATA.test(f.data) && typeof f.nome === 'string')) return null;
  if (!Array.isArray(removidas) || !removidas.every((d: any) => DATA.test(d))) return null;
  return { ano: x.ano, penitencias: x.penitencias, festasExtras: extras, festasRemovidas: removidas };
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
