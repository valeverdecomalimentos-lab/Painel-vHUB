import type { TransacaoAtendimento, EventoMensagemRecebida } from '@contracts/index';
import type { AvancoPedido } from '@domains/atendimento/pedido-assistido';
import {
  organizacaoListaValida,
  organizarListaLocal,
} from '@domains/atendimento/organizacao-lista-hortifruti';
import { perguntarEtapaPedido } from '@domains/atendimento/resumo-pedido';
import type { InterpretacaoPedidoPreparada } from './interpretar-pedido-ia';

export async function aplicarTraducaoHortifruti(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  entrada: Readonly<{ atual: AvancoPedido; ia?: InterpretacaoPedidoPreparada | undefined }>,
): Promise<AvancoPedido> {
  const { atual, ia } = entrada;
  if (!preparacaoValida(ia, atual)) return atual;
  if (!(await t.configuracaoIaPedidoCoincide?.(evento.lojaId, ia.assinaturaConfiguracao)))
    return atual;
  const organizada = organizacaoProposta(ia, atual);
  if (organizada === undefined) return atual;
  const pedido = { ...atual.pedido, listaHortifrutiOrganizada: organizada };
  return {
    ...atual,
    pedido,
    texto: `*Anotei seu pedido para a loja conferir:*\n\n${organizada}\n\n${perguntarEtapaPedido(pedido)}`,
  };
}
function preparacaoValida(
  ia: InterpretacaoPedidoPreparada | undefined,
  atual: AvancoPedido,
): ia is InterpretacaoPedidoPreparada & { assinaturaConfiguracao: string } {
  return (
    ia?.finalidade === 'organizar_hortifruti' &&
    !!ia.assinaturaConfiguracao &&
    !ia.interpretacao.exigeHumano &&
    !atual.exigeHumano &&
    atual.pedido.setor === 'hortifruti' &&
    atual.pedido.revisao === ia.revisao + 1 &&
    atual.pedido.id === ia.pedidoId
  );
}
function organizacaoProposta(
  ia: InterpretacaoPedidoPreparada,
  atual: AvancoPedido,
): string | undefined {
  const escolhas = ia.interpretacao.escolhas;
  const escolha = escolhas.length === 1 ? escolhas[0] : undefined;
  const original = atual.pedido.listaHortifruti;
  if (
    !original ||
    original !== ia.listaOriginal ||
    escolha?.campo !== 'lista_hortifruti' ||
    escolha.trecho !== original ||
    !organizacaoListaValida(original, escolha.valor)
  )
    return undefined;
  return organizarListaLocal(escolha.valor);
}
