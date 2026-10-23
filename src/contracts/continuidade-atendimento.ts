import type { ConfiguracaoAtendimentoLoja } from './persistencia-atendimento';
import type { EventoMensagemRecebida, MensagemSaidaAtendimento } from './canal-mensageria';
import type { ConfiguracaoIaPedido } from './ia-pedido';
import type { PedidoAssistido } from '../domains/atendimento/pedido-assistido';

export type OrigemContinuidade = Readonly<{
  lojaId: string;
  contatoId: string;
  geracao: number;
}>;
export type ReferenciaContinuidade = OrigemContinuidade &
  Readonly<{
    correlacao: string;
    sequenciaContexto: number | null;
    ultimaInteracaoEmMs: number;
    estado: string;
    espera: boolean;
    sensivel: boolean;
    permiteSugestao: boolean;
    permiteIa: boolean;
    sessaoCanalId: string;
    preparadaEmMs: number;
    configuracao: ConfiguracaoAtendimentoLoja;
    ia: ConfiguracaoIaPedido;
    pedido?: PedidoAssistido;
    duvidaInformativa?: true;
    lojaPublica?: Readonly<{
      nomeLoja: string;
      horario: string;
      endereco: string;
      telefone: string;
    }>;
  }>;
export type ContextoRespostaAtendimento = Readonly<{
  contextoLoja: string;
  pergunta: string;
  aguardandoLoja: boolean;
  pedidoConfirmado: boolean;
  itemAtual: string | null;
  pratos: readonly Readonly<{
    numero: number;
    nome: string;
    acompanhamentos: readonly string[];
    guarnicoes: readonly string[];
    saladas: readonly string[];
  }>[];
  informacoes?: readonly Readonly<{ id: string; texto: string }>[];
}>;
export type RespostaIaAtendimento = Readonly<{
  acao:
    | 'acolher'
    | 'orientar_pedido'
    | 'sugerir_prato'
    | 'explicar_prato'
    | 'aguardar_loja'
    | 'orientar_menu'
    | 'responder_informacao';
  informacoes?: readonly string[];
  numeroPrato: number | null;
}>;
export type ProvedorRespostaAtendimento = Readonly<{
  responderAtendimento(
    config: ConfiguracaoIaPedido,
    contexto: ContextoRespostaAtendimento,
  ): Promise<RespostaIaAtendimento | undefined>;
}>;
export interface ControleContinuidadeAtendimento {
  registrarEntrada(
    evento: EventoMensagemRecebida,
    sessao: string,
    sensivel: boolean,
  ): Promise<void>;
  prepararEntrada(
    evento: EventoMensagemRecebida,
    sessao: string,
  ): Promise<ReferenciaContinuidade | undefined>;
  listarEsperas(loja: string, sessao: string): Promise<readonly OrigemContinuidade[]>;
  prepararEspera(
    origem: OrigemContinuidade,
    sessao: string,
  ): Promise<ReferenciaContinuidade | undefined>;
  reservarIa(referencia: ReferenciaContinuidade): Promise<boolean>;
  concluirResposta(
    referencia: ReferenciaContinuidade,
    resposta: Readonly<{ texto: string; validaAteEmMs?: number }>,
  ): Promise<boolean>;
  saidaVigente(mensagem: MensagemSaidaAtendimento): Promise<boolean>;
}
export function validarRespostaIaAtendimento(valor: unknown): RespostaIaAtendimento {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor))
    throw new Error('Resposta contextual inválida.');
  const r = valor as Record<string, unknown>;
  const acao = (
    [
      'acolher',
      'orientar_pedido',
      'sugerir_prato',
      'explicar_prato',
      'aguardar_loja',
      'orientar_menu',
      'responder_informacao',
    ] as const
  ).find((a) => a === r['acao']);
  const numero = r['numeroPrato'];
  if (
    ![2, 3].includes(Object.keys(r).length) ||
    Object.keys(r).some((c) => !['acao', 'numeroPrato', 'informacoes'].includes(c)) ||
    !acao ||
    !numeroPratoValido(numero)
  )
    throw new Error('Resposta contextual inválida.');
  const informacoes = validarInformacoesResposta(r['informacoes']);
  return { acao, numeroPrato: numero, ...(informacoes === undefined ? {} : { informacoes }) };
}
function numeroPratoValido(numero: unknown): numero is number | null {
  return (
    numero === null ||
    (typeof numero === 'number' && Number.isSafeInteger(numero) && numero >= 1 && numero <= 20)
  );
}
function validarInformacoesResposta(informacoes: unknown): string[] | undefined {
  if (
    informacoes !== undefined &&
    (!Array.isArray(informacoes) ||
      informacoes.length > 4 ||
      informacoes.some((id: unknown) => typeof id !== 'string' || !/^[a-z_]{1,40}$/u.test(id)))
  )
    throw new Error('Informação contextual inválida.');
  return informacoes as string[] | undefined;
}
