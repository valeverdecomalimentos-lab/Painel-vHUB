import type { ConfiguracaoAtendimentoLoja } from '@contracts/index';
import {
  itemEmMontagemPedido,
  normalizarPedido,
  type AvancoPedido,
  type PedidoAssistido,
} from '@domains/atendimento/pedido-assistido';
import { cardapioEstaVigente } from '@domains/atendimento/publicacao-cardapio';
import { perguntarEtapaPedido } from '@domains/atendimento/resumo-pedido';
import { numerarOpcoesAtendimento } from '@domains/atendimento/formatacao-atendimento';
import type { PratoCardapio } from '@domains/atendimento/pratos-cardapio';

export function orientarDuvidaMontagem(
  pedido: PedidoAssistido | undefined,
  config: ConfiguracaoAtendimentoLoja,
  mensagem: string,
  agora: number,
): string | undefined {
  if (!permiteOrientacaoMontagem(pedido, config, agora)) return undefined;
  const texto = normalizarPedido(mensagem);
  const publicados = config.publicacaoCardapio?.pratos?.filter((p) => p.publicado) ?? [];
  const citados = publicados.filter((p) => texto.includes(normalizarPedido(p.nome)));
  const [prato] = citados;
  if (
    citados.length === 1 &&
    prato &&
    /\b(vem|acompanha|tem|composicao|ingredientes)\b/u.test(texto)
  ) {
    return [
      `No cardápio publicado, *${prato.nome}* acompanha ${prato.acompanhamentos.join(', ')}.`,
      prato.incluiGuarnicao ? `Guarnições: ${prato.opcoesGuarnicao.join(' / ')}.` : '',
      `Saladas: ${prato.opcoesSalada.join(' / ')}.`,
      'A loja confere disponibilidade e alterações no preparo.',
      'Seu pedido continua como estava. Você pode continuar escolhendo ou perguntar outra coisa.',
    ]
      .filter(Boolean)
      .join('\n\n');
  }
  if (!/\b(salada|guarnicao|opcoes|escolh\w*|entend\w*|explic\w*|ajud\w*|confus\w*)\b/u.test(texto))
    return undefined;
  const exemplo = exemploRespostaItem(pedido);
  return [
    'Vamos por partes. Suas escolhas continuam guardadas.',
    perguntarEtapaPedido(pedido),
    exemplo ? `Você pode responder pelo nome, por exemplo: "${exemplo}".` : '',
    'Pode escrever com suas palavras. Se forem quentinhas diferentes, diga o que vai em cada uma.',
  ]
    .filter(Boolean)
    .join('\n\n');
}

function permiteOrientacaoMontagem(
  pedido: PedidoAssistido | undefined,
  config: ConfiguracaoAtendimentoLoja,
  agora: number,
): pedido is PedidoAssistido {
  return (
    pedido?.estado === 'rascunho' &&
    pedido.setor !== 'hortifruti' &&
    cardapioEstaVigente(config.publicacaoCardapio, agora)
  );
}

function exemploRespostaItem(pedido: PedidoAssistido): string | undefined {
  const item = itemEmMontagemPedido(pedido);
  if (pedido.etapa === 'guarnicao') return item?.prato.opcoesGuarnicao[0];
  if (pedido.etapa === 'salada') return item?.prato.opcoesSalada[0];
  return undefined;
}

export function protegerAvancoPedido(
  anterior: PedidoAssistido,
  avanco: AvancoPedido,
  mensagem: string,
  pratos: readonly PratoCardapio[] = [],
): AvancoPedido {
  if (avanco.exigeHumano || anterior.estado !== 'rascunho' || anterior.setor === 'hortifruti')
    return avanco;
  if (assinaturaMontagem(anterior) !== assinaturaMontagem(avanco.pedido))
    return { ...avanco, pedido: { ...avanco.pedido, tentativasSemAvanco: 0 } };
  if (
    !anterior.itens.length &&
    /^(?:(?:quero|gostaria de|preciso)(?: fazer)? )?(?:um )?(?:novo|outro) pedido[.!]*$/u.test(
      normalizarPedido(mensagem),
    )
  )
    return respostaNovoPedido(avanco, pratos);
  const tentativas = Math.min(3, (anterior.tentativasSemAvanco ?? 0) + 1);
  const pedido = { ...avanco.pedido, tentativasSemAvanco: tentativas };
  if (tentativas < 3)
    return {
      ...avanco,
      pedido,
      texto: textoSemAvanco(avanco, tentativas),
    };
  return {
    pedido: {
      ...pedido,
      requerAtendente: true,
      ...(pedido.solicitacaoInicial ? {} : { solicitacaoInicial: mensagem.trim().slice(0, 400) }),
    },
    exigeHumano: true,
    texto:
      'Suas escolhas continuam anotadas. Vou deixar essa parte para nossa equipe conferir com você por aqui, sem precisar repetir o pedido.',
  };
}

function textoSemAvanco(avanco: AvancoPedido, tentativas: number): string {
  if (avanco.esclarecimentoNecessario) return avanco.texto;
  return `${tentativas === 1 ? 'Não consegui associar essa resposta à escolha que falta.' : 'Vamos resolver somente esta parte, sem recomeçar seu pedido.'}\n\n${perguntarEtapaPedido(avanco.pedido)}\n\nPode dizer o nome da opção ou perguntar o que vem nela.`;
}

function respostaNovoPedido(avanco: AvancoPedido, pratos: readonly PratoCardapio[]): AvancoPedido {
  const opcoesPratos = numerarOpcoesAtendimento(
    pratos.filter((p) => p.publicado).map((p) => p.nome),
  );
  const opcoes = opcoesPratos ? `${opcoesPratos}\n\n` : '';
  return {
    ...avanco,
    pedido: { ...avanco.pedido, tentativasSemAvanco: 0 },
    texto: `Vamos montar um novo pedido. O anterior continua registrado.\n\n${opcoes}${perguntarEtapaPedido(avanco.pedido)}`,
  };
}

function assinaturaMontagem(pedido: PedidoAssistido): string {
  return JSON.stringify([
    pedido.etapa,
    pedido.estado,
    pedido.itens,
    pedido.itemEmMontagem,
    pedido.esclarecimentoPendente,
    pedido.quantidadePendente,
    pedido.modalidade,
    pedido.endereco,
    pedido.enderecoPendente,
    pedido.formaPagamento,
    pedido.troco,
    pedido.observacoes,
    pedido.listaHortifruti,
  ]);
}
