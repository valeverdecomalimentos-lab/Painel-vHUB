import type { PratoCardapio } from './pratos-cardapio';
import { itemEmMontagemPedido, atualizarMontagemPedido } from './montagem-quentinhas';
import {
  normalizarPedido,
  textoPedido,
  pedidoEstaCompleto,
  pagamentoPodeSerNaRetirada,
  proximaEtapaRestaurante,
  proximaEtapaPagamento,
  type FormaPagamentoPedido,
  type ItemPedidoAssistido,
  type PedidoAssistido,
  type AvancoPedido,
} from './pedido-assistido';
import { perguntarEtapaPedido, resumirPedidoAssistido } from './resumo-pedido';
import { possuiRestricaoSensivelPedido } from './restricoes-pedido';
import { exigeAtendenteDelivery, reconhecerTrocoPedido } from './delivery-quentinhas';
import { avancarSetorPedido, finalizarSolicitacaoHortifruti } from './avancar-setor-pedido';
import { adicionarPratoPedido } from './adicionar-prato-pedido';
import {
  resolverEscolha,
  simplificarSolicitacaoOpcao,
  resolverModalidadePedido,
  preencherModalidadePedido,
  ehConfirmacaoPedido,
} from './escolhas-pedido';

export type { AvancoPedido } from './pedido-assistido';
export function avancarPedidoAssistido(
  atual: PedidoAssistido,
  pratos: readonly PratoCardapio[],
  mensagem: string,
  agora: number,
): AvancoPedido {
  let pedido = { ...atual, revisao: atual.revisao + 1, atualizadoEmMs: agora };
  const comando = comandoDaEtapa(pedido.etapa, mensagem);
  if (comando === 'resumo') return resposta(pedido, resumirPedidoAssistido(pedido, true));
  if (['cancelar', 'cancela'].includes(comando))
    return {
      pedido: { ...pedido, estado: 'cancelado' },
      texto:
        'Tudo bem, cancelei o pedido que estávamos montando. Envie *MENU* para voltar ao início.',
      exigeHumano: false,
    };
  if (['atendente', 'humano', 'corrigir', 'falar com atendente'].includes(comando))
    return {
      pedido,
      texto:
        'Nossa equipe vai continuar com você por aqui. Suas escolhas e observações estão anotadas.',
      exigeHumano: true,
    };
  if (atual.estado !== 'rascunho')
    return { pedido, texto: 'Nossa equipe está conferindo seu pedido.', exigeHumano: true };
  const restricao = verificarRestricaoOuDelivery(pedido, mensagem);
  if (restricao) return restricao;
  const setor = avancarSetorPedido(pedido, mensagem, pratos);
  if (setor) return setor;
  const interrupcao = verificarInterrupcaoPedido(pedido, mensagem);
  if (interrupcao) return interrupcao;
  const adicional = adicionarPratoPedido(pedido, pratos, mensagem);
  if (adicional) return adicional;
  if (observacaoForaDaEtapa(pedido, comando)) {
    const item = itemEmMontagemPedido(pedido);
    if (item)
      pedido = substituirItem(pedido, {
        ...item,
        observacoes: anexar(item.observacoes, mensagem, 240),
      });
    else pedido = { ...pedido, observacoes: anexar(pedido.observacoes, mensagem, 400) };
    return resposta(pedido, 'Observação anotada.');
  }
  pedido = aplicarEtapa(
    pedido,
    pratos.filter((p) => p.publicado),
    mensagem,
  );
  pedido = atualizarMontagemPedido(pedido, proximaEtapaRestaurante);
  pedido = ajustarEtapaPreenchida(pedido, atual.etapa);
  if (pedido.estado === 'aguardando_revisao') return responderRevisaoPedido(pedido);
  return resposta(pedido);
}
function ajustarEtapaPreenchida(
  pedido: PedidoAssistido,
  anterior: PedidoAssistido['etapa'],
): PedidoAssistido {
  if (pedido.setor === 'hortifruti') return pedido;
  if (
    ['prato', 'quantidade', 'formato', 'guarnicao', 'salada'].includes(anterior) &&
    pedido.etapa !== anterior
  )
    return { ...pedido, etapa: proximaEtapaRestaurante(pedido) };
  return pedido.etapa === 'pagamento' && pedido.formaPagamento
    ? { ...pedido, etapa: proximaEtapaPagamento(pedido) }
    : pedido;
}
function responderRevisaoPedido(pedido: PedidoAssistido): AvancoPedido {
  return {
    pedido,
    texto:
      pedido.setor === 'hortifruti'
        ? `*Pedido recebido!*\n\n${resumirPedidoAssistido(pedido, true)}\n\nNossa equipe vai confirmar os produtos e o valor e combinar a ${pedido.modalidade ?? 'entrega ou retirada'} com você.\nPara ajustar, envie *ATENDENTE*.`
        : '*Recebi sua confirmação!* Nossa equipe vai conferir suas escolhas, confirmar o valor e avisar sobre o preparo. Para ajustar algo, envie *ATENDENTE*.',
    exigeHumano: true,
  };
}
function verificarInterrupcaoPedido(
  pedido: PedidoAssistido,
  mensagem: string,
): AvancoPedido | undefined {
  if (
    !mensagem.trim() ||
    (['modalidade', 'confirmacao'].includes(pedido.etapa) &&
      semObservacoes(comandoDaEtapa(pedido.etapa, mensagem)))
  )
    return resposta(pedido);
  if (mensagem.length > 400 || Array.from(mensagem).some((c) => c.charCodeAt(0) < 32))
    return {
      pedido,
      texto: 'Nossa equipe vai conferir sua mensagem com você. Seu pedido continua anotado.',
      exigeHumano: true,
    };
  if (/\?|\b(preco|valor|custa|disponivel|estoque)\b/.test(normalizarPedido(mensagem)))
    return {
      pedido,
      texto:
        'Nossa equipe vai tirar essa dúvida antes de seguir com o pedido. Suas escolhas continuam anotadas.',
      exigeHumano: true,
    };
  return undefined;
}
function verificarRestricaoPedido(
  pedido: PedidoAssistido,
  mensagem: string,
): AvancoPedido | undefined {
  if (!possuiRestricaoSensivelPedido(mensagem)) return undefined;
  const observacoes = [pedido.observacoes, mensagem.replace(/[\r\n]+/g, '; ').trim()]
    .filter(Boolean)
    .join('; ');
  return {
    pedido: {
      ...pedido,
      observacoes: observacoes.length <= 400 ? observacoes : pedido.observacoes,
    },
    texto:
      'Nossa equipe vai conferir sua mensagem completa, os ingredientes e o preparo antes de confirmar se podemos atender com segurança. Suas escolhas anteriores continuam anotadas.',
    exigeHumano: true,
  };
}
function resposta(pedido: PedidoAssistido, prefixo = ''): AvancoPedido {
  return {
    pedido,
    texto: [prefixo, perguntarEtapaPedido(pedido)].filter(Boolean).join('\n\n'),
    exigeHumano: false,
  };
}
function aplicarEtapa(
  pedido: PedidoAssistido,
  pratos: readonly PratoCardapio[],
  mensagem: string,
): PedidoAssistido {
  const comando = comandoDaEtapa(pedido.etapa, mensagem);
  if (pedido.etapa === 'prato') return escolherPrato(pedido, pratos, comando);
  if (['quantidade', 'formato', 'guarnicao', 'salada', 'observacao_item'].includes(pedido.etapa))
    return preencherItem(pedido, mensagem);
  const transicoes: Partial<Record<PedidoAssistido['etapa'], () => PedidoAssistido>> = {
    mais_itens: () =>
      comando === 'mais'
        ? { ...pedido, etapa: 'prato' }
        : ['finalizar', 'nao', 'não'].includes(comando)
          ? { ...pedido, etapa: 'modalidade' }
          : pedido,
    modalidade: () => preencherModalidadePedido(pedido, comando),
    endereco: () =>
      mensagem.trim()
        ? { ...pedido, endereco: textoPedido(mensagem, 240), etapa: 'pagamento' }
        : pedido,
    pagamento: () => escolherPagamento(pedido, comando),
    troco: () => {
      const troco = reconhecerTrocoPedido(mensagem);
      return troco ? { ...pedido, troco, etapa: 'confirmacao' } : pedido;
    },
    observacao_pedido: () => ({
      ...pedido,
      observacoes: semObservacoes(comando)
        ? pedido.observacoes
        : anexar(pedido.observacoes, mensagem, 400),
      etapa: 'confirmacao',
    }),
    confirmacao: () =>
      comando !== 'confirmar'
        ? pedido
        : !pedido.formaPagamento && !pagamentoPodeSerNaRetirada(pedido)
          ? { ...pedido, etapa: 'pagamento' }
          : pedidoEstaCompleto(pedido)
            ? { ...pedido, estado: 'aguardando_revisao' }
            : { ...pedido, etapa: proximaEtapaRestaurante(pedido) },
  };
  return transicoes[pedido.etapa]?.() ?? pedido;
}
function escolherPrato(
  pedido: PedidoAssistido,
  pratos: readonly PratoCardapio[],
  comando: string,
): PedidoAssistido {
  const nome = resolverEscolha(
    pratos.map((p) => p.nome),
    comando,
  );
  const prato = pratos.find((p) => p.nome === nome);
  if (!prato || pedido.itens.length >= 8) return pedido;
  const { quantidadePendente, ...base } = pedido;
  return {
    ...base,
    etapa: 'quantidade',
    itens: [
      ...pedido.itens,
      {
        prato,
        quantidade: quantidadePendente ?? null,
        formato: pedido.somenteQuentinhas ? 'QT' : null,
        guarnicao: null,
        salada: null,
        observacoes: '',
      },
    ],
  };
}
function preencherItem(pedido: PedidoAssistido, mensagem: string): PedidoAssistido {
  const item = itemEmMontagemPedido(pedido);
  if (!item) return pedido;
  const comando = comandoDaEtapa(pedido.etapa, mensagem);
  const quantidade = /^\d{1,2}$/.test(comando) ? Number(comando) : null;
  const etapas: Partial<Record<PedidoAssistido['etapa'], () => PedidoAssistido>> = {
    quantidade: () =>
      quantidade && quantidade <= 50
        ? substituirItem({ ...pedido, etapa: 'formato' }, { ...item, quantidade })
        : pedido,
    formato: () => escolherFormato(pedido, item, mensagem),
    guarnicao: () => selecionarAcompanhamento(pedido, item, 'guarnicao', comando),
    salada: () => selecionarAcompanhamento(pedido, item, 'salada', comando),
    observacao_item: () =>
      comando === 'finalizar'
        ? { ...pedido, etapa: 'modalidade' }
        : comando === 'mais'
          ? { ...pedido, etapa: 'prato' }
          : substituirItem(
              { ...pedido, etapa: 'modalidade' },
              {
                ...item,
                observacoes: semObservacoes(comando)
                  ? item.observacoes
                  : anexar(item.observacoes, mensagem, 240),
              },
            ),
  };
  return etapas[pedido.etapa]?.() ?? pedido;
}
function escolherFormato(
  pedido: PedidoAssistido,
  item: ItemPedidoAssistido,
  mensagem: string,
): PedidoAssistido {
  const formato = resolverEscolha(['QT', 'EX', 'RF'], mensagem) ?? mensagem.trim();
  if (!/^[\p{L}][\p{L}\d ._-]{0,79}$/u.test(formato)) return pedido;
  return substituirItem(
    { ...pedido, etapa: item.prato.incluiGuarnicao ? 'guarnicao' : 'salada' },
    { ...item, formato },
  );
}
function selecionarAcompanhamento(
  pedido: PedidoAssistido,
  item: ItemPedidoAssistido,
  campo: 'guarnicao' | 'salada',
  comando: string,
): PedidoAssistido {
  const valor = resolverEscolha(
    campo === 'guarnicao' ? item.prato.opcoesGuarnicao : item.prato.opcoesSalada,
    comando,
  );
  if (!valor) return pedido;
  return substituirItem(
    { ...pedido, etapa: campo === 'guarnicao' ? 'salada' : 'modalidade' },
    { ...item, [campo]: valor },
  );
}
function escolherPagamento(pedido: PedidoAssistido, comando: string): PedidoAssistido {
  if (pedido.somenteQuentinhas) return escolherPagamentoDelivery(pedido, comando);
  const formas: Readonly<Record<string, FormaPagamentoPedido>> = {
    '1': 'pix',
    pix: 'pix',
    '2': 'debito',
    debito: 'debito',
    'cartao de debito': 'debito',
    '3': 'credito',
    credito: 'credito',
    'cartao de credito': 'credito',
    '4': 'dinheiro',
    dinheiro: 'dinheiro',
  };
  const formaPagamento = Object.hasOwn(formas, comando) ? formas[comando] : undefined;
  if (!formaPagamento) return pedido;
  const preenchido: PedidoAssistido = { ...pedido, formaPagamento, etapa: 'confirmacao' };
  return pedido.setor === 'hortifruti' ? finalizarSolicitacaoHortifruti(preenchido) : preenchido;
}
function escolherPagamentoDelivery(pedido: PedidoAssistido, comando: string): PedidoAssistido {
  const dinheiro = ['1', 'sim', 'dinheiro', 'em dinheiro'].includes(comando);
  const maquininha = [
    '2',
    'nao',
    'cartao',
    'pix',
    'debito',
    'credito',
    'maquininha',
    'cartao ou pix',
    'nao, cartao ou pix',
  ].includes(comando);
  if (!dinheiro && !maquininha) return pedido;
  const { troco: _anterior, ...base } = pedido;
  const preenchido: PedidoAssistido = {
    ...base,
    formaPagamento: dinheiro ? 'dinheiro' : 'maquininha',
  };
  return { ...preenchido, etapa: proximaEtapaPagamento(preenchido) };
}
export function substituirItem(
  pedido: PedidoAssistido,
  item: ItemPedidoAssistido,
): PedidoAssistido {
  const indice = pedido.itemEmMontagem ?? pedido.itens.length - 1;
  return { ...pedido, itens: pedido.itens.with(indice, item) };
}
function semObservacoes(comando: string): boolean {
  return [
    'sem observacao',
    'sem observacoes',
    'nenhuma',
    'nenhum',
    'nada',
    'sem nada',
    'nao',
    'nao tenho',
    'ok',
    'vazio',
    'vazia',
    '-',
    '.',
  ].includes(comando);
}
function comandoDaEtapa(etapa: PedidoAssistido['etapa'], mensagem: string): string {
  const comando = simplificarSolicitacaoOpcao(normalizarPedido(mensagem).replace(/[.!;,]+$/u, ''));
  if (['observacao_item', 'mais_itens'].includes(etapa)) {
    if (['1', 'continuar', 'finalizar'].includes(comando)) return 'finalizar';
    if (['2', 'mais', 'adicionar prato', 'mais um prato'].includes(comando)) return 'mais';
  }
  if (etapa === 'observacao_pedido' && comando === '1') return 'sem observacoes';
  if (etapa === 'confirmacao') {
    if (ehConfirmacaoPedido(mensagem)) return 'confirmar';
    if (['2', 'corrigir', 'pedir ajuste'].includes(comando)) return 'corrigir';
  }
  return comando;
}
function ehObservacao(pedido: PedidoAssistido, comando: string): boolean {
  if (/\b(sem |nao quero|separad[oa]|observacao)/.test(comando)) return true;
  if (pedido.setor === 'hortifruti' || !['modalidade', 'confirmacao'].includes(pedido.etapa))
    return false;
  if (resolverModalidadePedido(comando)) return false;
  if (
    /^(mais|finalizar|continuar|confirmar(?: escolhas)?|menu|inicio|pix|debito|credito|dinheiro|sim|oi|ola|obrigad[oa]|bom dia|boa tarde|boa noite|qt|ex|rf)$/u.test(
      comando,
    ) ||
    /^\d{1,2}\s*(qt|ex|rf)$/u.test(comando)
  )
    return false;
  return /\p{L}{2}/u.test(comando);
}
function anexar(anterior: string, mensagem: string, limite: number): string {
  return textoPedido([anterior, mensagem.trim()].filter(Boolean).join('; '), limite);
}
function verificarDelivery(pedido: PedidoAssistido, mensagem: string): AvancoPedido | undefined {
  return exigeAtendenteDelivery(pedido, mensagem)
    ? {
        pedido,
        exigeHumano: true,
        texto:
          'Por aqui montamos pedidos de quentinhas para entrega ou retirada. Nossa equipe ajuda com reservas e outras solicitações. Suas escolhas estão anotadas.',
      }
    : undefined;
}
function observacaoForaDaEtapa(pedido: PedidoAssistido, comando: string): boolean {
  return (
    ehObservacao(pedido, comando) &&
    !['observacao_item', 'observacao_pedido', 'endereco', 'troco'].includes(pedido.etapa)
  );
}
function verificarRestricaoOuDelivery(
  pedido: PedidoAssistido,
  mensagem: string,
): AvancoPedido | undefined {
  return verificarRestricaoPedido(pedido, mensagem) ?? verificarDelivery(pedido, mensagem);
}
