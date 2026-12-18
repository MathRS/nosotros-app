import { readFileSync } from 'fs';
import { join } from 'path';
import { runInNewContext } from 'vm';
import { lerFestas, lerMissoes, lerPenitencias } from './planilhas';

// Carrega o Apps Script (regras/apps-script/Codigo.gs) fora do Google, só com as funções puras.
const gs: any = {};
runInNewContext(readFileSync(join(__dirname, '../../regras/apps-script/Codigo.gs'), 'utf8'), gs);
const linhas = (aba: string, itens: object[]) => gs.paraLinhas(aba, itens) as string[][];

const PEN = [
  { titulo: 'Sem redes sociais', tipo: 'dias da semana', dias: 'quinta', aviso_apps: 'sim', hora: '07:00', texto: 'Hoje é quinta.' },
  { titulo: 'Doces só em festas', tipo: 'exceto festas', texto_festa: 'Hoje é {festa}.', hora_vespera: '20:00', texto_vespera: 'Amanhã é {festa}.' },
  { titulo: 'Nenhum chocolate', tipo: 'sempre', hora: '10:00', texto: 'Oferte.', dias_lembrete: 'domingo' },
];

test('o que o editor grava é aceito pelo app', () => {
  expect(gs.validar({ penitencias: PEN, festas: [], missoes: [] })).toEqual([]);
  expect(lerPenitencias(linhas('Penitencias', PEN))?.map(p => p.titulo)).toEqual(PEN.map(p => p.titulo));
  expect(lerFestas(linhas('Festas', [{ data: '20/09/2027', nome: 'Padroeira', acao: 'incluir' }]))?.festasExtras).toHaveLength(1);
  expect(lerMissoes(linhas('Missoes', [{ nome: 'SP', link: 'https://docs.google.com/spreadsheets/d/abc/edit' }]))).toHaveLength(1);
});

test('erros são apontados com o nome da penitência, como o app recusaria', () => {
  const erros = gs.validar({
    penitencias: [{ titulo: 'Dormir no chão', tipo: 'dias da semana', dias: '' }, { titulo: '', tipo: 'sempre' },
      { titulo: 'X', tipo: 'sempre', hora: '7h', texto: 'oi' }],
    festas: [{ data: '31/02/2027', nome: 'X', acao: 'incluir' }, { data: '10/08/2027', nome: '', acao: 'incluir' }],
    missoes: [{ nome: 'SP', link: 'https://exemplo.com' }],
  });
  expect(erros).toEqual([
    'Penitência "Dormir no chão": escolha pelo menos um dia.',
    'Penitência 2: escreva o título.',
    'Penitência "X": hora do lembrete inválida (use 07:00).',
    'Festa 1: data inválida (31/02/2027).',
    'Festa 2: escreva o nome da festa.',
    'Missão "SP": o link precisa ser de uma planilha do Google.',
  ]);
});

test('sem penitências na Geral é erro; na missão pode ficar vazio', () => {
  expect(gs.validar({ penitencias: [], festas: [], missoes: [] })).toEqual(['Cadastre pelo menos uma penitência.']);
  expect(gs.validar({ penitencias: [], festas: [], missoes: null })).toEqual([]);
});
