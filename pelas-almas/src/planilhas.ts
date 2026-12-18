import type { Missao, Penitencia } from './regras';

// Abas das planilhas do Google (já lidas do CSV) → peças das regras. Qualquer célula inválida invalida a aba (null).

const normal = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const DIAS = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const TIPOS: Record<string, Penitencia['tipo']> = { sempre: 'sempre', 'dias da semana': 'dias_semana', 'exceto festas': 'exceto_festas' };

class Invalida extends Error {}
const falha = (): never => { throw new Invalida(); };

// Linhas como objetos pelo nome da coluna (cabeçalho na 1ª linha); linhas vazias são puladas.
function registros(linhas: string[][], obrigatorias: string[]) {
  const [cab = [], ...resto] = linhas;
  const nomes = cab.map(normal);
  if (!obrigatorias.every(c => nomes.includes(c))) falha();
  return resto
    .filter(l => l.some(c => c.trim()))
    .map(l => (col: string) => (l[nomes.indexOf(col)] ?? '').trim());
}

function dias(texto: string): number[] {
  return texto.split(',').map(d => normal(d).replace(/-feira$/, '')).filter(Boolean)
    .map(d => (DIAS.includes(d) ? DIAS.indexOf(d) : falha()));
}

// Aceita 7:00, 07:00 e 07:00:00 (o Google às vezes acrescenta segundos).
function hora(texto: string): string {
  const m = texto.match(/^(\d{1,2}):(\d{2})(:\d{2})?$/);
  return m && +m[1] < 24 && +m[2] < 60 ? `${m[1].padStart(2, '0')}:${m[2]}` : falha();
}

function data(texto: string): string {
  const m = texto.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/) ?? falha();
  const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1]));
  if (d.getUTCDate() !== +m[1] || d.getUTCMonth() !== +m[2] - 1) falha();
  return d.toISOString().slice(0, 10);
}

const tentar = <T,>(f: () => T): T | null => {
  try { return f(); } catch (e) { if (e instanceof Invalida) return null; throw e; }
};

export const lerPenitencias = (linhas: string[][]): Penitencia[] | null => tentar(() =>
  registros(linhas, ['titulo', 'tipo']).map(c => {
    const titulo = c('titulo') || falha();
    const tipo = TIPOS[normal(c('tipo'))] ?? falha();
    const p: Penitencia = { id: titulo, titulo, tipo };
    if (tipo === 'dias_semana') p.dias = dias(c('dias')).length ? dias(c('dias')) : falha();
    if (normal(c('aviso_apps')) === 'sim') p.avisoApps = true;
    if (c('hora') || c('texto')) {
      p.notificacao = { hora: hora(c('hora')), texto: c('texto') || falha() };
      if (c('dias_lembrete')) p.notificacao.diasSemana = dias(c('dias_lembrete'));
    }
    if (c('texto_festa')) p.textoLiberado = c('texto_festa');
    if (c('hora_vespera') || c('texto_vespera'))
      p.notificacaoVespera = { hora: hora(c('hora_vespera')), texto: c('texto_vespera') || falha() };
    return p;
  }));

export const lerFestas = (linhas: string[][]) => tentar(() => {
  const festasExtras: { data: string; nome: string }[] = [];
  const festasRemovidas: string[] = [];
  for (const c of registros(linhas, ['data', 'acao'])) {
    const acao = normal(c('acao'));
    if (acao === 'incluir') festasExtras.push({ data: data(c('data')), nome: c('nome') || falha() });
    else if (acao === 'remover') festasRemovidas.push(data(c('data')));
    else falha();
  }
  return { festasExtras, festasRemovidas };
});

export const idDaPlanilha = (link: string) => link.match(/\/spreadsheets\/d\/([\w-]+)/)?.[1] ?? null;

export const lerMissoes = (linhas: string[][]): Missao[] | null => tentar(() =>
  registros(linhas, ['nome', 'link']).map(c => {
    const nome = c('nome') || falha();
    if (!idDaPlanilha(c('link'))) falha();
    return { id: nome, nome, link: c('link'), penitencias: [], festasExtras: [], festasRemovidas: [] };
  }));
