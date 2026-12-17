import type {
  ConfiguracaoAtendimentoLoja,
  EventoMensagemRecebida,
  TransacaoAtendimento,
} from '@contracts/index';
import { instanteRecepcaoAtendimento } from '@contracts/canal-mensageria';
import { criarPedidoAssistido, type PedidoAssistido } from '@domains/atendimento/pedido-assistido';
import { cardapioEstaVigente } from '@domains/atendimento/publicacao-cardapio';
import { aplicarPedidoRapido } from '@domains/atendimento/pedido-rapido';

export async function iniciarPedidoAtendimento(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  config: ConfiguracaoAtendimentoLoja,
  agora: number,
): Promise<PedidoAssistido | undefined> {
  if (await t.obterPedidoAtivo?.(evento.lojaId, evento.contatoId)) return undefined;
  return criarPedidoNaPublicacao(t, evento, { config, agora });
}

export async function criarPedidoNaPublicacao(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  entrada: Readonly<{ config: ConfiguracaoAtendimentoLoja; agora: number }>,
): Promise<PedidoAssistido | undefined> {
  const { config, agora } = entrada;
  const pub = config.publicacaoCardapio;
  if (
    !t.salvarPedido ||
    !pub ||
    !cardapioEstaVigente(pub, agora) ||
    !pub.pratos?.some((p) => p.publicado)
  )
    return undefined;
  const pedido: PedidoAssistido = {
    ...criarPedidoAssistido(
      evento.correlacao,
      pub.data,
      instanteRecepcaoAtendimento(evento),
      pub.somenteQuentinhas !== false,
    ),
    ...(pub.somenteQuentinhas !== false ? { pagamentoNaRetirada: true as const } : {}),
  };
  await t.salvarPedido(evento.lojaId, evento.contatoId, pedido);
  return pedido;
}
export function mensagemIniciaPedidoRestaurante(
  config: ConfiguracaoAtendimentoLoja,
  evento: EventoMensagemRecebida,
  agora: number,
): boolean {
  const pub = config.publicacaoCardapio;
  if (!pub || !cardapioEstaVigente(pub, agora) || evento.conteudo.tipo !== 'texto') return false;
  const candidato = criarPedidoAssistido(
    evento.correlacao,
    pub.data,
    instanteRecepcaoAtendimento(evento),
    pub.somenteQuentinhas !== false,
  );
  const avanco = aplicarPedidoRapido(candidato, pub.pratos ?? [], evento.conteudo.texto, agora);
  return (
    !!avanco &&
    !avanco.exigeHumano &&
    (!!avanco.pedido.itens.length || !!avanco.pedido.quantidadePendente)
  );
}
