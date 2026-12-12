import type { ApplicationInfo } from './application-info';
import type { ApiCampanhas } from './campanhas';
import type { PreviaPedido } from './previa-pedido';
import type {
  PedidoAtendimentoOperacional,
  EntradaImpressaoPedido,
  EntradaRevisaoPedido,
} from './pedidos-atendimento';
import type {
  ConsultaPedidosAtendimento,
  EntradaEdicaoPedido,
  MovimentoPedidoAtendimento,
} from './gestao-pedidos-atendimento';
import type { ConfiguracaoIaPedido } from './ia-pedido';
import type { ModeloGemini } from './modelos-ia';
import type { ResultadoTesteIa } from './diagnostico-ia';
import type {
  PerfilLoja,
  EstadoPerfilLoja,
  ResultadoImpressaoCardapio,
  ImpressoraDisponivel,
} from './perfil-loja';
import type {
  ConversaSuspensaAtendimento,
  EntradaRetomadaBot,
  ComprovanteRetomadaBot,
  ComprovanteAssuncaoAtendimento,
} from './controle-conversas-atendimento';
import type { ConfiguracaoMonitorConsumer, EstadoMonitorConsumer } from './monitoramento-consumer';
import type { EntradaCredencialIa, EstadoConfiguracaoIa, ProvedorIa } from './configuracao-ia';
import type {
  EstadoCredencialParceiroConsumer,
  EmissaoCredencialParceiroConsumer,
  EstadoServicoParceiroConsumer,
} from './configuracao-parceiro-consumer';
import type { EstadoCatalogoConsumer } from './catalogo-exportado-consumer';
import type {
  EntradaPublicacaoAtendimentoConsumer,
  ResumoPublicacaoAtendimentoConsumer,
  ComprovantePublicacaoAtendimentoConsumer,
  EstadoPublicacaoAtendimentoConsumer,
} from './publicacao-atendimento-consumer';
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
  campanhas: ApiCampanhas;
  pedidos: Readonly<{
    previa: (
      referencia: Readonly<{ id: string; revisao: number }>,
    ) => Promise<ResultadoOperacao<PreviaPedido>>;
    listar: (
      consulta?: ConsultaPedidosAtendimento,
    ) => Promise<ResultadoOperacao<readonly PedidoAtendimentoOperacional[]>>;
    editar: (
      entrada: EntradaEdicaoPedido,
    ) => Promise<ResultadoOperacao<PedidoAtendimentoOperacional>>;
    historico: (
      referencia: Readonly<{ id: string; revisao: number }>,
    ) => Promise<ResultadoOperacao<readonly MovimentoPedidoAtendimento[]>>;
    revisar: (
      entrada: EntradaRevisaoPedido,
    ) => Promise<ResultadoOperacao<PedidoAtendimentoOperacional>>;
    imprimir: (
      entrada: EntradaImpressaoPedido,
    ) => Promise<ResultadoOperacao<ResultadoImpressaoCardapio>>;
  }>;
  applicationInfo: () => Promise<ApplicationInfo>;
  loja: Readonly<{
    impressoras: () => Promise<ResultadoOperacao<readonly ImpressoraDisponivel[]>>;
    perfil: () => Promise<ResultadoOperacao<EstadoPerfilLoja>>;
    salvarPerfil: (entrada: PerfilLoja) => Promise<ResultadoOperacao<EstadoPerfilLoja>>;
    importarLogo: () => Promise<ResultadoOperacao<ImagemCardapioImportada | null>>;
    imprimirCardapio: () => Promise<ResultadoOperacao<ResultadoImpressaoCardapio>>;
  }>;
  atendimento: Readonly<{
    conversasSuspensas: () => Promise<ResultadoOperacao<readonly ConversaSuspensaAtendimento[]>>;
    retomarBot: (entrada: EntradaRetomadaBot) => Promise<ResultadoOperacao<ComprovanteRetomadaBot>>;
    assumirAtendimento: (
      entrada: EntradaRetomadaBot,
    ) => Promise<ResultadoOperacao<ComprovanteAssuncaoAtendimento>>;
    configuracao: () => Promise<ResultadoOperacao<EstadoConfiguracaoAtendimento>>;
    importarImagemCardapio: () => Promise<ResultadoOperacao<ImagemCardapioImportada | null>>;
    salvarConfiguracao: (
      entrada: EntradaConfiguracaoAtendimento,
    ) => Promise<ResultadoOperacao<EstadoConfiguracaoAtendimento>>;
  }>;
  configuracaoIa: Readonly<{
    pedido: () => Promise<ResultadoOperacao<ConfiguracaoIaPedido>>;
    salvarPedido: (
      entrada: ConfiguracaoIaPedido,
    ) => Promise<ResultadoOperacao<ConfiguracaoIaPedido>>;
    testarPedido: () => Promise<ResultadoOperacao<ResultadoTesteIa>>;
    modelosGemini: () => Promise<ResultadoOperacao<readonly ModeloGemini[]>>;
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
    estadoPedido: (
      id: string,
    ) => Promise<ResultadoOperacao<EstadoPublicacaoAtendimentoConsumer | null>>;
    prepararPedido: (
      entrada: EntradaPublicacaoAtendimentoConsumer,
    ) => Promise<ResultadoOperacao<ResumoPublicacaoAtendimentoConsumer>>;
    publicarPedido: (
      entrada: EntradaPublicacaoAtendimentoConsumer,
    ) => Promise<ResultadoOperacao<ComprovantePublicacaoAtendimentoConsumer>>;
    estadoCatalogo: () => Promise<ResultadoOperacao<EstadoCatalogoConsumer | null>>;
    importarCatalogo: () => Promise<ResultadoOperacao<EstadoCatalogoConsumer | null>>;
    estadoParceiro: () => Promise<ResultadoOperacao<EstadoCredencialParceiroConsumer>>;
    emitirTokenParceiro: () => Promise<ResultadoOperacao<EmissaoCredencialParceiroConsumer>>;
    servicoParceiro: () => Promise<ResultadoOperacao<EstadoServicoParceiroConsumer>>;
    iniciarServicoParceiro: () => Promise<ResultadoOperacao<EstadoServicoParceiroConsumer>>;
    pararServicoParceiro: () => Promise<ResultadoOperacao<EstadoServicoParceiroConsumer>>;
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
