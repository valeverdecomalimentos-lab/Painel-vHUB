import type { ApplicationInfo } from './application-info';
import type {
  ConversaSuspensaAtendimento,
  EntradaRetomadaBot,
  ComprovanteRetomadaBot,
} from './controle-conversas-atendimento';
import type { ConfiguracaoMonitorConsumer, EstadoMonitorConsumer } from './monitoramento-consumer';
import type { EntradaCredencialIa, EstadoConfiguracaoIa, ProvedorIa } from './configuracao-ia';
import type {
  EntradaConfiguracaoAtendimento,
  EstadoConfiguracaoAtendimento,
  ImagemCardapioImportada,
} from './configuracao-atendimento';
import type {
  EntradaCredenciaisConsumer,
  EstadoConfiguracaoConsumer,
} from './configuracao-consumer';
import type {
  BackupDrive,
  ClienteConsumer,
  ComprovanteEnvioTeste,
  DiagnosticoFirebird,
  EnvioTesteWhatsapp,
  ResultadoOperacao,
  RestauracaoConsumer,
  ListaProjetadaConsumer,
  PerfilClienteConsumer,
  ProdutoConsumer,
  SnapshotConsumerDrive,
  SnapshotConsumerImportado,
  StatusWhatsapp,
  ValidacaoDownloadDrive,
} from './operacoes-integracoes';

export type PainelApi = Readonly<{
  applicationInfo: () => Promise<ApplicationInfo>;
  atendimento: Readonly<{
    conversasSuspensas: () => Promise<ResultadoOperacao<readonly ConversaSuspensaAtendimento[]>>;
    retomarBot: (entrada: EntradaRetomadaBot) => Promise<ResultadoOperacao<ComprovanteRetomadaBot>>;
    configuracao: () => Promise<ResultadoOperacao<EstadoConfiguracaoAtendimento>>;
    importarImagemCardapio: () => Promise<ResultadoOperacao<ImagemCardapioImportada | null>>;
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
    monitoramento: () => Promise<ResultadoOperacao<EstadoMonitorConsumer>>;
    salvarMonitoramento: (
      entrada: ConfiguracaoMonitorConsumer,
    ) => Promise<ResultadoOperacao<EstadoMonitorConsumer>>;
    verificarAtualizacao: () => Promise<ResultadoOperacao<EstadoMonitorConsumer>>;
    credencial: () => Promise<ResultadoOperacao<EstadoConfiguracaoConsumer>>;
    diagnosticar: () => Promise<DiagnosticoFirebird>;
    importarSnapshot: () => Promise<ResultadoOperacao<SnapshotConsumerImportado>>;
    listarClientes: () => Promise<ResultadoOperacao<ListaProjetadaConsumer<ClienteConsumer>>>;
    listarProdutos: () => Promise<ResultadoOperacao<ListaProjetadaConsumer<ProdutoConsumer>>>;
    obterPerfilCliente: (id: number) => Promise<ResultadoOperacao<PerfilClienteConsumer>>;
    consultarDrive: (link: string) => Promise<ResultadoOperacao<BackupDrive>>;
    validarDownload: (link: string) => Promise<ResultadoOperacao<ValidacaoDownloadDrive>>;
    sincronizarDrive: (link: string) => Promise<ResultadoOperacao<SnapshotConsumerDrive>>;
    salvarCredencial: (
      entrada: EntradaCredenciaisConsumer,
    ) => Promise<ResultadoOperacao<EstadoConfiguracaoConsumer>>;
    validarRestauracao: () => Promise<ResultadoOperacao<RestauracaoConsumer>>;
  }>;
}>;
