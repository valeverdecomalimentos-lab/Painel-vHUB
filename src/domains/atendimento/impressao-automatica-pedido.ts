import { pedidoEstaCompleto, type PedidoAssistido } from './pedido-assistido';

export function pedidoPermiteImpressaoAutomatica(pedido: PedidoAssistido | undefined): boolean {
  return !!(
    pedido?.somenteQuentinhas &&
    pedido.setor !== 'hortifruti' &&
    pedido.estado === 'aguardando_revisao' &&
    pedido.recebidoNaPrevia &&
    !pedido.requerAtendente &&
    !pedido.liberadoManualmente &&
    pedido.producaoEmMs === undefined &&
    pedidoSemConferenciaPendente(pedido) &&
    pedidoEstaCompleto(pedido)
  );
}

function pedidoSemConferenciaPendente(pedido: PedidoAssistido): boolean {
  return (
    !pedido.observacoes.trim() &&
    !pedido.solicitacoesCliente?.length &&
    pedido.itens.every((item) => !item.observacoes.trim())
  );
}
