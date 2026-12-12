import type { EtapaPedido, ItemPedidoAssistido, PedidoAssistido } from './tipos-pedido-assistido';

export function itemEmMontagemPedido(pedido: PedidoAssistido): ItemPedidoAssistido | undefined {
  return pedido.itens[pedido.itemEmMontagem ?? pedido.itens.length - 1];
}

export function atualizarMontagemPedido(
  pedido: PedidoAssistido,
  calcularEtapa: (pedido: PedidoAssistido) => EtapaPedido,
): PedidoAssistido {
  if (pedido.itemEmMontagem === undefined) return pedido;
  const indice = pedido.itens.findIndex(
    (item) =>
      item.quantidade === null ||
      !item.formato ||
      (item.prato.incluiGuarnicao && !item.guarnicao) ||
      !item.salada,
  );
  const { itemEmMontagem: _anterior, ...base } = pedido;
  const atualizado = indice < 0 ? base : { ...base, itemEmMontagem: indice };
  return { ...atualizado, etapa: calcularEtapa(atualizado) };
}

export function validarMontagemPedido(pedido: Record<string, unknown>) {
  const indice = pedido['itemEmMontagem'];
  const tentativas = pedido['tentativasSemAvanco'];
  if (pedido['esclarecimentoPendente'] !== undefined && pedido['esclarecimentoPendente'] !== true)
    throw new Error('Pendência de esclarecimento inválida.');
  const quantidade = Array.isArray(pedido['itens']) ? pedido['itens'].length : 0;
  validarIndice(indice, quantidade);
  if (
    tentativas !== undefined &&
    (typeof tentativas !== 'number' ||
      !Number.isSafeInteger(tentativas) ||
      tentativas < 0 ||
      tentativas > 3)
  )
    throw new Error('Tentativas sem avanço inválidas.');
  return {
    ...(pedido['esclarecimentoPendente'] === true ? { esclarecimentoPendente: true as const } : {}),
    ...(typeof indice === 'number' ? { itemEmMontagem: indice } : {}),
    ...(typeof tentativas === 'number' ? { tentativasSemAvanco: tentativas } : {}),
  };
}

function validarIndice(indice: unknown, quantidade: number): void {
  if (
    indice !== undefined &&
    (typeof indice !== 'number' ||
      !Number.isSafeInteger(indice) ||
      indice < 0 ||
      indice >= quantidade)
  )
    throw new Error('Item em montagem inválido.');
}
