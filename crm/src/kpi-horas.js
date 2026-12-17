// Regras puras de horas/projeção. Datas 'YYYY-MM-DD' calculadas em UTC (sem DST).
const DIA = 86400000;
const paraMs = (d) => Date.parse(`${d}T00:00:00Z`);
const somaDias = (d, n) => new Date(paraMs(d) + n * DIA).toISOString().slice(0, 10);

function avanco(realizado, estimado, concluido) {
  if (!estimado || estimado <= 0) return null;
  if (concluido) return 100;
  return Math.min(99, Math.round((100 * realizado) / estimado));
}

function ritmo(apontamentos, hoje) {
  const ini = somaDias(hoje, -14); // janela (hoje-14, hoje]
  return apontamentos.filter((a) => a.data > ini && a.data <= hoje).reduce((s, a) => s + a.horas, 0) / 14;
}

function terminoProjetado(realizado, estimado, ritmoHDia, hoje) {
  if (!estimado || estimado <= 0) return null;
  const restante = Math.max(0, estimado - realizado);
  if (restante === 0) return hoje;
  if (!(ritmoHDia > 0)) return null;
  return somaDias(hoje, Math.ceil(restante / ritmoHDia));
}

function status({ concluido, prazo, termino, hoje }) {
  if (concluido) return 'concluido';
  if (prazo && prazo < hoje) return 'atrasado';
  if (termino && prazo && termino > prazo) return 'em_risco';
  return 'no_prazo';
}

module.exports = { somaDias, avanco, ritmo, terminoProjetado, status };
