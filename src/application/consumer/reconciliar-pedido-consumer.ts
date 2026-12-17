import type {
  EstadoPedidoConsumer,
  RepositorioReconciliacaoConsumer,
} from '@contracts/reconciliacao-pedido-consumer';
import { FalhaReconciliacaoConsumer } from '@contracts/reconciliacao-pedido-consumer';
import { validarAlteracaoStatusPedidoParceiroConsumer } from '@contracts/status-pedido-parceiro-consumer';
import { validarRetornoDetalheParceiroConsumer } from '@contracts/retorno-detalhe-parceiro-consumer';

const STATUS_DOCUMENTADOS: Readonly<Record<string, EstadoPedidoConsumer>> = {
  CONFIRMED: 'confirmado',
  READY_TO_PICKUP: 'pronto_retirada',
  DISPATCHED: 'despachado',
  CONCLUDED: 'concluido',
  CANCELLED: 'cancelado',
};

export function criarReconciliadorPedidoConsumer(
  repositorio: RepositorioReconciliacaoConsumer,
  agora: () => number = Date.now,
) {
  return {
    async status(lojaId: string, entrada: unknown) {
      const recebido = validarAlteracaoStatusPedidoParceiroConsumer(entrada);
      const estado = STATUS_DOCUMENTADOS[recebido.status];
      if (!estado)
        throw new FalhaReconciliacaoConsumer(
          'conflito',
          'Status Consumer incompatível com a versão documentada.',
        );
      return repositorio.registrarStatus({
        lojaId,
        pedidoExternoId: recebido.orderId,
        literalRecebido: recebido.status,
        estado,
        ...(recebido.justification ? { justificativa: recebido.justification } : {}),
        recebidoEmMs: agora(),
      });
    },
    async detalhe(lojaId: string, entrada: unknown) {
      const detalhe = validarRetornoDetalheParceiroConsumer(entrada);
      return repositorio.registrarDetalhe(lojaId, detalhe, agora());
    },
  };
}
