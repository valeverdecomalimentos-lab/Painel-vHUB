import type { EscopoOptOut } from '../domains/atendimento/preferencias-mensagem';
export type RecusaProativaRecebida = Readonly<{
  lojaId: string;
  contatoId: string;
  escopo: EscopoOptOut;
  emMs: number;
}>;
