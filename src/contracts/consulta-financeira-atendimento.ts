import { z } from 'zod';
import type { ListaComprasAtendimento } from '@domains/atendimento/lista-compras-atendimento';

export const listaComprasAtendimentoSchema = z
  .strictObject({
    compraIds: z.array(z.number().int().positive()).min(1).max(10),
    clienteId: z.number().int().positive(),
    snapshotId: z.number().int().positive(),
    validaAteEmMs: z.number().int().positive(),
    sessaoCanalId: z.string().min(1).max(200).optional(),
  })
  .refine((lista) => new Set(lista.compraIds).size === lista.compraIds.length);

export type SolicitacaoFinanceiraAtendimento = Readonly<{
  lojaId: string;
  contatoId: string;
  tipo: 'saldo' | 'compras' | 'detalhes';
  compraId?: number;
  posicaoCompra?: number;
  listaCompras?: ListaComprasAtendimento;
}>;
export type RespostaFinanceiraAtendimento = Readonly<{
  texto: string;
  exigeHumano: boolean;
  validaAteEmMs?: number;
  sessaoCanalId?: string;
  listaCompras?: ListaComprasAtendimento;
}>;
export type ConsultaFinanceiraAtendimento = (
  solicitacao: SolicitacaoFinanceiraAtendimento,
) => Promise<RespostaFinanceiraAtendimento>;
