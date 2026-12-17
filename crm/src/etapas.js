const QUADROS = {
  vendas: ['andon', 'contato', 'visita', 'orcamento', 'fechado'],
  obra: ['andon', 'preparacao', 'execucao', 'retrabalho', 'fila_validacao', 'validacao', 'setup', 'concluido'],
};

const NOMES_ETAPA = {
  andon: 'Andon', contato: 'Contato', visita: 'Visita técnica', orcamento: 'Orçamento', fechado: 'Fechado',
  preparacao: 'Preparação', execucao: 'Execução', retrabalho: 'Retrabalho',
  fila_validacao: 'Fila de validação', validacao: 'Validação', setup: 'Setup', concluido: 'Concluído',
};

const etapaValida = (quadro, etapa) => Object.hasOwn(QUADROS, quadro) && QUADROS[quadro].includes(etapa);

function aplicarMovimento(negocio, novaEtapa, { motivo } = {}) {
  const { quadro } = negocio;
  if (!etapaValida(quadro, novaEtapa)) return { erro: `Etapa inválida para o quadro ${quadro}` };
  if (novaEtapa === 'andon') {
    if (!motivo || !String(motivo).trim()) return { erro: 'Informe o motivo do Andon' };
    // Já em andon: preserva a etapa de origem em vez de sobrescrever com 'andon'.
    const antes = negocio.etapa === 'andon' ? negocio.etapa_antes_andon : negocio.etapa;
    return { quadro, etapa: 'andon', etapa_antes_andon: antes, motivo_andon: String(motivo).trim(), criarManutencao: false };
  }
  if (quadro === 'vendas' && novaEtapa === 'fechado') {
    return { quadro: 'obra', etapa: 'preparacao', etapa_antes_andon: null, motivo_andon: null, criarManutencao: false };
  }
  return {
    quadro, etapa: novaEtapa, etapa_antes_andon: null, motivo_andon: null,
    criarManutencao: quadro === 'obra' && novaEtapa === 'concluido',
  };
}

module.exports = { QUADROS, NOMES_ETAPA, etapaValida, aplicarMovimento };
