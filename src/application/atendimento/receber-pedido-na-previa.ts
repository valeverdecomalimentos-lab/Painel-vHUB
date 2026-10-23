import {
  pedidoEstaCompleto,
  pagamentoPodeSerNaRetirada,
  type AvancoPedido,
  type PedidoAssistido,
} from '@domains/atendimento/pedido-assistido';
import { resumirPedidoAssistido } from '@domains/atendimento/resumo-pedido';
import type { PublicacaoCardapio } from '@domains/atendimento/publicacao-cardapio';

export function receberPedidoNaPrevia(
  avanco: AvancoPedido,
  publicacao: PublicacaoCardapio | null | undefined,
): AvancoPedido {
  if (avanco.exigeHumano || !podeReceberNaPrevia(avanco.pedido)) return avanco;
  const pedido: PedidoAssistido = {
    ...avanco.pedido,
    estado: 'aguardando_revisao',
    recebidoNaPrevia: true,
  };
  const texto = textoPreviaRecebida(pedido, publicacao?.mensagemAposConfirmacao);
  return texto.length <= 4096
    ? { pedido, texto, exigeHumano: false }
    : {
        ...avanco,
        exigeHumano: true,
        texto:
          'Suas escolhas estão anotadas. Nossa equipe vai conferir a notinha completa com você.',
      };
}
function podeReceberNaPrevia(pedido: PedidoAssistido): boolean {
  return (
    pedido.setor !== 'hortifruti' &&
    pedido.setor !== 'a_definir' &&
    pedido.estado === 'rascunho' &&
    (!!pedido.formaPagamento || pagamentoPodeSerNaRetirada(pedido)) &&
    pedido.etapa === 'confirmacao' &&
    pedidoEstaCompleto(pedido)
  );
}
function textoPreviaRecebida(pedido: PedidoAssistido, continuacao = ''): string {
  return [
    '*Pedido recebido e confirmado!*',
    resumirPedidoAssistido(pedido, true),
    'Confira sua notinha. Para corrigir algo ou acrescentar uma bebida, escreva aqui. A equipe confere valores e disponibilidade; avisaremos quando seguir para produção.',
    continuacao.trim(),
  ]
    .filter(Boolean)
    .join('\n\n');
}
