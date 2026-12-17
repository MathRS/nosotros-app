import { useEffect, useState } from 'react';
import { AppState, Linking, Platform, Pressable, StyleSheet, Switch } from 'react-native';

import Compartilhado from '../../modules/compartilhado';
import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';

const PASSOS_IOS = [
  'Abra o app Atalhos e toque em "Automação".',
  'Toque em "+" (Nova automação) e escolha "App".',
  'Toque em "Escolher", selecione o app (ex.: Instagram) e marque "For aberto".',
  'Marque "Executar imediatamente" e toque em "Seguinte".',
  'Toque em "Nova ação em branco", busque "Avisar penitência" (Pelas Almas) e conclua.',
  'Repita para cada app que você quer evitar. Nos dias sem restrição, a ação não faz nada.',
];

function Botao({ titulo, onPress }: { titulo: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.7 }}>
      <ThemedView type="backgroundSelected" style={styles.botao}>
        <ThemedText type="smallBold">{titulo}</ThemedText>
      </ThemedView>
    </Pressable>
  );
}

function AvisosIos() {
  return (
    <>
      <ThemedText>Para receber um aviso quando abrir um app nos dias de penitência, crie uma automação no app Atalhos:</ThemedText>
      {PASSOS_IOS.map((p, i) => <ThemedText key={i}>{i + 1}. {p}</ThemedText>)}
      <Botao titulo="Abrir o app Atalhos" onPress={() => Linking.openURL('shortcuts://')} />
    </>
  );
}

function AvisosAndroid() {
  const [acesso, setAcesso] = useState(false);
  const [alarme, setAlarme] = useState(true);
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [apps] = useState(() => Compartilhado?.listarApps?.() ?? []);

  useEffect(() => {
    const atualizar = () => {
      setAcesso(Compartilhado?.temAcessoUso?.() ?? false);
      setAlarme(Compartilhado?.temAlarmeExato?.() ?? true);
      // Reavalia o monitor de hoje depois que a pessoa volta das configurações.
      Compartilhado?.salvarAppsEscolhidos?.(Compartilhado?.appsEscolhidos?.() ?? []);
    };
    atualizar();
    setEscolhidos(Compartilhado?.appsEscolhidos?.() ?? []);
    const s = AppState.addEventListener('change', e => e === 'active' && atualizar());
    return () => s.remove();
  }, []);

  const alternar = (pacote: string, ligado: boolean) => {
    const novos = ligado ? [...escolhidos, pacote] : escolhidos.filter(p => p !== pacote);
    setEscolhidos(novos);
    Compartilhado?.salvarAppsEscolhidos?.(novos);
  };

  return (
    <>
      <ThemedText>1. Permita que o Pelas Almas veja qual app está aberto:</ThemedText>
      {acesso
        ? <ThemedText type="smallBold">Acesso ao uso permitido ✓</ThemedText>
        : <Botao titulo="Permitir acesso ao uso" onPress={() => Compartilhado?.abrirConfigAcessoUso?.()} />}
      <ThemedText>2. Escolha os apps que você quer evitar nos dias de penitência:</ThemedText>
      {apps.map(a => (
        <ThemedView key={a.pacote} style={styles.linha}>
          <ThemedText style={{ flex: 1 }}>{a.nome}</ThemedText>
          <Switch accessibilityLabel={a.nome} value={escolhidos.includes(a.pacote)} onValueChange={v => alternar(a.pacote, v)} />
        </ThemedView>
      ))}
      <ThemedText>3. Permita que o aviso ligue sozinho à meia-noite:</ThemedText>
      {alarme
        ? <ThemedText type="smallBold">Alarmes permitidos ✓</ThemedText>
        : <Botao titulo="Permitir alarmes" onPress={() => Compartilhado?.abrirConfigAlarme?.()} />}
      <ThemedText type="small" themeColor="textSecondary">
        Nos dias de penitência, uma notificação fixa mostra que o aviso está ativo.
      </ThemedText>
    </>
  );
}

export default function Avisos() {
  return (
    <Tela>
      <ThemedText type="subtitle">Configurar avisos</ThemedText>
      {Platform.OS === 'ios' ? <AvisosIos /> : <AvisosAndroid />}
    </Tela>
  );
}

const styles = StyleSheet.create({
  botao: { padding: Spacing.three, borderRadius: Spacing.three, alignItems: 'center' },
  linha: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
