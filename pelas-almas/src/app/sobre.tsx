import { Pressable, StyleSheet } from 'react-native';

import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { festasComAjustes } from '@/regras';
import { escolherMissao, useRegras } from '@/useRegras';

export default function Sobre() {
  const r = useRegras();
  const ano = r?.hoje.getFullYear();
  const festas = r && ano ? festasComAjustes(ano, r.regras) : [];
  return (
    <Tela>
      <ThemedText type="subtitle">Pelas Almas</ThemedText>
      <ThemedText>Lembretes das penitências pelas almas — Jovens Sarados.</ThemedText>
      {r && <ThemedText>Regras de {r.regras.ano}</ThemedText>}
      {r && (
        <ThemedText type="small" themeColor="textSecondary">
          Atualizadas em {r.atualizadoEm ? new Date(r.atualizadoEm).toLocaleString('pt-BR') : 'versão do app'}
        </ThemedText>
      )}
      {r && r.missoes.length > 0 && (
        <>
          <ThemedText type="smallBold">Sua missão</ThemedText>
          {[{ id: '', nome: 'Nenhuma (só regras gerais)' }, ...r.missoes].map(m => {
            const escolhida = r.missao === m.id;
            return (
              <Pressable key={m.id} accessibilityRole="radio" accessibilityState={{ checked: escolhida }} onPress={() => escolherMissao(m.id)}>
                <ThemedView type={escolhida ? 'backgroundSelected' : 'backgroundElement'} style={styles.opcao}>
                  <ThemedText>{escolhida ? '● ' : '○ '}{m.nome}</ThemedText>
                </ThemedView>
              </Pressable>
            );
          })}
        </>
      )}
      {r && <ThemedText type="smallBold">Festas e solenidades de {ano} (doces liberados)</ThemedText>}
      {festas.map(f => (
        <ThemedText key={f.data + f.nome} type="small">
          {f.data.slice(8, 10)}/{f.data.slice(5, 7)} — {f.nome}
          <ThemedText type="small" themeColor="textSecondary"> · {f.grau}</ThemedText>
        </ThemedText>
      ))}
    </Tela>
  );
}

const styles = StyleSheet.create({ opcao: { padding: Spacing.three, borderRadius: Spacing.three } });
