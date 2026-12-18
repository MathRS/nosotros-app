import AsyncStorage from '@react-native-async-storage/async-storage';
import embutidas from '../../regras/regras.json';
import { ID_PLANILHA_GERAL } from './config';
import { lerCsv } from './csv';
import { idDaPlanilha, lerFestas, lerMissoes, lerPenitencias } from './planilhas';
import { Missao, Regras, validarRegras } from './regras';

type Armazenamento = { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> };
export type RegrasCarregadas = { regras: Regras; atualizadoEm: string | null };

// Uma aba como CSV. Rede lenta não pode deixar a tela em branco: desiste em 5 s.
async function baixarAba(fetchFn: typeof fetch, id: string, aba: string) {
  const controle = new AbortController();
  const limite = setTimeout(() => controle.abort(), 5000);
  const url = `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(aba)}`;
  const resp = await fetchFn(url, { cache: 'no-store', signal: controle.signal }).finally(() => clearTimeout(limite));
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return lerCsv(await resp.text());
}

// Baixa e valida; se falhar (rede ou planilha com erro), devolve a última versão boa guardada.
async function comReserva<T>(storage: Armazenamento, chave: string, baixar: () => Promise<T | null>, validar: (x: any) => T | null) {
  try {
    const novo = await baixar();
    if (novo) {
      const atualizadoEm = new Date().toISOString();
      await storage.setItem(chave, JSON.stringify({ valor: novo, atualizadoEm }));
      return { valor: novo, atualizadoEm };
    }
  } catch {
    // sem internet: segue com o que estiver guardado
  }
  try {
    const g = JSON.parse((await storage.getItem(chave)) ?? 'null');
    const valor = g && validar(g.valor);
    if (valor) return { valor, atualizadoEm: g.atualizadoEm as string };
  } catch {
    // guardado corrompido
  }
  return null;
}

export async function carregarRegras(
  missao: string | null,
  fetchFn: typeof fetch = fetch,
  storage: Armazenamento = AsyncStorage,
  idGeral = ID_PLANILHA_GERAL,
): Promise<RegrasCarregadas> {
  const geral = await comReserva(storage, 'geral', async () => {
    if (!idGeral) return null;
    const [pen, festas, missoes] = await Promise.all(['Penitencias', 'Festas', 'Missoes'].map(a => baixarAba(fetchFn, idGeral, a)));
    const f = lerFestas(festas);
    return f && validarRegras({ ano: new Date().getFullYear(), penitencias: lerPenitencias(pen), ...f, missoes: lerMissoes(missoes) });
  }, validarRegras);
  const r: RegrasCarregadas = geral ? { regras: geral.valor, atualizadoEm: geral.atualizadoEm } : { regras: validarRegras(embutidas)!, atualizadoEm: null };

  const m = r.regras.missoes.find(x => x.id === missao);
  const id = m?.link && idDaPlanilha(m.link);
  if (!m || !id) return r;
  const validarMissao = (x: any) => validarRegras({ ano: 0, penitencias: [{ id: '-', titulo: '-', tipo: 'sempre' }], missoes: [x] })?.missoes[0] ?? null;
  const daMissao = await comReserva(storage, `missao:${m.id}`, async () => {
    const [pen, festas] = await Promise.all(['Penitencias', 'Festas'].map(a => baixarAba(fetchFn, id, a)));
    const penitencias = lerPenitencias(pen);
    const f = lerFestas(festas);
    return penitencias && f ? validarMissao({ ...m, penitencias, ...f }) : null;
  }, validarMissao);
  if (!daMissao) return r;
  const missoes: Missao[] = r.regras.missoes.map(x => (x.id === m.id ? { ...daMissao.valor, link: m.link } : x));
  return { ...r, regras: { ...r.regras, missoes } };
}
