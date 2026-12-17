import { z } from 'zod';
import { detalhePedidoParceiroConsumerSchema } from './detalhe-pedido-parceiro-consumer';

const entrega = detalhePedidoParceiroConsumerSchema.shape.item.options[0];

export const liberacaoPedidoConsumerSchema = z.strictObject({
  lojaId: z.string().min(1).max(128),
  pedidoLocalId: z.string().min(1).max(128),
  revisao: z.number().int().positive(),
  publicacaoId: z.string().min(1).max(128),
  operadorId: z.string().min(1).max(128),
  pedido: entrega.omit({ id: true }),
});

export type LiberacaoPedidoConsumer = z.infer<typeof liberacaoPedidoConsumerSchema>;
export type DetalhePublicacaoConsumer = z.infer<typeof detalhePedidoParceiroConsumerSchema>;

export type PublicacaoPedidoConsumer = Readonly<{
  lojaId: string;
  pedidoLocalId: string;
  revisao: number;
  publicacaoId: string;
  operadorId: string;
  pedidoExternoId: string;
  eventoId: string;
  oferecidoEmMs: number;
  consultadoEmMs: number | null;
  detalhe: DetalhePublicacaoConsumer;
}>;

export type EventoPublicacaoConsumer = Readonly<{
  sequencia: number;
  id: string;
  orderId: string;
  createdAt: string;
  code: 'PLC';
  fullCode: 'PLACED';
}>;

export interface RepositorioPublicacaoConsumer {
  publicar(entrada: LiberacaoPedidoConsumer, emMs: number): Promise<PublicacaoPedidoConsumer>;
  listarEventos(
    lojaId: string,
    limite: number,
    cursor?: number,
  ): Promise<readonly EventoPublicacaoConsumer[]>;
  obterDetalhe(
    lojaId: string,
    pedidoExternoId: string,
    emMs: number,
  ): Promise<DetalhePublicacaoConsumer | null>;
  encerrar(): Promise<void>;
}
