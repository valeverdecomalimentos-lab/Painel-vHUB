import { normalizarPedido, type AvancoPedido, type PedidoAssistido } from './pedido-assistido';
import type { PratoCardapio } from './pratos-cardapio';
import { numerarOpcoesAtendimento } from './formatacao-atendimento';

export function adicionarPratoPedido(
  pedido: PedidoAssistido,
  pratos: readonly PratoCardapio[],
  mensagem: string,
): AvancoPedido | undefined {
  if (pedido.estado !== 'rascunho' || pedido.setor === 'hortifruti' || !pedido.itens.length)
    return undefined;
  if (!['modalidade', 'endereco', 'pagamento', 'troco', 'confirmacao'].includes(pedido.etapa))
    return undefined;
  const comando = normalizarPedido(mensagem).replace(/[.!;,]+$/u, '');
  if (
    !/^(?:mais|mais uma|outra quentinha|mais uma quentinha|adicionar (?:prato|quentinha)|mais um prato)$/u.test(
      comando,
    )
  )
    return undefined;
  if (pedido.itens.length >= 8)
    return {
      pedido,
      exigeHumano: true,
      texto:
        'Suas quentinhas estão anotadas. Nossa equipe vai ajudar a incluir mais combinações nesta comanda.',
    };
  return {
    pedido: { ...pedido, etapa: 'prato' },
    exigeHumano: false,
    texto: `*Vamos adicionar outra quentinha à mesma comanda.*\n\n${numerarOpcoesAtendimento(pratos.filter((p) => p.publicado).map((p) => p.nome))}\n\nEscolha o prato pelo número ou nome. Pode repetir o prato e escolher outra guarnição ou salada.`,
  };
}
