import * as Notifications from 'expo-notifications';
import { Regras, penitenciasDoDia } from './regras';

export type Lembrete = { quando: Date; texto: string };

// Data local no formato YYYY-MM-DD.
export const isoLocal = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const emHora = (dia: Date, hora: string) => {
  const [h, m] = hora.split(':').map(Number);
  return new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), h, m);
};

export function notificacoesProximas(regras: Regras, inicio: Date, max = 60): Lembrete[] {
  const lista: Lembrete[] = [];
  for (let i = 0; i < 60; i++) {
    const dia = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i);
    const amanha = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + 1);
    const hoje = penitenciasDoDia(isoLocal(dia), regras);
    const festaAmanha = penitenciasDoDia(isoLocal(amanha), regras).festa;
    for (const p of regras.penitencias) {
      const n = p.notificacao;
      if (n && hoje.penitencias.some(x => x.id === p.id) && (!n.diasSemana || n.diasSemana.includes(dia.getDay())))
        lista.push({ quando: emHora(dia, n.hora), texto: n.texto });
      if (p.notificacaoVespera && festaAmanha)
        lista.push({ quando: emHora(dia, p.notificacaoVespera.hora), texto: p.notificacaoVespera.texto.replace('{festa}', festaAmanha.nome) });
    }
  }
  return lista.filter(n => n.quando > inicio).sort((a, b) => +a.quando - +b.quando).slice(0, max);
}

// Cancela tudo e agenda de novo: chamado sempre que o app abre ou as regras mudam.
export async function reagendar(regras: Regras) {
  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return;
  await Notifications.setNotificationChannelAsync('lembretes', { name: 'Lembretes', importance: Notifications.AndroidImportance.DEFAULT });
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const n of notificacoesProximas(regras, new Date())) {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Pelas Almas', body: n.texto },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.quando, channelId: 'lembretes' },
    });
  }
}
