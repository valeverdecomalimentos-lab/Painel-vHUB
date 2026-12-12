import { z } from 'zod';

export const CONSUMER_PEDIDO_PREPARAR = 'consumer:pedido:preparar';
export const CONSUMER_PEDIDO_PUBLICAR = 'consumer:pedido:publicar';
export const CONSUMER_PEDIDO_ESTADO = 'consumer:pedido:estado';

export const referenciaPublicacaoAtendimentoConsumerSchema = z.strictObject({
  id: z.string().min(1).max(256),
});

export const entradaPublicacaoAtendimentoConsumerSchema = z.strictObject({
  id: z.string().min(1).max(256),
  revisao: z.number().int().nonnegative(),
  catalogoSha256: z.string().regex(/^[0-9a-f]{64}$/u),
  taxaEntregaCentavos: z.number().int().nonnegative(),
  previsaoEntregaEm: z.iso.datetime(),
  metodoPagamento: z.enum(['PIX', 'DEBIT', 'CREDIT', 'CASH']),
});

export const resumoPublicacaoAtendimentoConsumerSchema = z.strictObject({
  catalogoSha256: z.string().regex(/^[0-9a-f]{64}$/u),
  pedidoId: z.string().min(1).max(256),
  revisao: z.number().int().nonnegative(),
  cliente: z.string().min(1).max(240),
  endereco: z.string().min(1).max(500),
  produtos: z.array(
    z.strictObject({
      codigo: z.string().min(1).max(64),
      nome: z.string().min(1).max(240),
      quantidade: z.number().int().positive(),
      precoUnitarioCentavos: z.number().int().positive(),
    }),
  ),
  subtotalCentavos: z.number().int().positive(),
  taxaEntregaCentavos: z.number().int().nonnegative(),
  totalCentavos: z.number().int().positive(),
  metodoPagamento: z.enum(['PIX', 'DEBIT', 'CREDIT', 'CASH']),
});

export const comprovantePublicacaoAtendimentoConsumerSchema = z.strictObject({
  pedidoExternoId: z.uuid(),
  eventoId: z.uuid(),
  oferecidoEmMs: z.number().int().positive(),
});

export const estadoPublicacaoAtendimentoConsumerSchema = z.strictObject({
  pedidoExternoId: z.uuid(),
  oferecidoEmMs: z.number().int().positive(),
  consultadoEmMs: z.number().int().positive().nullable(),
});

export type EntradaPublicacaoAtendimentoConsumer = z.infer<
  typeof entradaPublicacaoAtendimentoConsumerSchema
>;
export type ResumoPublicacaoAtendimentoConsumer = z.infer<
  typeof resumoPublicacaoAtendimentoConsumerSchema
>;
export type ComprovantePublicacaoAtendimentoConsumer = z.infer<
  typeof comprovantePublicacaoAtendimentoConsumerSchema
>;
export type EstadoPublicacaoAtendimentoConsumer = z.infer<
  typeof estadoPublicacaoAtendimentoConsumerSchema
>;
