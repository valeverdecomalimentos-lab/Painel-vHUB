import { z } from 'zod';

export const CONSUMER_PARCEIRO_ESTADO = 'consumer:parceiro:estado';
export const CONSUMER_PARCEIRO_EMITIR = 'consumer:parceiro:emitir';
export const CONSUMER_PARCEIRO_SERVICO_ESTADO = 'consumer:parceiro:servico-estado';
export const CONSUMER_PARCEIRO_SERVICO_INICIAR = 'consumer:parceiro:servico-iniciar';
export const CONSUMER_PARCEIRO_SERVICO_PARAR = 'consumer:parceiro:servico-parar';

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

export const estadoServicoParceiroConsumerSchema = z.discriminatedUnion('ativo', [
  z.strictObject({ ativo: z.literal(false), urls: z.null() }),
  z.strictObject({
    ativo: z.literal(true),
    ultimaConsultaEm: z.iso.datetime().optional(),
    chamadas: z.strictObject({
      polling: z.number().int().nonnegative(),
      detalhe: z.number().int().nonnegative(),
      status: z.number().int().nonnegative(),
      retornoDetalhe: z.number().int().nonnegative(),
    }),
    urls: z.strictObject({
      polling: z.url(),
      detalhe: z.url(),
      status: z.url(),
      retornoDetalhe: z.url(),
    }),
  }),
]);

export type EstadoServicoParceiroConsumer = z.infer<typeof estadoServicoParceiroConsumerSchema>;
