import arquivo from '../../regras/regras.json';

const mockCarregarRegras = jest.fn(async () => ({ regras: arquivo as any, atualizadoEm: null }));
jest.mock('./carregarRegras', () => ({ carregarRegras: () => mockCarregarRegras() }));
jest.mock('./notificacoes', () => ({
  ...jest.requireActual('./notificacoes'),
  reagendar: () => new Promise<void>(() => {}),
}));
jest.mock('./resumo', () => ({ proximosDias: () => [], salvarResumo: () => {} }));

import { carregar } from './useRegras';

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
