import { useEffect, useState } from 'react';

import { carregarRegras, RegrasCarregadas } from './carregarRegras';
import { reagendar } from './notificacoes';
import { proximosDias, salvarResumo } from './resumo';

let carregando: Promise<RegrasCarregadas> | null = null;

// Uma carga por abertura do app: baixa regras, reagenda lembretes e atualiza widget/avisos.
function carregar() {
  carregando ??= carregarRegras().then(async r => {
    salvarResumo(proximosDias(r.regras, new Date(), 60));
    await reagendar(r.regras).catch(() => {});
    return r;
  });
  return carregando;
}

export function useRegras(): RegrasCarregadas | null {
  const [r, setR] = useState<RegrasCarregadas | null>(null);
  useEffect(() => { carregar().then(setR); }, []);
  return r;
}
