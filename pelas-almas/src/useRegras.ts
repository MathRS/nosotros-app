import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { carregarRegras, RegrasCarregadas } from './carregarRegras';
import { isoLocal, reagendar } from './notificacoes';
import { Missao, regrasDaMissao } from './regras';
import { proximosDias, salvarResumo } from './resumo';

// regras = gerais + missão escolhida; missao: null = ainda não escolheu, '' = nenhuma.
export type Carregado = RegrasCarregadas & { missao: string | null; missoes: Missao[] };

let carregando: Promise<Carregado> | null = null;
let carregadoNoDia = '';
const ouvintes = new Set<() => void>();

// Uma carga por dia (ou ao trocar de missão): baixa regras, atualiza widget/avisos e reagenda lembretes sem esperar.
export function carregar(agora = new Date()) {
  if (!carregando || carregadoNoDia !== isoLocal(agora)) {
    carregadoNoDia = isoLocal(agora);
    carregando = AsyncStorage.getItem('missao').then(async guardada => {
      const r = await carregarRegras(guardada);
      // '' = nenhuma; missão que saiu da lista (ou mudou de nome) volta a pedir escolha.
      const missao = guardada === '' || r.regras.missoes.some(m => m.id === guardada) ? guardada : null;
      const regras = regrasDaMissao(r.regras, missao);
      salvarResumo(proximosDias(regras, agora, 60));
      reagendar(regras).catch(() => {});
      return { ...r, regras, missao, missoes: r.regras.missoes };
    });
  }
  return carregando;
}

export async function escolherMissao(id: string) {
  await AsyncStorage.setItem('missao', id);
  carregando = null;
  ouvintes.forEach(f => f());
}

// Devolve as regras e o dia de hoje; recarrega num dia novo ou ao trocar de missão.
export function useRegras(): (Carregado & { hoje: Date }) | null {
  const [r, setR] = useState<(Carregado & { hoje: Date }) | null>(null);
  useEffect(() => {
    const atualizar = () => {
      const hoje = new Date();
      carregar(hoje).then(c => setR({ ...c, hoje }));
    };
    atualizar();
    ouvintes.add(atualizar);
    const s = AppState.addEventListener('change', e => e === 'active' && atualizar());
    return () => { ouvintes.delete(atualizar); s.remove(); };
  }, []);
  return r;
}
