import type { ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function Tela({ children }: { children: ReactNode }) {
  const safe = useSafeAreaInsets();
  const insets = { ...safe, bottom: safe.bottom + BottomTabInset + Spacing.three };
  const theme = useTheme();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.background }}
      contentInset={insets}
      contentContainerStyle={[styles.conteudo, Platform.OS === 'android' && { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <ThemedView style={styles.coluna}>{children}</ThemedView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  conteudo: { flexDirection: 'row', justifyContent: 'center' },
  coluna: { maxWidth: MaxContentWidth, flexGrow: 1, gap: Spacing.three, padding: Spacing.four },
});
