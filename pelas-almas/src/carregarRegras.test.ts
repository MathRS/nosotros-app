jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
import arquivo from '../../regras/regras.json';
import { carregarRegras } from './carregarRegras';

const memoria = () => {
  const m = new Map<string, string>();
  return { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => void m.set(k, v), m };
};
const LINK_SP = 'https://docs.google.com/spreadsheets/d/SP1/edit';
const GERAL = {
  Penitencias: 'titulo,tipo,dias,aviso_apps,hora,texto\nSem redes sociais,dias da semana,quinta,sim,07:00,Hoje é quinta.\n',
  Festas: 'data,nome,acao\n10/08/2027,,remover\n',
  Missoes: `nome,link\nMissão São Paulo,${LINK_SP}\n`,
};
const MISSAO = {
  Penitencias: 'titulo,tipo\nTerço pelas almas,sempre\n',
  Festas: 'data,nome,acao\n20/09/2027,Festa da Padroeira,incluir\n',
};
// Planilhas falsas: id → aba → CSV. Aba ausente = erro de rede.
const google = (planilhas: Record<string, Record<string, string>>) => jest.fn(async (url: any) => {
  const [, id, aba] = url.match(/\/d\/([\w-]+)\/gviz\/tq\?.*sheet=([^&]+)/)!;
  const csv = planilhas[id]?.[decodeURIComponent(aba)];
  if (csv === undefined) throw new Error('rede');
  return { ok: true, text: async () => csv } as any;
}) as jest.Mock & typeof fetch;

test('planilha Geral válida é guardada e usada', async () => {
  const s = memoria();
  const r = await carregarRegras(null, google({ G: GERAL }), s, 'G');
  expect(r.regras.penitencias.map(p => p.titulo)).toEqual(['Sem redes sociais']);
  expect(r.regras.festasRemovidas).toEqual(['2027-08-10']);
  expect(r.regras.missoes.map(m => m.nome)).toEqual(['Missão São Paulo']);
  expect(r.atualizadoEm).not.toBeNull();
  expect(s.m.has('geral')).toBe(true);
});

test('erro numa aba da Geral mantém a Geral guardada', async () => {
  const s = memoria();
  await carregarRegras(null, google({ G: GERAL }), s, 'G');
  const r = await carregarRegras(null, google({ G: { ...GERAL, Festas: 'data,nome,acao\n31/02/2027,X,incluir\n' } }), s, 'G');
  expect(r.regras.festasRemovidas).toEqual(['2027-08-10']);
});

test('sem internet e sem nada guardado usa as regras embutidas', async () => {
  const r = await carregarRegras(null, google({}), memoria(), 'G');
  expect(r.regras.penitencias.map(p => p.id)).toEqual(arquivo.penitencias.map(p => p.id));
  expect(r.atualizadoEm).toBeNull();
});

test('sem planilha configurada não acessa a internet', async () => {
  const f = google({ G: GERAL });
  await carregarRegras(null, f, memoria(), '');
  expect(f).not.toHaveBeenCalled();
});

test('missão escolhida: baixa só a planilha dela', async () => {
  const f = google({ G: GERAL, SP1: MISSAO, OUTRA: MISSAO });
  const r = await carregarRegras('Missão São Paulo', f, memoria(), 'G');
  const sp = r.regras.missoes.find(m => m.id === 'Missão São Paulo')!;
  expect(sp.festasExtras).toEqual([{ data: '2027-09-20', nome: 'Festa da Padroeira' }]);
  expect(sp.penitencias.map(p => p.titulo)).toEqual(['Terço pelas almas']);
  expect(f.mock.calls.some(([u]) => String(u).includes('OUTRA'))).toBe(false);
});

test('erro na planilha da missão mantém a versão guardada dela, e a Geral continua atualizando', async () => {
  const s = memoria();
  await carregarRegras('Missão São Paulo', google({ G: GERAL, SP1: MISSAO }), s, 'G');
  const geralNova = { ...GERAL, Penitencias: GERAL.Penitencias + 'Dormir no chão,dias da semana,sexta,,,\n' };
  const r = await carregarRegras('Missão São Paulo', google({ G: geralNova, SP1: { ...MISSAO, Penitencias: 'titulo,tipo\nX,talvez\n' } }), s, 'G');
  expect(r.regras.penitencias).toHaveLength(2);
  expect(r.regras.missoes[0].penitencias.map(p => p.titulo)).toEqual(['Terço pelas almas']);
});

test('internet que não responde desiste em 5 s', async () => {
  jest.useFakeTimers();
  const travada = (_: any, init: any) => new Promise<any>((_, rejeita) => init?.signal?.addEventListener('abort', () => rejeita(new Error('abort'))));
  const p = carregarRegras(null, travada as any, memoria(), 'G');
  await jest.advanceTimersByTimeAsync(5000);
  expect((await p).atualizadoEm).toBeNull();
  jest.useRealTimers();
});
