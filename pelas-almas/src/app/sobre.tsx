import { Tela } from '@/components/tela';
import { ThemedText } from '@/components/themed-text';
import { festasComAjustes } from '@/regras';
import { useRegras } from '@/useRegras';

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
