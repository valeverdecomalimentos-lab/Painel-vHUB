import type { EntradaImpressaoPedido } from './pedidos-atendimento';

export type RegistroImpressaoPedido = Readonly<{
  token: string;
  lojaId: string;
  pedidoId: string;
}>;
export interface ControleProducaoPedido {
  reservarImpressaoPedido(
    lojaId: string,
    entrada: EntradaImpressaoPedido,
  ): Promise<RegistroImpressaoPedido>;
  concluirImpressaoPedido(
    registro: RegistroImpressaoPedido,
    resultado: 'enviada_impressora' | 'cancelada' | 'indeterminada',
    sessaoCanalId?: string,
  ): Promise<string | undefined>;
}
