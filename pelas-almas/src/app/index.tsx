import { Link } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { isoLocal } from '@/notificacoes';
import { penitenciasDoDia } from '@/regras';
import { useRegras } from '@/useRegras';

export default function Hoje() {
  const r = useRegras();
  const hoje = r?.hoje ?? new Date();
  const dia = r && penitenciasDoDia(isoLocal(hoje), r.regras);
  return (
    <Tela>
      <ThemedText type="smallBold" themeColor="textSecondary">
        {hoje.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
      </ThemedText>
      <ThemedText type="subtitle">Penitências de hoje</ThemedText>
      {r?.missao === null && r.missoes.length > 0 && (
        <Link href="/sobre" asChild>
          <Pressable accessibilityRole="link">
            <ThemedView type="backgroundSelected" style={styles.cartao}>
              <ThemedText type="smallBold">Escolha sua missão</ThemedText>
              <ThemedText type="small">Para ver as festas e penitências próprias dela. Toque aqui.</ThemedText>
            </ThemedView>
          </Pressable>
        </Link>
      )}
      {dia?.festa && (
        <ThemedView type="backgroundSelected" style={styles.cartao}>
          <ThemedText type="smallBold">{dia.festa.grau === 'solenidade' ? 'Solenidade' : 'Festa'}</ThemedText>
          <ThemedText>{dia.festa.nome}</ThemedText>
        </ThemedView>
      )}
      {dia?.penitencias.map(p => (
        <ThemedView key={p.id} type="backgroundElement" style={styles.cartao}>
          <ThemedText>{p.titulo}</ThemedText>
          {p.texto && <ThemedText type="small" themeColor="textSecondary">{p.texto}</ThemedText>}
        </ThemedView>
      ))}
      <ThemedText type="small" themeColor="textSecondary">Pelas almas.</ThemedText>
    </Tela>
  );
}

const styles = StyleSheet.create({ cartao: { padding: Spacing.three, borderRadius: Spacing.three, gap: Spacing.one } });
