import { z } from 'zod';
import {
  clienteSaidaParceiroConsumerSchema,
  enderecoSaidaParceiroConsumerSchema,
  instanteParceiroConsumerSchema,
  itemSaidaParceiroConsumerSchema,
  pagamentosSaidaParceiroConsumerSchema,
  textoIdentificadorParceiroConsumerSchema,
  valorParceiroConsumerSchema,
} from './dados-pedido-parceiro-consumer';

const entregaSchema = z.object({
  mode: z.string().min(1).max(80),
  deliveredBy: z.string().min(1).max(80),
  pickupCode: z.string().min(1).max(80),
  deliveryDateTime: instanteParceiroConsumerSchema,
  deliveryAddress: enderecoSaidaParceiroConsumerSchema,
  observations: z.string().max(2000).nullish(),
});
const mesaSchema = z.object({
  mode: z.literal('TABLE'),
  table: z.string().min(1).max(80),
  deliveryDateTime: instanteParceiroConsumerSchema,
  observations: z.string().max(2000).optional(),
});
const pedidoSchema = z.object({
  id: z.uuid(),
  displayId: textoIdentificadorParceiroConsumerSchema,
  salesChannel: z.string().min(1).max(80),
  orderTiming: z.string().min(1).max(80),
  createdAt: instanteParceiroConsumerSchema,
  preparationStartDateTime: instanteParceiroConsumerSchema,
  merchant: z.object({
    id: textoIdentificadorParceiroConsumerSchema,
    name: z.string().min(1).max(240),
  }),
  items: z.array(itemSaidaParceiroConsumerSchema).min(1).max(250),
  total: z.object({
    subTotal: valorParceiroConsumerSchema,
    deliveryFee: valorParceiroConsumerSchema,
    orderAmount: valorParceiroConsumerSchema,
    benefits: valorParceiroConsumerSchema.optional(),
    additionalFees: valorParceiroConsumerSchema.optional(),
  }),
  payments: pagamentosSaidaParceiroConsumerSchema,
  customer: clienteSaidaParceiroConsumerSchema,
  extraInfo: z.string().max(2000).nullish(),
  benefits: z
    .array(
      z.object({
        target: z.string().min(1).max(80),
        targetId: textoIdentificadorParceiroConsumerSchema,
        value: valorParceiroConsumerSchema,
        sponsorshipValues: z
          .array(
            z.object({
              name: z.string().min(1).max(160),
              value: valorParceiroConsumerSchema,
              description: z.string().max(500).optional(),
            }),
          )
          .max(50)
          .optional(),
      }),
    )
    .max(50)
    .nullish(),
});

export const detalhePedidoParceiroConsumerSchema = z.object({
  item: z.discriminatedUnion('orderType', [
    z.object({
      ...pedidoSchema.shape,
      orderType: z.literal('DELIVERY'),
      delivery: entregaSchema,
      indoor: z.null().optional(),
      takeout: z.null().optional(),
    }),
    z.object({
      ...pedidoSchema.shape,
      orderType: z.literal('INDOOR'),
      indoor: mesaSchema,
      delivery: z.null().optional(),
      takeout: z.null().optional(),
    }),
  ]),
  statusCode: z.literal(0),
  reasonPhrase: z.string().max(500).nullable().optional(),
});

export type DetalhePedidoParceiroConsumer = z.infer<typeof detalhePedidoParceiroConsumerSchema>;

export function validarDetalhePedidoParceiroConsumer(
  valor: unknown,
): DetalhePedidoParceiroConsumer {
  return detalhePedidoParceiroConsumerSchema.parse(valor);
}
