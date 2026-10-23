import { normalizarPedido, type PedidoAssistido } from './pedido-assistido';
import { cardapioEstaVigente, type PublicacaoCardapio } from './publicacao-cardapio';
import { escolheRestaurante } from './avancar-setor-pedido';
import { numerarOpcoesAtendimento } from './formatacao-atendimento';
import { simplificarSolicitacaoOpcao } from './escolhas-pedido';

export function pedidoTemPublicacaoVigente(
  pedido: PedidoAssistido,
  publicacao: PublicacaoCardapio | null | undefined,
  agora: number,
  mensagem: string,
): boolean {
  if (
    pedido.setor === 'hortifruti' ||
    (pedido.setor === 'a_definir' && !escolheRestaurante(mensagem))
  )
    return true;
  if (pedido.etapa === 'prato' && !publicacao?.pratos?.some((p) => p.publicado)) return false;
  return (
    cardapioEstaVigente(publicacao, agora) &&
    publicacao?.data === pedido.dataCardapio &&
    pedido.itens.every((i) =>
      publicacao.pratos?.some((p) => JSON.stringify(p) === JSON.stringify(i.prato)),
    )
  );
}
export function resolverRetomadaRascunho(
  mensagem: string,
): 'continuar' | 'recomecar' | 'atendente' | undefined {
  const comando = simplificarSolicitacaoOpcao(normalizarPedido(mensagem))
    .replace(/[.!?]+$/, '')
    .trim();
  if (['1', 'continuar', 'continuar pedido', 'retomar', 'retomar pedido'].includes(comando))
    return 'continuar';
  if (['2', 'recomecar', 'recomecar pedido', 'novo pedido'].includes(comando)) return 'recomecar';
  if (['3', 'atendente', 'humano', 'falar com atendente'].includes(comando)) return 'atendente';
  return undefined;
}
export function perguntarRetomadaRascunho(): string {
  return `*Vamos continuar seu pedido?*\n\nSuas escolhas estão anotadas, mas o pedido ainda não foi confirmado. Como deseja seguir?\n\n${numerarOpcoesAtendimento(['Continuar pedido', 'Recomeçar este pedido', 'Falar com a equipe'])}\n\nEnvie o número ou escreva *CONTINUAR*, *RECOMEÇAR* ou *ATENDENTE*.\n*MENU* cancela o pedido que estávamos montando e volta ao início.`;
}
