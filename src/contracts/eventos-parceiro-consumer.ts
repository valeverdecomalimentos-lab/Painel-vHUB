import { z } from 'zod';

const eventoParceiroConsumerSchema = z.strictObject({
  id: z.uuid(),
  orderId: z.uuid(),
  createdAt: z.iso.datetime({ offset: true }),
  fullCode: z.string().min(1),
  code: z.string().min(1),
});

export const consultaEventosParceiroConsumerSchema = z.strictObject({
  items: z.array(eventoParceiroConsumerSchema),
  statusCode: z.literal(0),
  reasonPhrase: z.string().nullable().optional(),
});

export type ConsultaEventosParceiroConsumer = z.infer<typeof consultaEventosParceiroConsumerSchema>;

export function validarConsultaEventosParceiroConsumer(
  valor: unknown,
): ConsultaEventosParceiroConsumer {
  return consultaEventosParceiroConsumerSchema.parse(valor);
}
