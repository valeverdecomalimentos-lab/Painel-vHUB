/** Entrypoint público dos contratos independentes de adapter (§56). */
export { APPLICATION_INFO_CHANNEL, assertApplicationInfo } from './application-info';
export type { ApplicationInfo } from './application-info';
export {
  ATENDIMENTO_CONFIGURACAO_OBTER_CHANNEL,
  ATENDIMENTO_CONFIGURACAO_SALVAR_CHANNEL,
  validarEntradaConfiguracaoAtendimento,
} from './configuracao-atendimento';
export type {
  EntradaConfiguracaoAtendimento,
  EstadoConfiguracaoAtendimento,
} from './configuracao-atendimento';
export {
  IA_REMOVER_CREDENCIAL_CHANNEL,
  IA_SALVAR_CREDENCIAL_CHANNEL,
  IA_STATUS_CHANNEL,
  PROVEDORES_IA,
  validarEntradaCredencialIa,
  validarProvedorIa,
} from './configuracao-ia';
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
  CONSUMER_CONSULTAR_DRIVE_CHANNEL,
  CONSUMER_SINCRONIZAR_DRIVE_CHANNEL,
  CONSUMER_VALIDAR_RESTAURACAO_CHANNEL,
  CONSUMER_VALIDAR_DOWNLOAD_CHANNEL,
  CONSUMER_DIAGNOSTICAR_CHANNEL,
  validarEnvioTesteWhatsapp,
  validarLinkDrive,
  WHATSAPP_DESCONECTAR_CHANNEL,
  WHATSAPP_ENVIAR_TESTE_CHANNEL,
  WHATSAPP_INICIAR_CHANNEL,
  WHATSAPP_STATUS_CHANNEL,
} from './operacoes-integracoes';
export type {
  BackupDrive,
  ComprovanteEnvioTeste,
  DiagnosticoFirebird,
  EnvioTesteWhatsapp,
  EstadoWhatsapp,
  FalhaOperacao,
  ResultadoOperacao,
  RestauracaoConsumer,
  SnapshotConsumerDrive,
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
