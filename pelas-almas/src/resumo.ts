import Compartilhado from '../modules/compartilhado';
import { isoLocal } from './notificacoes';
import { Dia, Regras, penitenciasDoDia } from './regras';

export function proximosDias(regras: Regras, inicio: Date, n: number): Dia[] {
  return Array.from({ length: n }, (_, i) =>
    penitenciasDoDia(isoLocal(new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i)), regras));
}

// Widgets, ação do Atalhos e serviço do Android só leem este JSON (Dia[]).
export function salvarResumo(dias: Dia[]) {
  Compartilhado?.salvarResumo(JSON.stringify(dias));
}
