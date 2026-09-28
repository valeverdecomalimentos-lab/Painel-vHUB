import type { ConfiguracaoMenuAtendimento, ConversaAtendimento } from '@domains/index';
import type { Result } from '@shared/result';
import type { EventoMensagemRecebida, MensagemSaidaAtendimento } from './canal-mensageria';

export type ConfiguracaoAtendimentoLoja = Readonly<{
  menu: ConfiguracaoMenuAtendimento;
  duracaoConversaMs?: number;
  comandosMenu?: readonly string[];
}>;

export type StatusReservaEvento = 'reservado' | 'duplicado';

export type MotivoProcessamentoPendente = 'classificar_intencao' | 'aguardar_ferramenta';

export type ProcessamentoPendenteAtendimento = Readonly<{
  lojaId: string;
  contatoId: string;
  correlacao: string;
  motivo: MotivoProcessamentoPendente;
  criadoEmMs: number;
}>;

export type ResultadoProcessamentoEvento =
  | 'menu_enfileirado'
  | 'opt_out_registrado'
  | 'encaminhado_para_intencao'
  | 'aguardando_ferramenta'
  | 'ignorado_mensagem_propria'
  | 'ignorado_automacao'
  | 'ignorado_suprimido'
  | 'falha_configuracao';

export interface TransacaoAtendimento {
  reservarEvento(evento: EventoMensagemRecebida): Promise<StatusReservaEvento>;
  contatoEstaSuprimido(lojaId: string, contatoId: string): Promise<boolean>;
  registrarOptOut(evento: EventoMensagemRecebida): Promise<void>;
  obterConversa(lojaId: string, contatoId: string): Promise<ConversaAtendimento | undefined>;
  obterConfiguracao(lojaId: string): Promise<ConfiguracaoAtendimentoLoja | undefined>;
  salvarConversa(lojaId: string, contatoId: string, conversa: ConversaAtendimento): Promise<void>;
  enfileirarMensagem(mensagem: MensagemSaidaAtendimento): Promise<void>;
  enfileirarProcessamento(item: ProcessamentoPendenteAtendimento): Promise<void>;
  concluirEvento(correlacao: string, resultado: ResultadoProcessamentoEvento): Promise<void>;
}

export type FalhaPersistenciaAtendimento = Readonly<{
  codigo: 'TRANSACAO_ATENDIMENTO_FALHOU';
  mensagem: string;
  recuperavel: boolean;
}>;

export interface PersistenciaAtendimento {
  executar<T>(
    operacao: (transacao: TransacaoAtendimento) => Promise<T>,
  ): Promise<Result<T, FalhaPersistenciaAtendimento>>;
}
