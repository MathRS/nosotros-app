import { requireOptionalNativeModule } from 'expo';

type App = { pacote: string; nome: string };
type Compartilhado = {
  salvarResumo(json: string): void;
  // Só Android:
  listarApps?(): App[];
  appsEscolhidos?(): string[];
  salvarAppsEscolhidos?(pacotes: string[]): void;
  temAcessoUso?(): boolean;
  abrirConfigAcessoUso?(): void;
  temAlarmeExato?(): boolean;
  abrirConfigAlarme?(): void;
};

// null no Jest e na web: as chamadas viram no-op.
export default requireOptionalNativeModule<Compartilhado>('Compartilhado');
