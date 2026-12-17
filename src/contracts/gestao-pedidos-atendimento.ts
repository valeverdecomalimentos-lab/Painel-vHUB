import {
  validarAlteracoesPedidoHumano,
  type AlteracoesPedidoHumano,
} from '../domains/atendimento/editar-pedido-humano';
import {
  validarPedidoAssistido,
  type PedidoAssistido,
} from '../domains/atendimento/pedido-assistido';

export const PEDIDO_EDITAR = 'atendimento:pedido:editar';
export const PEDIDO_HISTORICO = 'atendimento:pedido:historico';
export type ConsultaPedidosAtendimento = Readonly<{
  grupo: 'todos' | 'abertos' | 'cozinha' | 'conferencia' | 'rascunhos' | 'concluidos';
  antesDe?: Readonly<{ id: string; atualizadoEmMs: number }>;
}>;
export type EntradaEdicaoPedido = Readonly<{
  id: string;
  revisao: number;
  confirmado: true;
  motivo: string;
  alteracoes: AlteracoesPedidoHumano;
}>;
export type MovimentoPedidoAtendimento = Readonly<{
  acao:
    | 'criado'
    | 'cliente_atualizou'
    | 'confirmado_cliente'
    | 'aprovar'
    | 'cancelar'
    | 'editar'
    | 'concluir'
    | 'imprimir'
    | 'registro_anterior';
  origem: 'cliente' | 'operador_local' | 'automacao_local' | 'registro_anterior';
  motivo: string;
  registradoEmMs: number;
  pedido: PedidoAssistido;
}>;
export function validarReferenciaPedido(valor: unknown): Readonly<{ id: string; revisao: number }> {
  const r = registroExato(valor, ['id', 'revisao']);
  return { id: texto(r['id'], 1, 256), revisao: inteiro(r['revisao']) };
}
export function validarConsultaPedidos(valor: unknown): ConsultaPedidosAtendimento {
  if (valor === undefined) return { grupo: 'todos' };
  const r = registroExato(valor, ['grupo'], ['antesDe']);
  const grupo = (
    ['todos', 'abertos', 'cozinha', 'conferencia', 'rascunhos', 'concluidos'] as const
  ).find((opcao) => opcao === r['grupo']);
  if (!grupo) throw new Error('Grupo de pedidos inválido.');
  if (!Object.hasOwn(r, 'antesDe')) return { grupo };
  const cursor = registroExato(r['antesDe'], ['id', 'atualizadoEmMs']);
  return {
    grupo,
    antesDe: { id: texto(cursor['id'], 1, 256), atualizadoEmMs: inteiro(cursor['atualizadoEmMs']) },
  };
}
export function validarEntradaEdicaoPedido(valor: unknown): EntradaEdicaoPedido {
  const r = registroExato(valor, ['id', 'revisao', 'confirmado', 'motivo', 'alteracoes']);
  if (r['confirmado'] !== true) throw new Error('Confirmação humana obrigatória.');
  return {
    id: texto(r['id'], 1, 256),
    revisao: inteiro(r['revisao']),
    confirmado: true,
    motivo: texto(r['motivo'], 3, 240),
    alteracoes: validarAlteracoesPedidoHumano(r['alteracoes']),
  };
}
export function validarHistoricoPedido(valor: unknown): readonly MovimentoPedidoAtendimento[] {
  if (!Array.isArray(valor) || valor.length > 200) throw new Error('Histórico inválido.');
  return valor.map(validarMovimento);
}
function validarMovimento(valor: unknown): MovimentoPedidoAtendimento {
  const r = registroExato(valor, ['acao', 'origem', 'motivo', 'registradoEmMs', 'pedido']);
  const acao = (
    [
      'criado',
      'cliente_atualizou',
      'confirmado_cliente',
      'aprovar',
      'cancelar',
      'editar',
      'concluir',
      'imprimir',
      'registro_anterior',
    ] as const
  ).find((a) => a === r['acao']);
  const origem = (
    ['cliente', 'operador_local', 'automacao_local', 'registro_anterior'] as const
  ).find((o) => o === r['origem']);
  if (!acao || !origem) throw new Error('Movimento inválido.');
  const pedido = validarPedidoAssistido(r['pedido']);
  const registradoEmMs = inteiro(r['registradoEmMs']);
  if (registradoEmMs !== pedido.atualizadoEmMs) throw new Error('Histórico inconsistente.');
  return { acao, origem, motivo: texto(r['motivo'], 0, 240), registradoEmMs, pedido };
}
function registroExato(
  valor: unknown,
  obrigatorias: readonly string[],
  opcionais: readonly string[] = [],
): Record<string, unknown> {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor))
    throw new Error('Pedido inválido.');
  const r = valor as Record<string, unknown>;
  if (
    obrigatorias.some((c) => !Object.hasOwn(r, c)) ||
    Object.keys(r).some((c) => !obrigatorias.includes(c) && !opcionais.includes(c))
  )
    throw new Error('Campos do pedido inválidos.');
  return r;
}
function inteiro(valor: unknown): number {
  if (typeof valor !== 'number' || !Number.isSafeInteger(valor) || valor < 0)
    throw new Error('Revisão ou instante inválido.');
  return valor;
}
function texto(valor: unknown, minimo: number, maximo: number): string {
  if (typeof valor !== 'string' || valor.length > maximo)
    throw new Error('Texto do pedido inválido.');
  const limpo = valor.trim();
  if (
    limpo.length < minimo ||
    Array.from(valor).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
  )
    throw new Error('Texto do pedido inválido.');
  return limpo;
}
