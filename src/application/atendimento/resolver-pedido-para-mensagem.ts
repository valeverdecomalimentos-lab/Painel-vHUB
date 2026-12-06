import type {
  ConfiguracaoAtendimentoLoja,
  EventoMensagemRecebida,
  TransacaoAtendimento,
} from '@contracts/index';
import type { InterpretacaoPedidoPreparada } from './interpretar-pedido-ia';
import type { PedidoAssistido } from '@domains/atendimento/pedido-assistido';
import { normalizarPedido } from '@domains/atendimento/pedido-assistido';
import { dataOperacionalAtendimento } from '@domains/atendimento/publicacao-cardapio';
import {
  criarPedidoNaPublicacao,
  mensagemIniciaPedidoRestaurante,
} from './iniciar-pedido-atendimento';

export async function resolverPedidoParaMensagem(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  entrada: Readonly<{
    config: ConfiguracaoAtendimentoLoja;
    agora: number;
    ia?: InterpretacaoPedidoPreparada | undefined;
  }>,
): Promise<
  Readonly<{
    pedido: PedidoAssistido | undefined;
    ia: InterpretacaoPedidoPreparada | undefined;
    novo: boolean;
  }>
> {
  const { config, agora, ia } = entrada;
  const pedido = await t.obterPedidoAtivo?.(evento.lojaId, evento.contatoId);
  if (!pedido) return { pedido, ia, novo: false };
  const mensagem = evento.conteudo.tipo === 'texto' ? normalizarPedido(evento.conteudo.texto) : '';
  const explicito =
    /^(?:(?:oi|ola|bom dia|boa tarde|boa noite)[,.! ]+)?(?:(?:quero|gostaria de|preciso)(?: fazer)? )?(?:um )?(?:novo|outro) pedido\b/u.test(
      mensagem,
    );
  const novoDia =
    pedido.dataCardapio !== dataOperacionalAtendimento(agora) &&
    mensagemIniciaPedidoRestaurante(config, evento, agora);
  if (!pedido.recebidoNaPrevia || (!explicito && !novoDia)) return { pedido, ia, novo: false };
  const criado = await criarPedidoNaPublicacao(t, evento, { config, agora });
  return criado ? { pedido: criado, ia: undefined, novo: true } : { pedido, ia, novo: false };
}
