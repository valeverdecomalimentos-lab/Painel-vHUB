import type { ResultadoOperacao } from './operacoes-integracoes';

export const ATENDIMENTO_CONVERSAS_SUSPENSAS = 'atendimento:conversas:suspensas';
export const ATENDIMENTO_RETOMAR_BOT = 'atendimento:conversas:retomar-bot';

export type ConversaSuspensaAtendimento = Readonly<{
  contatoId: string;
  estado: 'aguardando_humano' | 'humana';
  ultimaInteracaoEmMs: number;
  ultimaEntradaEmMs: number;
}>;
export type EntradaRetomadaBot = Readonly<{
  contatoId: string;
  ultimaInteracaoEmMs: number;
  confirmado: true;
}>;
export type ComprovanteRetomadaBot = Readonly<{ retomadaEmMs: number }>;

export interface ControleConversasAtendimento {
  listarConversasSuspensas(lojaId: string): Promise<readonly ConversaSuspensaAtendimento[]>;
  retomarConversa(lojaId: string, entrada: EntradaRetomadaBot): Promise<ComprovanteRetomadaBot>;
}

export function validarEntradaRetomadaBot(valor: unknown): EntradaRetomadaBot {
  if (
    !registroExato(valor, ['contatoId', 'ultimaInteracaoEmMs', 'confirmado']) ||
    !contatoValido(valor['contatoId']) ||
    !instanteValido(valor['ultimaInteracaoEmMs']) ||
    valor['confirmado'] !== true
  )
    throw new Error('Confirme a conversa selecionada antes de retomar o bot.');
  return {
    contatoId: valor['contatoId'],
    ultimaInteracaoEmMs: valor['ultimaInteracaoEmMs'],
    confirmado: true,
  };
}

export function validarResultadoConversasSuspensas(
  valor: unknown,
): ResultadoOperacao<readonly ConversaSuspensaAtendimento[]> {
  return validarResultado(valor, (itens) => {
    if (!Array.isArray(itens) || itens.length > 200)
      throw new Error('Lista de conversas inválida.');
    return itens.map((item): ConversaSuspensaAtendimento => {
      if (
        !registroExato(item, ['contatoId', 'estado', 'ultimaInteracaoEmMs', 'ultimaEntradaEmMs']) ||
        !contatoValido(item['contatoId']) ||
        (item['estado'] !== 'aguardando_humano' && item['estado'] !== 'humana') ||
        !instanteValido(item['ultimaInteracaoEmMs']) ||
        !instanteValido(item['ultimaEntradaEmMs'])
      )
        throw new Error('Conversa suspensa inválida.');
      return {
        contatoId: item['contatoId'],
        estado: item['estado'],
        ultimaInteracaoEmMs: item['ultimaInteracaoEmMs'],
        ultimaEntradaEmMs: item['ultimaEntradaEmMs'],
      };
    });
  });
}

export function validarResultadoRetomadaBot(
  valor: unknown,
): ResultadoOperacao<ComprovanteRetomadaBot> {
  return validarResultado(valor, (item) => {
    if (!registroExato(item, ['retomadaEmMs']) || !instanteValido(item['retomadaEmMs']))
      throw new Error('Comprovante de retomada inválido.');
    return { retomadaEmMs: item['retomadaEmMs'] };
  });
}

function validarResultado<T>(valor: unknown, ler: (item: unknown) => T): ResultadoOperacao<T> {
  if (registroExato(valor, ['ok', 'valor']) && valor['ok'] === true)
    return { ok: true, valor: ler(valor['valor']) };
  if (
    !registroExato(valor, ['ok', 'erro']) ||
    valor['ok'] !== false ||
    !registroExato(valor['erro'], ['codigo', 'mensagem']) ||
    !textoValido(valor['erro']['codigo'], 80) ||
    !textoValido(valor['erro']['mensagem'], 240)
  )
    throw new Error('Resposta do controle de conversas inválida.');
  return {
    ok: false,
    erro: { codigo: valor['erro']['codigo'], mensagem: valor['erro']['mensagem'] },
  };
}
function registroExato(
  valor: unknown,
  chaves: readonly string[],
): valor is Record<string, unknown> {
  return (
    typeof valor === 'object' &&
    valor !== null &&
    !Array.isArray(valor) &&
    Object.keys(valor).length === chaves.length &&
    chaves.every((c) => Object.hasOwn(valor, c))
  );
}
function instanteValido(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0;
}
function textoValido(valor: unknown, limite: number): valor is string {
  return typeof valor === 'string' && valor.trim().length > 0 && valor.length <= limite;
}
function contatoValido(valor: unknown): valor is string {
  return typeof valor === 'string' && /^(?:\d{8,15}|\d{1,20}@lid)$/.test(valor);
}
