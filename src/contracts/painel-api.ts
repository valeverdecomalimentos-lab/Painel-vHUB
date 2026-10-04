import type { ApplicationInfo } from './application-info';
import type { EntradaCredencialIa, EstadoConfiguracaoIa, ProvedorIa } from './configuracao-ia';
import type {
  EntradaConfiguracaoAtendimento,
  EstadoConfiguracaoAtendimento,
} from './configuracao-atendimento';
import type {
  BackupDrive,
  ComprovanteEnvioTeste,
  DiagnosticoFirebird,
  EnvioTesteWhatsapp,
  ResultadoOperacao,
  RestauracaoConsumer,
  SnapshotConsumerDrive,
  StatusWhatsapp,
  ValidacaoDownloadDrive,
} from './operacoes-integracoes';

export type PainelApi = Readonly<{
  applicationInfo: () => Promise<ApplicationInfo>;
  atendimento: Readonly<{
    configuracao: () => Promise<ResultadoOperacao<EstadoConfiguracaoAtendimento>>;
    salvarConfiguracao: (
      entrada: EntradaConfiguracaoAtendimento,
    ) => Promise<ResultadoOperacao<EstadoConfiguracaoAtendimento>>;
  }>;
  configuracaoIa: Readonly<{
    status: () => Promise<ResultadoOperacao<EstadoConfiguracaoIa>>;
    salvar: (entrada: EntradaCredencialIa) => Promise<ResultadoOperacao<EstadoConfiguracaoIa>>;
    remover: (provedor: ProvedorIa) => Promise<ResultadoOperacao<EstadoConfiguracaoIa>>;
  }>;
  whatsapp: Readonly<{
    status: () => Promise<StatusWhatsapp>;
    iniciar: () => Promise<ResultadoOperacao<StatusWhatsapp>>;
    desconectar: () => Promise<ResultadoOperacao<StatusWhatsapp>>;
    enviarTeste: (entrada: EnvioTesteWhatsapp) => Promise<ResultadoOperacao<ComprovanteEnvioTeste>>;
    aoMudarStatus: (ouvinte: (status: StatusWhatsapp) => void) => () => void;
  }>;
  consumer: Readonly<{
    diagnosticar: () => Promise<DiagnosticoFirebird>;
    consultarDrive: (link: string) => Promise<ResultadoOperacao<BackupDrive>>;
    validarDownload: (link: string) => Promise<ResultadoOperacao<ValidacaoDownloadDrive>>;
    sincronizarDrive: (link: string) => Promise<ResultadoOperacao<SnapshotConsumerDrive>>;
    validarRestauracao: () => Promise<ResultadoOperacao<RestauracaoConsumer>>;
  }>;
}>;
