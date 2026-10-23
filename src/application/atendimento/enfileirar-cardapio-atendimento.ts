import type {
  ConfiguracaoAtendimentoLoja,
  EventoMensagemRecebida,
  TransacaoAtendimento,
} from '@contracts/index';
import {
  cardapioEstaVigente,
  prazoPublicacaoCardapio,
  textoCardapioPublicado,
} from '@domains/atendimento/publicacao-cardapio';
import { descreverPratosCardapio } from '@domains/atendimento/pratos-cardapio';
import { iniciarPedidoAtendimento } from './iniciar-pedido-atendimento';
import { instanteRecepcaoAtendimento } from '@contracts/canal-mensageria';

export async function enfileirarCardapioAtendimento(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  configuracao: ConfiguracaoAtendimentoLoja,
  agoraEmMs: number,
): Promise<'encaminhado_para_intencao'> {
  const publicacao = configuracao.publicacaoCardapio;
  const vigente = cardapioEstaVigente(publicacao, agoraEmMs);
  const pedido = await iniciarPedidoAtendimento(transacao, evento, configuracao, agoraEmMs);
  const orientacao = pedido
    ? 'Para pedir, envie o número ou escreva o nome do prato.\n\n*ATENDENTE* chama nossa equipe.\n*MENU* cancela o pedido que estávamos montando e volta ao início.'
    : '';
  const texto =
    vigente && publicacao
      ? textoCardapioPublicado(
          publicacao,
          configuracao.cardapioTexto ?? '',
          !!configuracao.cardapioImagem,
          { destacar: true, orientacao },
        )
      : 'O cardápio de hoje ainda não foi publicado.\n\nAguarde a atualização da loja ou envie *ATENDENTE* para falar com a equipe.';
  const imagem = vigente && texto.length <= 1024 ? configuracao.cardapioImagem : null;
  await transacao.enfileirarMensagem({
    versao: 1,
    idempotencia: `${evento.lojaId}:${evento.correlacao}:cardapio`,
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    correlacaoOrigem: evento.correlacao,
    finalidade: 'atendimento_solicitado',
    criadaEmMs: evento.recebidaEmMs,
    ...(vigente && publicacao ? { validaAteEmMs: prazoPublicacaoCardapio(publicacao) } : {}),
    conteudo: imagem
      ? { tipo: 'imagem', arquivoId: imagem.arquivoId, legenda: texto }
      : { tipo: 'texto', texto },
  });
  await transacao.salvarConversa(evento.lojaId, evento.contatoId, {
    estado: 'automatica',
    ultimaInteracaoEmMs: instanteRecepcaoAtendimento(evento),
  });
  await transacao.concluirEvento(evento.lojaId, evento.correlacao, 'encaminhado_para_intencao');
  return 'encaminhado_para_intencao';
}

export function orientarPedidoDoDia(
  configuracao: ConfiguracaoAtendimentoLoja,
  agoraEmMs: number,
): Readonly<{ texto: string; validaAteEmMs?: number }> {
  const publicacao = configuracao.publicacaoCardapio;
  const opcoes =
    cardapioEstaVigente(publicacao, agoraEmMs) && publicacao
      ? descreverPratosCardapio(publicacao.pratos ?? [])
      : null;
  const texto = [
    'Informe os itens, quantidades (unidades ou kg), tamanhos e sabores desejados, e se é entrega, retirada ou consumo na loja.',
    opcoes
      ? `Opções publicadas para hoje:\n${opcoes}`
      : 'As opções de pedidos de hoje ainda não foram publicadas. A loja precisa confirmar pratos e acompanhamentos.',
    'Seu pedido ainda não está confirmado. Preço final, disponibilidade, acompanhamentos e entrega exigem confirmação de um atendente.\n\nEnvie *1* para ver o cardápio ou *ATENDENTE* para falar com a loja.',
  ].join('\n\n');
  return {
    texto,
    ...(opcoes && publicacao ? { validaAteEmMs: prazoPublicacaoCardapio(publicacao) } : {}),
  };
}
