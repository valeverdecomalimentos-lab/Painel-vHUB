/** Entrypoint público dos contratos independentes de adapter (§56). */
export { APPLICATION_INFO_CHANNEL, assertApplicationInfo } from './application-info';
export type { ApplicationInfo } from './application-info';
export { eventoMensagemRecebidaSchema, validarEventoMensagemRecebida } from './canal-mensageria';
export type {
  CanalMensageria,
  ErroContratoMensageria,
  ErroEnvioMensageria,
  EstadoCanalMensageria,
  EventoMensagemRecebida,
  MensagemSaidaAtendimento,
} from './canal-mensageria';
export type { PainelApi } from './painel-api';
export type {
  ConfiguracaoAtendimentoLoja,
  FalhaPersistenciaAtendimento,
  MotivoProcessamentoPendente,
  PersistenciaAtendimento,
  ProcessamentoPendenteAtendimento,
  ResultadoProcessamentoEvento,
  StatusReservaEvento,
  TransacaoAtendimento,
} from './persistencia-atendimento';
