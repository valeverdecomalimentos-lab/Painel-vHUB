import { z } from 'zod';
import type { RetornoDetalheParceiroConsumer } from './retorno-detalhe-parceiro-consumer';

export const estadoPedidoConsumerSchema = z.enum([
  'oferecido',
  'confirmado',
  'pronto_retirada',
  'despachado',
  'concluido',
  'cancelado',
]);
export type EstadoPedidoConsumer = z.infer<typeof estadoPedidoConsumerSchema>;

export class FalhaReconciliacaoConsumer extends Error {
  constructor(
    readonly codigo: 'desconhecido' | 'conflito',
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'FalhaReconciliacaoConsumer';
  }
}

export type EventoStatusConsumer = Readonly<{
  lojaId: string;
  pedidoExternoId: string;
  literalRecebido: string;
  estado: EstadoPedidoConsumer;
  justificativa?: string;
  recebidoEmMs: number;
}>;

export type ResultadoReconciliacaoConsumer = Readonly<{
  estado: EstadoPedidoConsumer;
  repetido: boolean;
  divergencia: boolean;
}>;

export interface RepositorioReconciliacaoConsumer {
  registrarStatus(evento: EventoStatusConsumer): Promise<ResultadoReconciliacaoConsumer>;
  registrarDetalhe(
    lojaId: string,
    detalhe: RetornoDetalheParceiroConsumer,
    recebidoEmMs: number,
  ): Promise<ResultadoReconciliacaoConsumer>;
  solicitarDetalhe(lojaId: string, pedidoExternoId: string, emMs: number): Promise<string>;
  listarSolicitacoes(
    lojaId: string,
    limite: number,
  ): Promise<
    readonly {
      id: string;
      orderId: string;
      createdAt: string;
      fullCode: 'ORDER_DETAILS_REQUESTED';
      code: 'ODR';
    }[]
  >;
  encerrar(): Promise<void>;
}
