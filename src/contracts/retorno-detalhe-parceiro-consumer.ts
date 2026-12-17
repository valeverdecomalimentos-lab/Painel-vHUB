import { z } from 'zod';
import {
  clienteRetornoParceiroConsumerSchema,
  dinheiroRetornoParceiroConsumerSchema,
  entregaRetornoParceiroConsumerSchema,
  instanteParceiroConsumerSchema,
  itemRetornoParceiroConsumerSchema,
  pagamentosRetornoParceiroConsumerSchema,
  textoIdentificadorParceiroConsumerSchema,
} from './dados-pedido-parceiro-consumer';

export const retornoDetalheParceiroConsumerSchema = z.object({
  Id: z.uuid(),
  Type: z.literal('DELIVERY'),
  DisplayId: textoIdentificadorParceiroConsumerSchema,
  CreatedAt: instanteParceiroConsumerSchema,
  PreparationStartDateTime: instanteParceiroConsumerSchema,
  OrderTiming: z.enum(['INSTANT', 'SCHEDULED']),
  Merchant: z.object({
    Id: textoIdentificadorParceiroConsumerSchema,
    Name: z.string().min(1).max(240),
  }),
  Items: z.array(itemRetornoParceiroConsumerSchema).min(1).max(250),
  Total: z.object({
    ItemsPrice: dinheiroRetornoParceiroConsumerSchema,
    OtherFees: dinheiroRetornoParceiroConsumerSchema,
    Discount: dinheiroRetornoParceiroConsumerSchema,
    OrderAmount: dinheiroRetornoParceiroConsumerSchema,
  }),
  Payments: pagamentosRetornoParceiroConsumerSchema,
  Delivery: entregaRetornoParceiroConsumerSchema,
  Customer: clienteRetornoParceiroConsumerSchema.nullish(),
  SourceAppId: z.string().max(256).nullish(),
  SalesChannel: z.string().max(80).nullish(),
  VirtualBrand: z.string().max(240).nullish(),
  LastEvent: z.string().max(80).nullish(),
  OrderPriority: z.string().max(80).nullish(),
  ExtraInfo: z.string().max(2000).nullish(),
  OtherFees: z
    .array(
      z.object({
        Name: z.string().min(1).max(160),
        Type: z.string().min(1).max(80),
        Price: dinheiroRetornoParceiroConsumerSchema,
        ReceivedBy: z.string().min(1).max(80),
        ReceiverDocument: z.string().max(32).nullish(),
        Observation: z.string().max(2000).nullish(),
      }),
    )
    .max(50)
    .nullish(),
  Takeout: z.null().optional(),
  Indoor: z.null().optional(),
});

export const respostaRetornoDetalheParceiroConsumerSchema = z.object({
  statusCode: z.literal(0),
  reasonPhrase: z.string().max(500).nullable().optional(),
});

export type RetornoDetalheParceiroConsumer = z.infer<typeof retornoDetalheParceiroConsumerSchema>;
export type RespostaRetornoDetalheParceiroConsumer = z.infer<
  typeof respostaRetornoDetalheParceiroConsumerSchema
>;

export function validarRetornoDetalheParceiroConsumer(
  valor: unknown,
): RetornoDetalheParceiroConsumer {
  return retornoDetalheParceiroConsumerSchema.parse(valor);
}

export function validarRespostaRetornoDetalheParceiroConsumer(
  valor: unknown,
): RespostaRetornoDetalheParceiroConsumer {
  return respostaRetornoDetalheParceiroConsumerSchema.parse(valor);
}
