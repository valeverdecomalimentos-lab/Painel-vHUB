import type {
  ConfiguracaoMenuAtendimento,
  ConversaAtendimento,
  EscopoOptOut,
} from '@domains/index';
import type { Result } from '@shared/result';
import type { EventoMensagemRecebida, MensagemSaidaAtendimento } from './canal-mensageria';
import type { ImagemCardapio } from './configuracao-atendimento';
import type { PublicacaoCardapio } from '@domains/atendimento/publicacao-cardapio';

export type ConfiguracaoAtendimentoLoja = Readonly<{
  publicacaoCardapio?: PublicacaoCardapio | null;
  cardapioTexto?: string;
  cardapioImagem?: ImagemCardapio | null;
  menu: ConfiguracaoMenuAtendimento;
  duracaoConversaMs?: number;
  comandosMenu?: readonly string[];
}>;

export type StatusReservaEvento = 'reservado' | 'duplicado';

export type MotivoProcessamentoPendente =
  'classificar_intencao' | 'aguardar_ferramenta' | 'consultar_saldo' | 'consultar_ultimas_compras';

export type ProcessamentoPendenteAtendimento = Readonly<{
  lojaId: string;
  contatoId: string;
  correlacao: string;
  motivo: MotivoProcessamentoPendente;
  criadoEmMs: number;
}>;

export type ResultadoProcessamentoEvento =
  | 'menu_enfileirado'
  | 'menu_outros_enfileirado'
  | 'handoff_enfileirado'
  | 'opt_out_registrado'
  | 'encaminhado_para_intencao'
  | 'aguardando_ferramenta'
  | 'ignorado_mensagem_propria'
  | 'ignorado_automacao'
  | 'ignorado_suprimido'
  | 'falha_configuracao';

export interface TransacaoAtendimento {
  reservarEvento(evento: EventoMensagemRecebida): Promise<StatusReservaEvento>;
  entradaAnteriorRetomada(evento: EventoMensagemRecebida): Promise<boolean>;
  atendimentoAutomaticoEstaBloqueado(lojaId: string, contatoId: string): Promise<boolean>;
  registrarOptOut(evento: EventoMensagemRecebida, escopo: EscopoOptOut): Promise<void>;
  obterConversa(lojaId: string, contatoId: string): Promise<ConversaAtendimento | undefined>;
  obterConfiguracao(lojaId: string): Promise<ConfiguracaoAtendimentoLoja | undefined>;
  salvarConversa(lojaId: string, contatoId: string, conversa: ConversaAtendimento): Promise<void>;
  enfileirarMensagem(mensagem: MensagemSaidaAtendimento): Promise<void>;
  enfileirarProcessamento(item: ProcessamentoPendenteAtendimento): Promise<void>;
  concluirEvento(
    lojaId: string,
    correlacao: string,
    resultado: ResultadoProcessamentoEvento,
  ): Promise<void>;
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

export type ResultadoEnvioSaida = Readonly<{
  estado: 'enviada' | 'falha_confirmada' | 'indeterminada';
  identificadorExterno?: string;
}>;

export interface FilaSaidaAtendimento {
  reservarMensagem(
    lojaId: string,
    correlacaoOrigem: string,
  ): Promise<MensagemSaidaAtendimento | undefined>;
  concluirMensagem(idempotencia: string, resultado: ResultadoEnvioSaida): Promise<void>;
}
