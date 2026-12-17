import { z } from 'zod';

export const CONSUMER_CATALOGO_ESTADO = 'consumer:catalogo:estado';
export const CONSUMER_CATALOGO_IMPORTAR = 'consumer:catalogo:importar';

export const produtoCatalogoExportadoConsumerSchema = z.strictObject({
  codigo: z.string().regex(/^[\w-]{1,64}$/u),
  nome: z.string().min(1).max(240),
  categoria: z.string().min(1).max(160),
  precoCentavos: z.number().int().nonnegative(),
});

export const catalogoExportadoConsumerSchema = z.strictObject({
  sha256: z.string().regex(/^[0-9a-f]{64}$/u),
  importadoEm: z.iso.datetime(),
  produtos: z.array(produtoCatalogoExportadoConsumerSchema).min(1).max(2000),
});

export const estadoCatalogoConsumerSchema = z.strictObject({
  importadoEm: z.iso.datetime(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/u),
  quantidadeProdutos: z.number().int().positive().max(2000),
});

export type ProdutoCatalogoExportadoConsumer = z.infer<
  typeof produtoCatalogoExportadoConsumerSchema
>;
export type CatalogoExportadoConsumer = z.infer<typeof catalogoExportadoConsumerSchema>;
export type EstadoCatalogoConsumer = z.infer<typeof estadoCatalogoConsumerSchema>;
