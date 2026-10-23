import {
  validarPedidoAssistido,
  textoPedido,
  pedidoEstaCompleto,
  type PedidoAssistido,
} from './pedido-assistido';
import { validarPratosCardapio } from './pratos-cardapio';

export type AlteracoesPedidoHumano = Pick<
  PedidoAssistido,
  | 'itens'
  | 'modalidade'
  | 'endereco'
  | 'observacoes'
  | 'formaPagamento'
  | 'setor'
  | 'listaHortifruti'
  | 'troco'
>;
export function validarAlteracoesPedidoHumano(valor: unknown): AlteracoesPedidoHumano {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor))
    throw new Error('Edição inválida.');
  const r = valor as Record<string, unknown>;
  if (
    !Object.keys(r).every((k) =>
      [
        'itens',
        'modalidade',
        'endereco',
        'observacoes',
        'formaPagamento',
        'setor',
        'listaHortifruti',
        'troco',
      ].includes(k),
    ) ||
    !['itens', 'modalidade', 'endereco', 'observacoes'].every((k) => Object.hasOwn(r, k))
  )
    throw new Error('Campos de edição inválidos.');
  if (!Array.isArray(r['itens']) || r['itens'].some((item: unknown) => !camposItemValidos(item)))
    throw new Error('Campos do item inválidos.');
  const validado = validarPedidoAssistido({
    ...r,
    id: 'validacao',
    revisao: 0,
    dataCardapio: '2000-01-01',
    etapa: 'confirmacao',
    estado: 'rascunho',
    atualizadoEmMs: 0,
  });
  return {
    itens: validado.itens,
    modalidade: validado.modalidade,
    endereco: validado.endereco,
    observacoes: validado.observacoes,
    ...trocoEditado(r, validado),
    ...(Object.hasOwn(r, 'formaPagamento') ? { formaPagamento: validado.formaPagamento } : {}),
    ...(validado.setor === undefined ? {} : { setor: validado.setor }),
    ...(validado.listaHortifruti === undefined
      ? {}
      : { listaHortifruti: validado.listaHortifruti }),
  };
}
function camposItemValidos(valor: unknown): boolean {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return false;
  const campos = ['prato', 'quantidade', 'formato', 'guarnicao', 'salada', 'observacoes'];
  return (
    Object.keys(valor).length === campos.length && campos.every((c) => Object.hasOwn(valor, c))
  );
}
export function editarPedidoHumano(
  anterior: PedidoAssistido,
  alteracoes: AlteracoesPedidoHumano,
  pratosPermitidos: readonly PedidoAssistido['itens'][number]['prato'][],
  agora: number,
): PedidoAssistido {
  if (anterior.estado === 'cancelado') throw new Error('Pedido encerrado não pode ser editado.');
  if ((alteracoes.setor ?? 'restaurante') !== (anterior.setor ?? 'restaurante'))
    throw new Error('Não é permitido mudar o setor deste pedido.');
  const pratos = pratosPermitidos.flatMap((p) => validarPratosCardapio([p]));
  const itens = alteracoes.itens.map((item) => {
    const prato = pratos.find(
      (p) => p.id === item.prato.id && JSON.stringify(p) === JSON.stringify(item.prato),
    );
    if (!prato) throw new Error('Prato não autorizado para edição.');
    return { ...item, prato, observacoes: textoPedido(item.observacoes, 240) };
  });
  const {
    listaHortifrutiOrganizada: organizada,
    liberadoManualmente: _liberacao,
    recebidoNaPrevia: _recebimento,
    enderecoPendente,
    ...original
  } = anterior;
  const pedido = validarPedidoAssistido({
    ...original,
    ...(alteracoes.listaHortifruti === anterior.listaHortifruti && organizada
      ? { listaHortifrutiOrganizada: organizada }
      : {}),
    ...alteracoes,
    ...(enderecoPendente &&
    alteracoes.modalidade !== 'retirada' &&
    alteracoes.endereco === anterior.endereco
      ? { enderecoPendente }
      : {}),
    troco: trocoAposEdicao(anterior, alteracoes),
    itens,
    etapa: 'confirmacao',
    estado: 'rascunho',
    revisao: anterior.revisao + 1,
    atualizadoEmMs: agora,
  });
  return { ...pedido, estado: pedidoEstaCompleto(pedido) ? 'aguardando_revisao' : 'rascunho' };
}

function trocoEditado(r: Record<string, unknown>, pedido: PedidoAssistido) {
  return Object.hasOwn(r, 'troco') ? { troco: pedido.troco ?? '' } : {};
}
function trocoAposEdicao(anterior: PedidoAssistido, alteracoes: AlteracoesPedidoHumano): string {
  if (Object.hasOwn(alteracoes, 'troco')) return alteracoes.troco ?? '';
  if (
    alteracoes.formaPagamento === undefined ||
    alteracoes.formaPagamento === anterior.formaPagamento
  )
    return anterior.troco ?? '';
  return '';
}
