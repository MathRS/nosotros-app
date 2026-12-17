import AsyncStorage from '@react-native-async-storage/async-storage';
import embutidas from '../../regras/regras.json';
import { Regras, validarRegras } from './regras';

export const URL_REGRAS = 'https://raw.githubusercontent.com/mathrs/nosotros-app/main/regras/regras.json';
type Armazenamento = { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> };
export type RegrasCarregadas = { regras: Regras; atualizadoEm: string | null };

export async function carregarRegras(fetchFn: typeof fetch = fetch, storage: Armazenamento = AsyncStorage): Promise<RegrasCarregadas> {
  try {
    // Rede lenta não pode deixar a tela em branco: desiste em 5 s.
    const controle = new AbortController();
    const limite = setTimeout(() => controle.abort(), 5000);
    const resp = await fetchFn(URL_REGRAS, { cache: 'no-store', signal: controle.signal }).finally(() => clearTimeout(limite));
    const regras = resp.ok ? validarRegras(await resp.json()) : null;
    if (regras) {
      const novo = { regras, atualizadoEm: new Date().toISOString() };
      await storage.setItem('regras', JSON.stringify(novo));
      return novo;
    }
  } catch {
    // sem internet: segue com o que estiver guardado
  }
  try {
    const guardado = JSON.parse((await storage.getItem('regras')) ?? 'null');
    const regras = validarRegras(guardado?.regras);
    if (regras) return { regras, atualizadoEm: guardado.atualizadoEm ?? null };
  } catch {
    // cache corrompido: usa as embutidas
  }
  return { regras: validarRegras(embutidas)!, atualizadoEm: null };
}
