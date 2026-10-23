import type {
  ConsultaEnderecoPedido,
  EnderecoCadastradoPedido,
  RegistroFalhaEnderecoPedido,
} from '@contracts/endereco-pedido';
import type {
  EventoMensagemRecebida,
  PersistenciaAtendimento,
  TransacaoAtendimento,
} from '@contracts/index';
import {
  textoPedido,
  normalizarPedido,
  proximaEtapaPagamento,
  type PedidoAssistido,
} from '@domains/atendimento/pedido-assistido';
import { perguntarEtapaPedido } from '@domains/atendimento/resumo-pedido';
import type { AvancoPedido } from '@domains/atendimento/avancar-pedido';
import { avaliarGateEntradaAtendimento, decidirEntradaAtendimento } from '@domains/index';
import { resolverModalidadePedido } from '@domains/atendimento/escolhas-pedido';
import { listaHortifrutiRecebida } from '@domains/atendimento/lista-hortifruti';

export type EnderecoPedidoPreparado = EnderecoCadastradoPedido &
  Readonly<{ pedidoId: string; revisao: number }>;
export async function prepararEnderecoPedido(
  persistencia: PersistenciaAtendimento,
  evento: EventoMensagemRecebida,
  consultar?: ConsultaEnderecoPedido,
  registrarFalha?: RegistroFalhaEnderecoPedido,
): Promise<EnderecoPedidoPreparado | undefined> {
  if (!consultar || evento.direcao !== 'recebida' || evento.conteudo.tipo !== 'texto')
    return undefined;
  const leitura = await persistencia.executar((t) => obterReferenciaEndereco(t, evento));
  if (!leitura.ok) {
    registrarFalha?.('ENDERECO_PEDIDO_INDISPONIVEL');
    return undefined;
  }
  if (!leitura.value) return undefined;
  try {
    const resposta = await consultar({ lojaId: evento.lojaId, contatoId: evento.contatoId });
    if (!resposta) return undefined;
    validarEnderecoPreparado(resposta);
    if (resposta.validaAteEmMs < Date.now()) return undefined;
    return { ...resposta, ...leitura.value };
  } catch {
    registrarFalha?.('ENDERECO_PEDIDO_INDISPONIVEL');
    return undefined;
  }
}
function validarEnderecoPreparado(resposta: EnderecoCadastradoPedido): void {
  if (
    !textoPedido(resposta.endereco, 240) ||
    !textoPedido(resposta.sessaoCanalId, 160) ||
    !Number.isSafeInteger(resposta.validaAteEmMs)
  )
    throw new Error('Preparação de endereço inválida.');
}
function instanteLocal(evento: EventoMensagemRecebida): number {
  return evento.observadaEmMs ?? evento.recebidaEmMs;
}
async function obterReferenciaEndereco(t: TransacaoAtendimento, evento: EventoMensagemRecebida) {
  const mensagem = evento.conteudo.tipo === 'texto' ? evento.conteudo.texto : '';
  const pedido = await t.obterPedidoAtivo?.(evento.lojaId, evento.contatoId);
  const config = await t.obterConfiguracao(evento.lojaId);
  const conversa = await t.obterConversa(evento.lojaId, evento.contatoId);
  if (
    !pedidoPodeConferirEndereco(pedido, mensagem) ||
    !config ||
    !conversa ||
    (await t.entradaAnteriorRetomada(evento))
  )
    return undefined;
  if (!pedidoPedeEnderecoCadastrado(pedido, mensagem)) return undefined;
  const gate = avaliarGateEntradaAtendimento({
    evento: {
      correlacao: evento.correlacao,
      direcao: evento.direcao,
      mensagem,
      agoraEmMs: instanteLocal(evento),
      conversa,
      ...(config.duracaoConversaMs === undefined
        ? {}
        : { duracaoConversaMs: config.duracaoConversaMs }),
      ...comandosConfigurados(config.comandosMenu),
    },
    correlacaoJaProcessada: false,
    atendimentoAutomaticoBloqueado: await t.atendimentoAutomaticoEstaBloqueado(
      evento.lojaId,
      evento.contatoId,
    ),
  });
  return gate.acao === 'processar' &&
    decidirEntradaAtendimento(gate.entrada) === 'continuar_conversa'
    ? { pedidoId: pedido.id, revisao: pedido.revisao }
    : undefined;
}
function pedidoPodeConferirEndereco(
  pedido: PedidoAssistido | undefined,
  mensagem: string,
): pedido is PedidoAssistido {
  return (
    !!pedido &&
    (pedido.estado === 'rascunho' ||
      (!!pedido.recebidoNaPrevia && normalizarPedido(mensagem) === 'resumo'))
  );
}
function pedidoPedeEnderecoCadastrado(pedido: PedidoAssistido, mensagem: string): boolean {
  return (
    !!pedido.enderecoCadastrado ||
    ((pedido.etapa === 'modalidade' ||
      (pedido.setor === 'hortifruti' &&
        pedido.etapa === 'lista_hortifruti' &&
        listaHortifrutiRecebida(pedido.listaHortifruti ?? ''))) &&
      resolverModalidadePedido(mensagem) === 'entrega')
  );
}
export function aplicarEnderecoCadastradoPedido(
  avanco: AvancoPedido,
  atual: PedidoAssistido,
  entrada: Readonly<{ preparada?: EnderecoPedidoPreparado | undefined; agora: number }>,
): AvancoPedido {
  if (avancoNaoConsultaEndereco(avanco)) return avanco;
  if (clienteInformouNovoEndereco(atual, avanco.pedido)) return avanco;
  const preparada = entrada.preparada;
  const vigente = enderecoPreparadoVigente(preparada, atual, entrada.agora);
  if (atual.enderecoCadastrado && !vigente) {
    const { enderecoCadastrado: _origem, ...base } = avanco.pedido;
    const pedido: PedidoAssistido = {
      ...base,
      estado: 'rascunho',
      endereco: '',
      etapa: 'endereco',
    };
    return {
      ...avanco,
      pedido,
      exigeHumano: false,
      texto: `Não foi possível conferir o endereço cadastrado nesta sessão. ${perguntarEtapaPedido(pedido)}`,
    };
  }
  if (!vigente || (!atual.enderecoCadastrado && avanco.pedido.etapa !== 'endereco')) return avanco;
  const pedido: PedidoAssistido = {
    ...avanco.pedido,
    endereco: preparada.endereco,
    enderecoCadastrado: {
      validaAteEmMs: preparada.validaAteEmMs,
      sessaoCanalId: preparada.sessaoCanalId,
    },
    etapa: etapaAposEndereco(atual, avanco.pedido),
  };
  if (atual.enderecoCadastrado && preparada.endereco === atual.endereco)
    return { ...avanco, pedido };
  const conferivel: PedidoAssistido =
    pedido.estado === 'aguardando_revisao'
      ? { ...pedido, estado: 'rascunho', etapa: 'confirmacao' }
      : pedido;
  return {
    ...avanco,
    pedido: conferivel,
    exigeHumano: false,
    texto: `${conferivel.setor === 'hortifruti' ? `Endereço: ${conferivel.endereco}\n\n` : ''}Já há um endereço cadastrado. Confira-o no resumo; para alterá-lo, envie *ATENDENTE*.\n\n${perguntarEtapaPedido(conferivel)}`,
  };
}
function clienteInformouNovoEndereco(atual: PedidoAssistido, proximo: PedidoAssistido): boolean {
  return (
    !!atual.enderecoCadastrado &&
    !proximo.enderecoCadastrado &&
    !!proximo.endereco &&
    proximo.endereco !== atual.endereco
  );
}
function comandosConfigurados(comandos: readonly string[] | undefined) {
  return comandos === undefined ? {} : { comandosMenu: comandos };
}
function avancoNaoConsultaEndereco(avanco: AvancoPedido): boolean {
  return (
    avanco.pedido.estado === 'cancelado' ||
    avanco.pedido.modalidade !== 'entrega' ||
    (avanco.exigeHumano && avanco.pedido.estado === 'rascunho')
  );
}
function enderecoPreparadoVigente(
  preparada: EnderecoPedidoPreparado | undefined,
  atual: PedidoAssistido,
  agora: number,
): preparada is EnderecoPedidoPreparado {
  return (
    preparada?.pedidoId === atual.id &&
    preparada.revisao === atual.revisao &&
    agora <= preparada.validaAteEmMs
  );
}

function etapaAposEndereco(
  atual: PedidoAssistido,
  proximo: PedidoAssistido,
): PedidoAssistido['etapa'] {
  if (atual.enderecoCadastrado) return proximo.etapa;
  return proximo.somenteQuentinhas ? proximaEtapaPagamento(proximo) : 'pagamento';
}
