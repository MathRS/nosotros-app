jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
import arquivo from '../../regras/regras.json';
import { carregarRegras } from './carregarRegras';

const memoria = (inicial?: string) => {
  const m = new Map<string, string>(inicial ? [['regras', inicial]] : []);
  return { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => void m.set(k, v), m };
};
const resposta = (corpo: unknown) => async () => ({ ok: true, json: async () => corpo }) as any;
const nova = { ...arquivo, ano: 2028 };

test('regras válidas da internet são guardadas e usadas', async () => {
  const s = memoria();
  const r = await carregarRegras(resposta(nova), s);
  expect(r.regras.ano).toBe(2028);
  expect(r.atualizadoEm).not.toBeNull();
  expect(JSON.parse(s.m.get('regras')!).regras.ano).toBe(2028);
});

test('arquivo inválido na internet mantém o que estava guardado', async () => {
  const guardado = JSON.stringify({ regras: nova, atualizadoEm: '2027-01-01T00:00:00.000Z' });
  const s = memoria(guardado);
  const r = await carregarRegras(resposta({ ano: 2029 }), s);
  expect(r).toEqual({ regras: { ...nova, missoes: [] }, atualizadoEm: '2027-01-01T00:00:00.000Z' });
  expect(s.m.get('regras')).toBe(guardado);
});

test('sem internet e sem nada guardado usa as regras embutidas', async () => {
  const r = await carregarRegras(async () => { throw new Error('offline'); }, memoria());
  expect(r.regras.ano).toBe(arquivo.ano);
  expect(r.atualizadoEm).toBeNull();
});

test('internet que não responde desiste em 5 s e usa as regras guardadas/embutidas', async () => {
  jest.useFakeTimers();
  const travada = (_: any, init: any) => new Promise<any>((_, rejeita) => init?.signal?.addEventListener('abort', () => rejeita(new Error('abort'))));
  const p = carregarRegras(travada as any, memoria());
  await jest.advanceTimersByTimeAsync(5000);
  expect((await p).regras.ano).toBe(arquivo.ano);
  jest.useRealTimers();
});
