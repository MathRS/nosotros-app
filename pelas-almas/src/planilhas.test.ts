import { idDaPlanilha, lerFestas, lerMissoes, lerPenitencias } from './planilhas';

const CAB = ['titulo', 'tipo', 'dias', 'aviso_apps', 'hora', 'texto', 'dias_lembrete', 'texto_festa', 'hora_vespera', 'texto_vespera'];

test('penitências em português viram regras', () => {
  expect(lerPenitencias([
    CAB,
    ['Sem redes sociais', 'dias da semana', 'Quinta-feira', 'sim', '07:00', 'Hoje é quinta.', '', '', '', ''],
    ['Doces só em festas', 'exceto festas', '', '', '', '', '', 'Hoje é {festa}.', '20:00:00', 'Amanhã é {festa}.'],
    ['Nenhum chocolate', 'Sempre', '', 'não', '10:00', 'Oferte.', 'domingo, sábado', '', '', ''],
    ['', '', '', '', '', '', '', '', '', ''],
  ])).toEqual([
    { id: 'Sem redes sociais', titulo: 'Sem redes sociais', tipo: 'dias_semana', dias: [4], avisoApps: true,
      notificacao: { hora: '07:00', texto: 'Hoje é quinta.' } },
    { id: 'Doces só em festas', titulo: 'Doces só em festas', tipo: 'exceto_festas', textoLiberado: 'Hoje é {festa}.',
      notificacaoVespera: { hora: '20:00', texto: 'Amanhã é {festa}.' } },
    { id: 'Nenhum chocolate', titulo: 'Nenhum chocolate', tipo: 'sempre',
      notificacao: { hora: '10:00', texto: 'Oferte.', diasSemana: [0, 6] } },
  ]);
});

test('colunas fora de ordem funcionam; erro de digitação invalida a aba', () => {
  expect(lerPenitencias([['tipo', 'titulo'], ['sempre', 'X']])).toEqual([{ id: 'X', titulo: 'X', tipo: 'sempre' }]);
  expect(lerPenitencias([CAB, ['X', 'as vezes', '', '', '', '', '', '', '', '']])).toBeNull();
  expect(lerPenitencias([CAB, ['X', 'dias da semana', 'quintou', '', '', '', '', '', '', '']])).toBeNull();
  expect(lerPenitencias([CAB, ['X', 'sempre', '', '', '7h', 'oi', '', '', '', '']])).toBeNull();
  expect(lerPenitencias([['nome', 'tipo'], ['X', 'sempre']])).toBeNull(); // sem coluna titulo
});

test('festas: incluir e remover, data dia/mês/ano', () => {
  expect(lerFestas([
    ['data', 'nome', 'acao'],
    ['20/09/2027', 'Festa da Padroeira', 'incluir'],
    ['10/08/2027', '', 'Remover'],
    ['', '', ''],
  ])).toEqual({ festasExtras: [{ data: '2027-09-20', nome: 'Festa da Padroeira' }], festasRemovidas: ['2027-08-10'] });
  expect(lerFestas([['data', 'nome', 'acao'], ['2027-09-20', 'X', 'incluir']])).toBeNull();
  expect(lerFestas([['data', 'nome', 'acao'], ['31/02/2027', 'X', 'incluir']])).toBeNull();
  expect(lerFestas([['data', 'nome', 'acao'], ['20/09/2027', 'X', 'talvez']])).toBeNull();
});

test('missões: nome e link', () => {
  expect(lerMissoes([['nome', 'link'], ['Missão São Paulo', 'https://docs.google.com/spreadsheets/d/abc_DEF-1/edit#gid=0'], ['', '']]))
    .toEqual([{ id: 'Missão São Paulo', nome: 'Missão São Paulo', link: 'https://docs.google.com/spreadsheets/d/abc_DEF-1/edit#gid=0', penitencias: [], festasExtras: [], festasRemovidas: [] }]);
  expect(lerMissoes([['nome', 'link'], ['Sem link', 'https://exemplo.com']])).toBeNull();
});

test('id da planilha a partir do link', () => {
  expect(idDaPlanilha('https://docs.google.com/spreadsheets/d/abc_DEF-1/edit?usp=sharing')).toBe('abc_DEF-1');
  expect(idDaPlanilha('qualquer coisa')).toBeNull();
});
