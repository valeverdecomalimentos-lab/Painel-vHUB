import {
  validarPedidoAssistido,
  type PedidoAssistido,
} from '../domains/atendimento/pedido-assistido';
export { pedidoTemConteudo } from '../domains/atendimento/pedido-assistido';
export {
  rotuloPagamentoDoPedido,
  enderecoParaConferencia,
} from '../domains/atendimento/resumo-pedido';
import type { ResultadoOperacao } from './operacoes-integracoes';
import {
  validarEntradaRetomadaBot,
  type EntradaRetomadaBot,
} from './controle-conversas-atendimento';
import {
  validarIdentidadeContato,
  type IdentidadeContatoAtendimento,
} from './identidade-contato-atendimento';
import type {
  ConsultaPedidosAtendimento,
  EntradaEdicaoPedido,
  MovimentoPedidoAtendimento,
} from './gestao-pedidos-atendimento';
export const PEDIDOS_LISTAR = 'atendimento:pedidos:listar';
export const PEDIDO_REVISAR = 'atendimento:pedido:revisar';
export const PEDIDO_IMPRIMIR = 'atendimento:pedido:imprimir';
export type PedidoAtendimentoOperacional = Readonly<{
  contatoId: string;
  pedido: PedidoAssistido;
  identidade?: IdentidadeContatoAtendimento;
  concluidoEmMs?: number;
  conversaSuspensa?: Readonly<{ ultimaInteracaoEmMs: number }>;
}>;
export type EntradaRevisaoPedido = Readonly<{
  id: string;
  revisao: number;
  acao: 'aprovar' | 'cancelar' | 'concluir';
  retomadaBot?: EntradaRetomadaBot;
}>;
export type EntradaImpressaoPedido = Readonly<{
  id: string;
  revisao: number;
  acao: 'aprovado' | 'rascunho' | 'recebido';
}>;
export interface ControlePedidosAtendimento {
  listarPedidos(
    lojaId: string,
    consulta?: ConsultaPedidosAtendimento,
  ): Promise<readonly PedidoAtendimentoOperacional[]>;
  editarPedido(lojaId: string, entrada: EntradaEdicaoPedido): Promise<PedidoAtendimentoOperacional>;
  historicoPedido(lojaId: string, id: string): Promise<readonly MovimentoPedidoAtendimento[]>;
  revisarPedido(
    lojaId: string,
    entrada: EntradaRevisaoPedido,
  ): Promise<PedidoAtendimentoOperacional>;
  obterPedido(lojaId: string, id: string): Promise<PedidoAtendimentoOperacional | undefined>;
}
export function validarEntradaRevisaoPedido(valor: unknown): EntradaRevisaoPedido {
  const r = registroRevisaoPedido(valor);
  const acao = r['acao'];
  if (acao !== 'aprovar' && acao !== 'cancelar' && acao !== 'concluir')
    throw new Error('Ação inválida.');
  if (
    typeof r['id'] !== 'string' ||
    !r['id'].trim() ||
    r['id'].length > 256 ||
    !revisaoValida(r['revisao'])
  )
    throw new Error('Revisão inválida.');
  if (Object.hasOwn(r, 'retomadaBot')) {
    if (acao === 'aprovar') throw new Error('Aprovação não encerra o atendimento.');
    return {
      id: r['id'],
      revisao: r['revisao'],
      acao,
      retomadaBot: validarEntradaRetomadaBot(r['retomadaBot']),
    };
  }
  return { id: r['id'], revisao: r['revisao'], acao };
}
function registroRevisaoPedido(valor: unknown): Record<string, unknown> {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor))
    throw new Error('Revisão inválida.');
  const r = valor as Record<string, unknown>;
  if (
    !['id', 'revisao', 'acao'].every((k) => Object.hasOwn(r, k)) ||
    !Object.keys(r).every((k) => ['id', 'revisao', 'acao', 'retomadaBot'].includes(k))
  )
    throw new Error('Revisão inválida.');
  return r;
}
function revisaoValida(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0;
}
export function validarEntradaImpressaoPedido(valor: unknown): EntradaImpressaoPedido {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor))
    throw new Error('Impressão inválida.');
  const r = valor as Record<string, unknown>;
  if (
    !Object.keys(r).every((k) => ['id', 'revisao', 'acao'].includes(k)) ||
    Object.keys(r).length !== 3 ||
    typeof r['id'] !== 'string' ||
    !r['id'].trim() ||
    r['id'].length > 256 ||
    !revisaoValida(r['revisao']) ||
    !['aprovado', 'rascunho', 'recebido'].includes(String(r['acao']))
  )
    throw new Error('Impressão inválida.');
  return { id: r['id'], revisao: r['revisao'], acao: r['acao'] as EntradaImpressaoPedido['acao'] };
}
export function validarResultadoPedidos(
  valor: unknown,
): ResultadoOperacao<readonly PedidoAtendimentoOperacional[]> {
  return validarResultadoPedidoOperacao(valor, (lista) => {
    if (!Array.isArray(lista) || lista.length > 100) throw new Error('Lista de pedidos inválida.');
    return lista.map(validarPedidoOperacional);
  });
}
export function validarResultadoPedido(
  valor: unknown,
): ResultadoOperacao<PedidoAtendimentoOperacional> {
  return validarResultadoPedidoOperacao(valor, validarPedidoOperacional);
}
function validarPedidoOperacional(valor: unknown): PedidoAtendimentoOperacional {
  if (typeof valor !== 'object' || valor === null) throw new Error('Pedido inválido.');
  const r = valor as Record<string, unknown>;
  if (
    !Object.keys(r).every((k) =>
      ['contatoId', 'pedido', 'identidade', 'concluidoEmMs', 'conversaSuspensa'].includes(k),
    ) ||
    typeof r['contatoId'] !== 'string' ||
    !r['contatoId'] ||
    r['contatoId'].length > 160
  )
    throw new Error('Contato do pedido inválido.');
  const concluido = r['concluidoEmMs'];
  if (concluido !== undefined && !revisaoValida(concluido)) throw new Error('Conclusão inválida.');
  const conversaSuspensa = validarPausaPedido(r['conversaSuspensa']);
  return {
    contatoId: r['contatoId'],
    pedido: validarPedidoAssistido(r['pedido']),
    ...(r['identidade'] === undefined
      ? {}
      : { identidade: validarIdentidadeContato(r['identidade']) }),
    ...(concluido === undefined ? {} : { concluidoEmMs: concluido }),
    ...(conversaSuspensa === undefined ? {} : { conversaSuspensa }),
  };
}
function validarPausaPedido(valor: unknown) {
  if (valor === undefined) return undefined;
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor))
    throw new Error('Pausa de atendimento inválida.');
  const r = valor as Record<string, unknown>;
  if (Object.keys(r).length !== 1 || !revisaoValida(r['ultimaInteracaoEmMs']))
    throw new Error('Pausa de atendimento inválida.');
  return { ultimaInteracaoEmMs: r['ultimaInteracaoEmMs'] };
}
export function validarResultadoPedidoOperacao<T>(
  valor: unknown,
  validar: (valor: unknown) => T,
): ResultadoOperacao<T> {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor))
    throw new Error('Resposta inválida.');
  const r = valor as Record<string, unknown>;
  if (Object.keys(r).length !== 2) throw new Error('Resposta inválida.');
  if (r['ok'] === true) return { ok: true, valor: validar(r['valor']) };
  if (r['ok'] !== false || typeof r['erro'] !== 'object' || r['erro'] === null)
    throw new Error('Resposta inválida.');
  const e = r['erro'] as Record<string, unknown>;
  return { ok: false, erro: validarFalhaPedido(e) };
}
function validarFalhaPedido(e: Record<string, unknown>) {
  if (
    Object.keys(e).length !== 2 ||
    typeof e['codigo'] !== 'string' ||
    e['codigo'].length > 100 ||
    typeof e['mensagem'] !== 'string' ||
    e['mensagem'].length > 500
  )
    throw new Error('Falha inválida.');
  return { codigo: e['codigo'], mensagem: e['mensagem'] };
}
