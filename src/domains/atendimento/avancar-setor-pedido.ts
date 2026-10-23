import { normalizarPedido, type PedidoAssistido } from './pedido-assistido';
import { listaHortifrutiRecebida, textoListaHortifruti } from './lista-hortifruti';
import { perguntarEtapaPedido } from './resumo-pedido';
import type { AvancoPedido } from './pedido-assistido';
import type { PratoCardapio } from './pratos-cardapio';
import { possuiRestricaoSensivelPedido } from './restricoes-pedido';
import {
  simplificarSolicitacaoOpcao,
  resolverModalidadePedido,
  preencherModalidadePedido,
} from './escolhas-pedido';
import { numerarOpcoesAtendimento } from './formatacao-atendimento';
export function avancarSetorPedido(
  pedido: PedidoAssistido,
  mensagem: string,
  pratos: readonly PratoCardapio[],
): AvancoPedido | undefined {
  if (pedido.etapa === 'setor') return selecionarSetor(pedido, mensagem, pratos);
  if (
    pedido.setor === 'hortifruti' &&
    pedido.etapa === 'lista_hortifruti' &&
    listaHortifrutiRecebida(pedido.listaHortifruti ?? '') &&
    resolverModalidadePedido(mensagem)
  )
    return responder(preencherModalidadePedido(pedido, mensagem));
  if (pedido.setor === 'hortifruti' && /^lista\s*:/i.test(mensagem.trim()))
    return preencherLista(pedido, mensagem);
  if (pedido.setor === 'hortifruti' && pedido.etapa === 'modalidade')
    return acrescentarNaModalidade(pedido, mensagem);
  if (pedido.etapa !== 'lista_hortifruti') return undefined;
  return preencherLista(pedido, mensagem);
}
function acrescentarNaModalidade(
  pedido: PedidoAssistido,
  mensagem: string,
): AvancoPedido | undefined {
  if (resolverModalidadePedido(mensagem)) return undefined;
  if (normalizarPedido(mensagem) === 'mais')
    return responder(
      { ...pedido, etapa: 'lista_hortifruti' },
      'Sua lista continua anotada. Pode escrever os outros produtos do seu jeito.',
    );
  if (listaHortifrutiRecebida(mensagem)) return preencherLista(pedido, mensagem);
  return undefined;
}
function preencherLista(pedido: PedidoAssistido, mensagem: string): AvancoPedido {
  if (
    normalizarPedido(mensagem) === 'finalizar' &&
    listaHortifrutiRecebida(pedido.listaHortifruti ?? '')
  )
    return responder({ ...pedido, etapa: 'modalidade' });
  if (normalizarPedido(mensagem) === 'finalizar')
    return responder(pedido, 'Ainda não há pedido anotado. Escreva o que deseja comprar.');
  if (
    !possuiRestricaoSensivelPedido(mensagem) &&
    /\?|\b(preco|valor|custa|disponivel|estoque)\b/.test(normalizarPedido(mensagem))
  )
    return {
      pedido,
      exigeHumano: true,
      texto:
        'Nossa equipe vai conferir essa dúvida sobre os produtos e os valores com você. Sua lista continua anotada.',
    };
  return registrarLista(pedido, mensagem);
}
function selecionarSetor(
  pedido: PedidoAssistido,
  mensagem: string,
  pratos: readonly PratoCardapio[],
): AvancoPedido {
  if (escolheRestaurante(mensagem))
    return responder(
      { ...pedido, setor: 'restaurante', etapa: 'prato' },
      numerarOpcoesAtendimento(pratos.filter((p) => p.publicado).map((p) => p.nome)),
    );
  if (
    ['2', 'hortifruti', 'hortifrute', 'hortifruti e produtos', 'produtos'].includes(
      simplificarSolicitacaoOpcao(normalizarPedido(mensagem)),
    )
  ) {
    const { somenteQuentinhas: _politica, pagamentoNaRetirada: _retirada, ...base } = pedido;
    const hortifruti: PedidoAssistido = {
      ...base,
      setor: 'hortifruti',
      etapa: 'lista_hortifruti',
    };
    return pedido.solicitacaoInicial
      ? preencherLista(hortifruti, pedido.solicitacaoInicial)
      : responder(hortifruti);
  }
  return responder(pedido);
}
function registrarLista(pedido: PedidoAssistido, mensagem: string): AvancoPedido {
  const substitui = /^lista\s*:/i.test(mensagem.trim());
  const recebida = textoListaHortifruti(
    substitui ? mensagem.trim().replace(/^lista\s*:/i, '') : mensagem,
  );
  if (!listaHortifrutiRecebida(recebida))
    return responder(
      pedido,
      'Escreva os produtos que deseja, do seu jeito. O pedido anterior está preservado. *ATENDENTE* chama a loja.',
    );
  const nova = substitui
    ? recebida
    : removerLinhasRepetidas(recebida, pedido.listaHortifruti ?? '');
  if (!nova)
    return responder(
      pedido,
      'Essa linha já está anotada.\n\nPara corrigir, envie *LISTA:* com todos os produtos ou *ATENDENTE*.',
    );
  const listaHortifruti = textoListaHortifruti(
    substitui || !pedido.listaHortifruti ? nova : `${pedido.listaHortifruti}\n${nova}`,
  );
  if (possuiRestricaoSensivelPedido(mensagem))
    return {
      pedido: { ...pedido, listaHortifruti },
      exigeHumano: true,
      texto:
        'Anotei seu cuidado com a alimentação. Nossa equipe precisa conferir os ingredientes e o preparo antes de confirmar se podemos atender com segurança.',
    };
  const completo = listaHortifrutiRecebida(listaHortifruti);
  const { solicitacaoInicial: _inicial, listaHortifrutiOrganizada: _organizada, ...base } = pedido;
  return responder(
    {
      ...(completo ? base : pedido),
      listaHortifruti,
      etapa: completo ? 'modalidade' : 'lista_hortifruti',
    },
    completo
      ? 'Anotei seu pedido! Nossa equipe vai conferir os produtos, as quantidades e os valores com você.'
      : 'Envie seu pedido em até 30 linhas. Para corrigir, use *LISTA:* com o pedido completo, ou peça *ATENDENTE*.',
  );
}
function removerLinhasRepetidas(nova: string, anterior: string): string {
  const linhas = nova.split(/[\n;]/);
  const anotadas = new Set(anterior.split(/[\n;]/).map(normalizarPedido));
  const ineditas = linhas.filter((linha) => {
    const normalizada = normalizarPedido(linha);
    if (anotadas.has(normalizada)) return false;
    anotadas.add(normalizada);
    return true;
  });
  return ineditas.length === linhas.length ? nova : ineditas.join('\n');
}
export function finalizarSolicitacaoHortifruti(pedido: PedidoAssistido): PedidoAssistido {
  if (!listaHortifrutiRecebida(pedido.listaHortifruti ?? ''))
    return { ...pedido, etapa: 'lista_hortifruti' };
  if (!pedido.modalidade) return { ...pedido, etapa: 'modalidade' };
  if (pedido.modalidade === 'entrega' && !pedido.endereco) return { ...pedido, etapa: 'endereco' };
  if (!pedido.formaPagamento) return { ...pedido, etapa: 'pagamento' };
  return { ...pedido, etapa: 'confirmacao', estado: 'aguardando_revisao' };
}
export function escolheRestaurante(mensagem: string): boolean {
  return ['1', 'restaurante', 'refeicao', 'comida'].includes(
    simplificarSolicitacaoOpcao(normalizarPedido(mensagem)),
  );
}
function responder(pedido: PedidoAssistido, prefixo = ''): AvancoPedido {
  return {
    pedido,
    exigeHumano: false,
    texto: [prefixo, perguntarEtapaPedido(pedido)].filter(Boolean).join('\n\n'),
  };
}
