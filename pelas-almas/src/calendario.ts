// Calendário litúrgico do Brasil: solenidades e festas (grau "festa").
export type Festa = { data: string; nome: string; grau: 'solenidade' | 'festa' };

const DIA = 86400000;
const utc = (ano: number, mes: number, dia: number) => Date.UTC(ano, mes - 1, dia);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const dow = (t: number) => new Date(t).getUTCDay();
// Primeiro domingo a partir de t (inclusive).
const domingoDesde = (t: number) => t + ((7 - dow(t)) % 7) * DIA;

function pascoaUtc(ano: number): number {
  // Algoritmo gregoriano anônimo (Meeus/Jones/Butcher).
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return utc(ano, mes, dia);
}

export const pascoa = (ano: number) => iso(pascoaUtc(ano));

const FESTAS_DO_SENHOR = ['Apresentação do Senhor', 'Transfiguração do Senhor', 'Exaltação da Santa Cruz', 'Dedicação da Basílica do Latrão'];

const FESTAS_FIXAS: [number, number, string][] = [
  [1, 25, 'Conversão de São Paulo'], [2, 2, 'Apresentação do Senhor'], [2, 22, 'Cátedra de São Pedro'],
  [4, 25, 'São Marcos'], [5, 3, 'São Filipe e São Tiago'], [5, 14, 'São Matias'],
  [5, 31, 'Visitação de Nossa Senhora'], [7, 3, 'São Tomé'], [7, 22, 'Santa Maria Madalena'],
  [7, 25, 'São Tiago'], [8, 6, 'Transfiguração do Senhor'], [8, 10, 'São Lourenço'],
  [8, 24, 'São Bartolomeu'], [9, 8, 'Natividade de Nossa Senhora'], [9, 14, 'Exaltação da Santa Cruz'],
  [9, 21, 'São Mateus'], [9, 29, 'Santos Arcanjos'], [10, 18, 'São Lucas'], [10, 28, 'São Simão e São Judas'],
  [11, 9, 'Dedicação da Basílica do Latrão'], [11, 30, 'Santo André'], [12, 26, 'Santo Estêvão'],
  [12, 27, 'São João Evangelista'], [12, 28, 'Santos Inocentes'],
];

export function festasDoAno(ano: number): Festa[] {
  const P = pascoaUtc(ano);
  const p = (dias: number) => P + dias * DIA;
  const semanaSanta = (t: number) => t >= p(-7) && t <= p(-1);

  let jose = utc(ano, 3, 19);
  if (semanaSanta(jose)) jose = p(-8);
  else if (dow(jose) === 0) jose += DIA;

  let anunciacao = utc(ano, 3, 25);
  if (anunciacao >= p(-7) && anunciacao <= p(7)) anunciacao = p(8);
  else if (dow(anunciacao) === 0) anunciacao += DIA;

  let imaculada = utc(ano, 12, 8);
  if (dow(imaculada) === 0) imaculada += DIA;

  const epifania = domingoDesde(utc(ano, 1, 2));
  const diaEpifania = new Date(epifania).getUTCDate();
  const batismo = epifania + (diaEpifania >= 7 ? 1 : 7) * DIA;
  const advento = domingoDesde(utc(ano, 11, 27));
  const domingoOitava = domingoDesde(utc(ano, 12, 26));
  const sagradaFamilia = domingoOitava <= utc(ano, 12, 31) ? domingoOitava : utc(ano, 12, 30);

  const sol: [number, string][] = [
    [utc(ano, 1, 1), 'Santa Maria Mãe de Deus'], [epifania, 'Epifania do Senhor'], [jose, 'São José'],
    [anunciacao, 'Anunciação do Senhor'], [P, 'Páscoa do Senhor'], [p(42), 'Ascensão do Senhor'],
    [p(49), 'Pentecostes'], [p(56), 'Santíssima Trindade'], [p(60), 'Corpus Christi'],
    [p(68), 'Sagrado Coração de Jesus'], [utc(ano, 6, 24), 'Natividade de São João Batista'],
    [domingoDesde(utc(ano, 6, 28)), 'São Pedro e São Paulo'], [domingoDesde(utc(ano, 8, 15)), 'Assunção de Nossa Senhora'],
    [utc(ano, 10, 12), 'Nossa Senhora Aparecida'], [domingoDesde(utc(ano, 11, 1)), 'Todos os Santos'],
    [advento - 7 * DIA, 'Cristo Rei'], [imaculada, 'Imaculada Conceição'], [utc(ano, 12, 25), 'Natal do Senhor'],
  ];
  const fes: [number, string][] = [
    [batismo, 'Batismo do Senhor'], [sagradaFamilia, 'Sagrada Família'],
    ...FESTAS_FIXAS.map(([m, d, n]) => [utc(ano, m, d), n] as [number, string])
      // Festa de santo não é celebrada no domingo, na Semana Santa nem na oitava da Páscoa; as do Senhor vencem o domingo comum.
      .filter(([t, n]) => FESTAS_DO_SENHOR.includes(n) ? !(t >= p(-7) && t <= p(7)) : dow(t) !== 0 && !(t >= p(-7) && t <= p(7))),
  ];

  return [
    ...sol.map(([t, nome]) => ({ data: iso(t), nome, grau: 'solenidade' as const })),
    ...fes.map(([t, nome]) => ({ data: iso(t), nome, grau: 'festa' as const })),
  ].sort((a, b) => a.data.localeCompare(b.data));
}
