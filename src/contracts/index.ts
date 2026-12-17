/** Entrypoint público dos contratos independentes de adapter (§56). */
export { APPLICATION_INFO_CHANNEL, assertApplicationInfo } from './application-info';
export type { ApplicationInfo } from './application-info';
export {
  ATENDIMENTO_CONFIGURACAO_OBTER_CHANNEL,
  ATENDIMENTO_CONFIGURACAO_SALVAR_CHANNEL,
  ATENDIMENTO_CARDAPIO_IMPORTAR_IMAGEM_CHANNEL,
  validarEntradaConfiguracaoAtendimento,
} from './configuracao-atendimento';
export type {
  EntradaConfiguracaoAtendimento,
  EstadoConfiguracaoAtendimento,
  ImagemCardapio,
  ImagemCardapioImportada,
} from './configuracao-atendimento';
export {
  IA_REMOVER_CREDENCIAL_CHANNEL,
  IA_SALVAR_CREDENCIAL_CHANNEL,
  IA_STATUS_CHANNEL,
  PROVEDORES_IA,
  validarEntradaCredencialIa,
  validarProvedorIa,
} from './configuracao-ia';
export {
  CONSUMER_CREDENCIAL_OBTER_CHANNEL,
  CONSUMER_CREDENCIAL_SALVAR_CHANNEL,
  validarEntradaCredenciaisConsumer,
} from './configuracao-consumer';
export type {
  CredencialFirebird,
  EntradaCredenciaisConsumer,
  EstadoConfiguracaoConsumer,
} from './configuracao-consumer';
export type {
  EntradaCredencialIa,
  EstadoConfiguracaoIa,
  EstadoCredencialIa,
  ProvedorIa,
} from './configuracao-ia';
export {
  eventoMensagemRecebidaSchema,
  mensagemSaidaAtendimentoSchema,
  validarEventoMensagemRecebida,
} from './canal-mensageria';
export type {
  CanalMensageria,
  ComprovanteEnvioMensageria,
  ErroContratoMensageria,
  ErroEnvioMensageria,
  EstadoCanalMensageria,
  EventoMensagemRecebida,
  MensagemSaidaAtendimento,
} from './canal-mensageria';
export type { PainelApi } from './painel-api';
export {
  consultaEventosParceiroConsumerSchema,
  validarConsultaEventosParceiroConsumer,
} from './eventos-parceiro-consumer';
export type { ConsultaEventosParceiroConsumer } from './eventos-parceiro-consumer';
export {
  detalhePedidoParceiroConsumerSchema,
  validarDetalhePedidoParceiroConsumer,
} from './detalhe-pedido-parceiro-consumer';
export type { DetalhePedidoParceiroConsumer } from './detalhe-pedido-parceiro-consumer';
export {
  retornoDetalheParceiroConsumerSchema,
  respostaRetornoDetalheParceiroConsumerSchema,
  validarRetornoDetalheParceiroConsumer,
  validarRespostaRetornoDetalheParceiroConsumer,
} from './retorno-detalhe-parceiro-consumer';
export type {
  RetornoDetalheParceiroConsumer,
  RespostaRetornoDetalheParceiroConsumer,
} from './retorno-detalhe-parceiro-consumer';
export {
  alteracaoStatusPedidoParceiroConsumerSchema,
  respostaStatusPedidoParceiroConsumerSchema,
  validarAlteracaoStatusPedidoParceiroConsumer,
  validarRespostaStatusPedidoParceiroConsumer,
} from './status-pedido-parceiro-consumer';
export type {
  AlteracaoStatusPedidoParceiroConsumer,
  RespostaStatusPedidoParceiroConsumer,
} from './status-pedido-parceiro-consumer';
export {
  CONSUMER_CONSULTAR_DRIVE_CHANNEL,
  CONSUMER_SINCRONIZAR_DRIVE_CHANNEL,
  CONSUMER_VALIDAR_RESTAURACAO_CHANNEL,
  CONSUMER_VALIDAR_DOWNLOAD_CHANNEL,
  CONSUMER_DIAGNOSTICAR_CHANNEL,
  CONSUMER_IMPORTAR_SNAPSHOT_CHANNEL,
  CONSUMER_LISTAR_CLIENTES_CHANNEL,
  CONSUMER_LISTAR_PRODUTOS_CHANNEL,
  CONSUMER_OBTER_PERFIL_CLIENTE_CHANNEL,
  validarEnvioTesteWhatsapp,
  validarIdRegistroConsumer,
  validarLinkDrive,
  WHATSAPP_DESCONECTAR_CHANNEL,
  WHATSAPP_ENVIAR_TESTE_CHANNEL,
  WHATSAPP_INICIAR_CHANNEL,
  WHATSAPP_STATUS_CHANNEL,
} from './operacoes-integracoes';
export type {
  BackupDrive,
  ClienteConsumer,
  CompraClienteConsumer,
  ComprovanteEnvioTeste,
  DiagnosticoFirebird,
  EnvioTesteWhatsapp,
  EstadoWhatsapp,
  FalhaOperacao,
  ItemCompraClienteConsumer,
  ListaProjetadaConsumer,
  MovimentacaoContaClienteConsumer,
  PerfilClienteConsumer,
  ProdutoConsumer,
  ReferenciaSnapshotConsumer,
  ResultadoOperacao,
  RestauracaoConsumer,
  SnapshotConsumerDrive,
  SnapshotConsumerImportado,
  StatusWhatsapp,
  ValidacaoDownloadDrive,
} from './operacoes-integracoes';
export type {
  ConfiguracaoAtendimentoLoja,
  FalhaPersistenciaAtendimento,
  FilaSaidaAtendimento,
  MotivoProcessamentoPendente,
  PersistenciaAtendimento,
  ProcessamentoPendenteAtendimento,
  ResultadoProcessamentoEvento,
  ResultadoEnvioSaida,
  StatusReservaEvento,
  TransacaoAtendimento,
} from './persistencia-atendimento';
