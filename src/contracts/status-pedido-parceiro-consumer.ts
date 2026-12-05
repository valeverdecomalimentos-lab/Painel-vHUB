import { z } from 'zod';

export const alteracaoStatusPedidoParceiroConsumerSchema = z.strictObject({
  orderId: z.string().trim().min(1).max(256),
  status: z.string().trim().min(1).max(80),
  justification: z.string().trim().max(500).optional(),
});

export const respostaStatusPedidoParceiroConsumerSchema = z.strictObject({
  statusCode: z.literal(0),
  reasonPhrase: z.string().max(500).nullable().optional(),
});

export type AlteracaoStatusPedidoParceiroConsumer = z.infer<
  typeof alteracaoStatusPedidoParceiroConsumerSchema
>;
export type RespostaStatusPedidoParceiroConsumer = z.infer<
  typeof respostaStatusPedidoParceiroConsumerSchema
>;

export function validarAlteracaoStatusPedidoParceiroConsumer(
  valor: unknown,
): AlteracaoStatusPedidoParceiroConsumer {
  return alteracaoStatusPedidoParceiroConsumerSchema.parse(valor);
}

export function validarRespostaStatusPedidoParceiroConsumer(
  valor: unknown,
): RespostaStatusPedidoParceiroConsumer {
  return respostaStatusPedidoParceiroConsumerSchema.parse(valor);
}
