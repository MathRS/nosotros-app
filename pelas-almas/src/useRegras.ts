import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { carregarRegras, RegrasCarregadas } from './carregarRegras';
import { isoLocal, reagendar } from './notificacoes';
import { proximosDias, salvarResumo } from './resumo';

let carregando: Promise<RegrasCarregadas> | null = null;
let carregadoNoDia = '';

// Uma carga por dia: baixa regras, atualiza widget/avisos e reagenda lembretes (sem esperar por eles).
export function carregar(agora = new Date()) {
  if (!carregando || carregadoNoDia !== isoLocal(agora)) {
    carregadoNoDia = isoLocal(agora);
    carregando = carregarRegras().then(r => {
      salvarResumo(proximosDias(r.regras, agora, 60));
      reagendar(r.regras).catch(() => {});
      return r;
    });
  }
  return carregando;
}

// Devolve as regras e o dia de hoje; recarrega quando o app volta ao primeiro plano num dia novo.
export function useRegras(): (RegrasCarregadas & { hoje: Date }) | null {
  const [r, setR] = useState<(RegrasCarregadas & { hoje: Date }) | null>(null);
  useEffect(() => {
    const atualizar = () => {
      const hoje = new Date();
      carregar(hoje).then(c => setR({ ...c, hoje }));
    };
    atualizar();
    const s = AppState.addEventListener('change', e => e === 'active' && atualizar());
    return () => s.remove();
  }, []);
  return r;
}
