import arquivo from '../../regras/regras.json';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
const mockCarregarRegras = jest.fn(async () => ({
  regras: require('./regras').validarRegras({
    ...arquivo,
    missoes: [{ id: 'sp', nome: 'Missão São Paulo', festasExtras: [{ data: '2027-09-20', nome: 'Festa da Padroeira' }] }],
  }),
  atualizadoEm: null,
}));
jest.mock('./carregarRegras', () => ({ carregarRegras: () => mockCarregarRegras() }));
jest.mock('./notificacoes', () => ({
  ...jest.requireActual('./notificacoes'),
  reagendar: () => new Promise<void>(() => {}),
}));
jest.mock('./resumo', () => ({ proximosDias: () => [], salvarResumo: () => {} }));

import { carregar, escolherMissao } from './useRegras';

test('mesmo dia reaproveita; dia novo baixa e reagenda de novo', async () => {
  await carregar(new Date(2027, 11, 8, 9));
  await carregar(new Date(2027, 11, 8, 22));
  expect(mockCarregarRegras).toHaveBeenCalledTimes(1);
  await carregar(new Date(2027, 11, 9, 7));
  expect(mockCarregarRegras).toHaveBeenCalledTimes(2);
});

test('a tela não espera o agendamento das notificações', async () => {
  // reagendar nunca termina aqui: carregar precisa resolver mesmo assim
  await expect(carregar(new Date(2027, 11, 10, 7))).resolves.toHaveProperty('regras');
});

test('missão escolhida é guardada e somada às regras gerais', async () => {
  const antes = await carregar(new Date(2027, 11, 11, 7));
  expect(antes.missao).toBeNull();
  expect(antes.regras.festasExtras).toHaveLength(0);
  await escolherMissao('sp');
  const depois = await carregar(new Date(2027, 11, 11, 8));
  expect(depois.missao).toBe('sp');
  expect(depois.regras.festasExtras).toEqual([{ data: '2027-09-20', nome: 'Festa da Padroeira' }]);
  expect(depois.missoes.map(m => m.nome)).toEqual(['Missão São Paulo']);
});
