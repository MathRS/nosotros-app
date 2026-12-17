// Cópia de crm/src/etapas.js (QUADROS, NOMES_ETAPA) e crm/src/validar.js (DISPOSITIVOS): mantenha idênticas.
export const QUADROS = {
  vendas: ['andon', 'contato', 'visita', 'orcamento', 'fechado'],
  obra: ['andon', 'preparacao', 'execucao', 'retrabalho', 'fila_validacao', 'validacao', 'setup', 'concluido'],
};

export const NOMES_ETAPA = {
  andon: 'Andon', contato: 'Contato', visita: 'Visita técnica', orcamento: 'Orçamento', fechado: 'Fechado',
  preparacao: 'Preparação', execucao: 'Execução', retrabalho: 'Retrabalho',
  fila_validacao: 'Fila de validação', validacao: 'Validação', setup: 'Setup', concluido: 'Concluído',
};

export const DISPOSITIVOS = {
  iluminacao: 'Iluminação', cortinas: 'Cortinas', som: 'Som', cameras: 'Câmeras',
  fechaduras: 'Fechaduras', climatizacao: 'Climatização', rede: 'Rede', outros: 'Outros',
};

// Classe de cor do cabeçalho: vermelho/laranja/magenta/verde.
export function corEtapa(etapa) {
  if (etapa === 'andon' || etapa === 'retrabalho') return 'cor-vermelho';
  if (etapa === 'fila_validacao' || etapa === 'validacao') return 'cor-laranja';
  if (etapa === 'setup') return 'cor-magenta';
  return 'cor-verde';
}
