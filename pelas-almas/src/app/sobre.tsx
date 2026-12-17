import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { useRegras } from '@/useRegras';

export default function Sobre() {
  const r = useRegras();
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
    </Tela>
  );
}
