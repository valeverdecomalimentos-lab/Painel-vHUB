import { z } from 'zod';

export const CONSUMER_PARCEIRO_ESTADO = 'consumer:parceiro:estado';
export const CONSUMER_PARCEIRO_EMITIR = 'consumer:parceiro:emitir';

export const estadoCredencialParceiroConsumerSchema = z.strictObject({
  configurada: z.boolean(),
  revogada: z.boolean(),
});

export const emissaoCredencialParceiroConsumerSchema = z.strictObject({
  token: z.string().regex(/^[0-9a-f]{32}\.[0-9a-f]{64}$/u),
});

export type EstadoCredencialParceiroConsumer = z.infer<
  typeof estadoCredencialParceiroConsumerSchema
>;
export type EmissaoCredencialParceiroConsumer = z.infer<
  typeof emissaoCredencialParceiroConsumerSchema
>;
