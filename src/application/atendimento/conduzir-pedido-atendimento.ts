import type {
  ConfiguracaoAtendimentoLoja,
  EventoMensagemRecebida,
  TransacaoAtendimento,
} from '@contracts/index';
import { instanteRecepcaoAtendimento } from '@contracts/canal-mensageria';
import { resolverOpcaoMenu } from '@domains/atendimento/menu-atendimento';
import {
  criarPedidoAssistido,
  normalizarPedido,
  possuiSolicitacaoLivrePedido,
  type PedidoAssistido,
} from '@domains/atendimento/pedido-assistido';
import { avancarPedidoAssistido, type AvancoPedido } from '@domains/atendimento/avancar-pedido';
import { ehConfirmacaoPedido } from '@domains/atendimento/escolhas-pedido';
import { perguntarEtapaPedido } from '@domains/atendimento/resumo-pedido';
import {
  prazoPublicacaoCardapio,
  dataOperacionalAtendimento,
} from '@domains/atendimento/publicacao-cardapio';
import type { InterpretacaoPedidoPreparada } from './interpretar-pedido-ia';
import { aplicarEscolhasIa, respostaPedidoIa } from '@domains/atendimento/aplicar-escolhas-ia';
import { aplicarPedidoRapido } from '@domains/atendimento/pedido-rapido';
import { possuiRestricaoSensivelPedido } from '@domains/atendimento/restricoes-pedido';
import { pedidoTemPublicacaoVigente } from '@domains/atendimento/retomada-rascunho';
import { aplicarTraducaoHortifruti } from './aplicar-traducao-hortifruti';
import { receberPedidoNaPrevia } from './receber-pedido-na-previa';
import { continuarPedidoRecebido } from './continuar-pedido-recebido';
import { responderPedido } from './responder-pedido-atendimento';
import { resolverPedidoParaMensagem } from './resolver-pedido-para-mensagem';
import { protegerAvancoPedido } from './orientacao-montagem-pedido';
import type { ProdutoHortifrutiPreparado } from './consultar-produto-hortifruti';
import {
  aplicarEnderecoCadastradoPedido,
  type EnderecoPedidoPreparado,
} from './endereco-cadastrado-pedido';

import {
  iniciarPedidoAtendimento,
  mensagemIniciaPedidoRestaurante,
} from './iniciar-pedido-atendimento';
export async function continuarPedidoAtendimento(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  entrada: Readonly<{
    config: ConfiguracaoAtendimentoLoja;
    agora: number;
    ia?: InterpretacaoPedidoPreparada | undefined;
    reiniciar?: boolean;
    endereco?: EnderecoPedidoPreparado | undefined;
    produto?: ProdutoHortifrutiPreparado | undefined;
  }>,
): Promise<boolean> {
  const { config, agora } = entrada;
  const { pedido: atual, ia, novo } = await resolverPedidoParaMensagem(t, evento, entrada);
  if (!atual || !t.salvarPedido) return false;
  const mensagem = textoRecebidoPedido(evento);
  if (pedeCardapioEmTexto(mensagem)) return preservarSetorCardapio(t, evento, atual);
  if (atual.recebidoNaPrevia) return continuarPedidoRecebido(t, evento, atual, entrada.endereco);
  if (atual.estado === 'aguardando_revisao') return false;
  if (await responderMidiaPedido(t, evento)) return true;
  if (solicitaReinicioPedido(mensagem, entrada.reiniciar && !novo)) {
    await cancelarRascunho(t, evento, atual);
    return false;
  }
  const pub = config.publicacaoCardapio;
  const vigente = pedidoTemPublicacaoVigente(atual, config.publicacaoCardapio, agora, mensagem);
  if (await responderConsultaPreparada(t, evento, { atual, produto: entrada.produto, agora }))
    return true;
  const calculadoSemContinuacao = vigente
    ? calcularAvanco({ atual, config, mensagem, agora: instanteRecepcaoAtendimento(evento), ia })
    : encaminharHumano(
        atual,
        instanteRecepcaoAtendimento(evento),
        'Preciso conferir o cardápio de hoje. Suas escolhas estão preservadas; nossa equipe vai continuar com você.',
      );
  const calculado = anexarContinuacaoAposConfirmacao(calculadoSemContinuacao, {
    atual,
    mensagem,
    publicacao: pub,
    vigente,
  });
  const traduzido = await aplicarTraducaoHortifruti(t, evento, { atual: calculado, ia });
  const conferido = conferirEnderecoDaResposta(traduzido, atual, {
    vigente,
    preparada: entrada.endereco,
    agora,
  });
  const avanco = receberPedidoNaPrevia(limitarRespostaPedido(conferido), pub);
  await t.salvarPedido(evento.lojaId, evento.contatoId, avanco.pedido);
  await responderPedido(
    t,
    evento,
    avanco.texto,
    opcoesRespostaPedido(avanco, publicacaoDaResposta(avanco.pedido, vigente ? pub : undefined)),
  );
  return true;
}
function pedeCardapioEmTexto(mensagem: string): boolean {
  return (
    /\b(card[aá]pio|menu do dia)\b/iu.test(mensagem) && resolverOpcaoMenu(mensagem) === 'cardapio'
  );
}
async function cancelarRascunho(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  atual: PedidoAssistido,
): Promise<void> {
  await t.salvarPedido?.(evento.lojaId, evento.contatoId, {
    ...atual,
    estado: 'cancelado',
    revisao: atual.revisao + 1,
    atualizadoEmMs: instanteRecepcaoAtendimento(evento),
  });
}
function conferirEnderecoDaResposta(
  avanco: AvancoPedido,
  atual: PedidoAssistido,
  entrada: Readonly<{
    vigente: boolean;
    preparada: EnderecoPedidoPreparado | undefined;
    agora: number;
  }>,
): AvancoPedido {
  return entrada.vigente ? aplicarEnderecoCadastradoPedido(avanco, atual, entrada) : avanco;
}
function solicitaReinicioPedido(mensagem: string, reiniciar?: boolean): boolean {
  return normalizarPedido(mensagem) === 'menu' || reiniciar === true;
}
async function responderMidiaPedido(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
): Promise<boolean> {
  if (evento.conteudo.tipo === 'texto') return false;
  await responderPedido(
    t,
    evento,
    'Pode enviar sua resposta por escrito? Ainda não consigo ler áudio ou imagem por aqui. Seu pedido está preservado. Se preferir, envie *ATENDENTE* para chamar nossa equipe.',
    { humano: false },
  );
  return true;
}
async function preservarSetorCardapio(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  atual: PedidoAssistido,
): Promise<boolean> {
  if (atual.setor !== 'hortifruti') return false;
  await responderPedido(
    t,
    evento,
    'Sua lista do hortifruti está preservada. Para trocar para o restaurante, envie MENU e escolha Cardápio do dia; para continuar, envie produtos e quantidades ou siga a etapa do pedido.',
    { humano: false },
  );
  return true;
}
function textoRecebidoPedido(evento: EventoMensagemRecebida): string {
  return evento.conteudo.tipo === 'texto' ? evento.conteudo.texto : '';
}
async function responderConsultaPreparada(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  entrada: Readonly<{
    atual: PedidoAssistido;
    produto: ProdutoHortifrutiPreparado | undefined;
    agora: number;
  }>,
): Promise<boolean> {
  const produto = entrada.produto;
  if (!produto) return false;
  const vigente =
    produto.pedidoId === entrada.atual.id && produto.revisao === entrada.atual.revisao;
  const expirou = produto.validaAteEmMs !== undefined && entrada.agora > produto.validaAteEmMs;
  const texto = !vigente
    ? 'Seu pedido foi atualizado. Suas escolhas estão preservadas; nossa equipe vai conferir os detalhes com você.'
    : expirou
      ? 'Nossa equipe vai conferir se temos esse produto hoje e qual o valor.'
      : produto.texto;
  await responderPedido(t, evento, texto, {
    humano: !vigente,
    ...(vigente && !expirou && produto.validaAteEmMs !== undefined
      ? { validaAteEmMs: produto.validaAteEmMs }
      : {}),
  });
  return true;
}
function publicacaoDaResposta(
  pedido: PedidoAssistido,
  pub: ConfiguracaoAtendimentoLoja['publicacaoCardapio'],
) {
  return pedido.setor === 'hortifruti' || pedido.setor === 'a_definir' ? undefined : pub;
}
function opcoesRespostaPedido(
  avanco: AvancoPedido,
  pub: ConfiguracaoAtendimentoLoja['publicacaoCardapio'],
) {
  const origem = avanco.pedido.enderecoCadastrado;
  const publicaEndereco = origem && avanco.texto.includes(`Endereço: ${avanco.pedido.endereco}`);
  const limite = Math.min(
    pub ? prazoPublicacaoCardapio(pub) : Infinity,
    publicaEndereco ? origem.validaAteEmMs : Infinity,
  );
  return {
    humano: avanco.exigeHumano,
    ...(Number.isFinite(limite) ? { validaAteEmMs: limite } : {}),
    ...(publicaEndereco ? { sessaoCanalId: origem.sessaoCanalId } : {}),
  };
}
function priorizarCombinacoesLocais(avanco: AvancoPedido | undefined): AvancoPedido | undefined {
  return avanco &&
    !avanco.exigeHumano &&
    (avanco.esclarecimentoNecessario ||
      avanco.pedido.itens.length > 1 ||
      avanco.pedido.itemEmMontagem !== undefined)
    ? avanco
    : undefined;
}

function calcularAvanco(
  entrada: Readonly<{
    atual: PedidoAssistido;
    config: ConfiguracaoAtendimentoLoja;
    mensagem: string;
    agora: number;
    ia: InterpretacaoPedidoPreparada | undefined;
  }>,
): AvancoPedido {
  const { atual, config, mensagem, agora } = entrada;
  const ia = interpretacaoDoSetor(atual, entrada.ia);
  const pratos = config.publicacaoCardapio?.pratos ?? [];
  const rapido = aplicarPedidoRapido(atual, pratos, mensagem, agora);
  const multiplo = priorizarCombinacoesLocais(rapido);
  if (multiplo) return protegerAvancoPedido(atual, multiplo, mensagem, pratos);
  const aplicavel = interpretacaoVigente(ia, atual);
  if (ia && !aplicavel)
    return encaminharHumano(
      atual,
      agora,
      'O pedido foi atualizado. Nossa equipe vai conferir sua mensagem com você; suas escolhas anteriores continuam anotadas.',
    );
  const assistido = aplicavel
    ? aplicarEscolhasIa({
        pedido: atual,
        pratos,
        mensagem,
        escolhas: ia.interpretacao.escolhas,
        agora,
      })
    : undefined;
  const recusa = aplicavel
    ? responderRecusaIa(ia.interpretacao.exigeHumano, { atual, assistido, rapido, agora })
    : undefined;
  if (recusa) return recusa;
  try {
    const avanco = assistido
      ? { pedido: assistido, texto: respostaPedidoIa(assistido), exigeHumano: false }
      : (rapido ?? avancarPedidoAssistido(atual, pratos, mensagem, agora));
    return protegerAvancoPedido(atual, avanco, mensagem, pratos);
  } catch {
    return encaminharHumano(
      atual,
      agora,
      'Sua mensagem tem bastante detalhe. Nossa equipe vai conferir tudo com você para não deixar nada de fora.',
    );
  }
}
function responderRecusaIa(
  exigeHumano: boolean,
  entrada: Readonly<{
    atual: PedidoAssistido;
    assistido: PedidoAssistido | undefined;
    rapido: AvancoPedido | undefined;
    agora: number;
  }>,
): AvancoPedido | undefined {
  if (!exigeHumano) return undefined;
  if (entrada.rapido?.exigeHumano === false) return entrada.rapido;
  return encaminharHumano(
    entrada.assistido ?? entrada.atual,
    entrada.agora,
    'Nossa equipe vai conferir os detalhes com você antes de confirmar o pedido.',
    !entrada.assistido,
  );
}
function anexarContinuacaoAposConfirmacao(
  avanco: AvancoPedido,
  entrada: Readonly<{
    atual: PedidoAssistido;
    mensagem: string;
    publicacao: ConfiguracaoAtendimentoLoja['publicacaoCardapio'];
    vigente: boolean;
  }>,
): AvancoPedido {
  const continuacao = entrada.publicacao?.mensagemAposConfirmacao?.trim();
  if (
    !continuacao ||
    !entrada.vigente ||
    !pedidoEhRestaurante(entrada.atual) ||
    entrada.atual.etapa !== 'confirmacao' ||
    !ehConfirmacaoPedido(entrada.mensagem) ||
    avanco.pedido.estado !== 'aguardando_revisao'
  )
    return avanco;
  return { ...avanco, texto: `${avanco.texto}\n\n${continuacao}` };
}
function pedidoEhRestaurante(pedido: PedidoAssistido): boolean {
  return pedido.setor !== 'hortifruti' && pedido.setor !== 'a_definir';
}
function interpretacaoDoSetor(
  pedido: PedidoAssistido,
  ia: InterpretacaoPedidoPreparada | undefined,
): InterpretacaoPedidoPreparada | undefined {
  return pedido.setor === 'hortifruti' ? undefined : ia;
}
function interpretacaoVigente(
  ia: InterpretacaoPedidoPreparada | undefined,
  pedido: PedidoAssistido,
): ia is InterpretacaoPedidoPreparada {
  return ia?.pedidoId === pedido.id && ia.revisao === pedido.revisao;
}
function limitarRespostaPedido(avanco: AvancoPedido): AvancoPedido {
  return avanco.texto.length <= 4096
    ? avanco
    : {
        ...avanco,
        texto:
          'Seu pedido tem bastante detalhe! Suas escolhas estão preservadas, e nossa equipe vai conferir o resumo completo com você.',
        exigeHumano: true,
      };
}
function encaminharHumano(
  atual: PedidoAssistido,
  agora: number,
  texto: string,
  incrementar = true,
): AvancoPedido {
  return {
    pedido: { ...atual, revisao: atual.revisao + (incrementar ? 1 : 0), atualizadoEmMs: agora },
    texto,
    exigeHumano: true,
  };
}
export async function apresentarPedidoAtendimento(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  config: ConfiguracaoAtendimentoLoja,
  agora: number,
): Promise<boolean> {
  if (!t.salvarPedido || (await t.obterPedidoAtivo?.(evento.lojaId, evento.contatoId)))
    return false;
  if (await iniciarPedidoPeloTexto(t, evento, config, agora)) return true;
  const pedido: PedidoAssistido = {
    ...criarPedidoAssistido(
      evento.correlacao,
      dataOperacionalAtendimento(agora),
      instanteRecepcaoAtendimento(evento),
      !!config.publicacaoCardapio && config.publicacaoCardapio.somenteQuentinhas !== false,
    ),
    setor: 'a_definir',
    etapa: 'setor',
    ...(config.publicacaoCardapio && config.publicacaoCardapio.somenteQuentinhas !== false
      ? { pagamentoNaRetirada: true as const }
      : {}),
    ...(solicitacaoInicialLivre(evento)
      ? { solicitacaoInicial: textoRecebidoPedido(evento).trim() }
      : {}),
  };
  await t.salvarPedido(evento.lojaId, evento.contatoId, pedido);
  const restricao = possuiRestricaoSensivelPedido(pedido.solicitacaoInicial ?? '');
  await responderPedido(
    t,
    evento,
    restricao
      ? 'Sua solicitação está anotada. Nossa equipe vai conferir os ingredientes e o preparo antes de confirmar com você.'
      : `${pedido.solicitacaoInicial ? 'Anotei seu pedido. Só preciso saber o setor.\n\n' : `${config.menu.nomeLoja}\n\n`}${perguntarEtapaPedido(pedido)}`,
    {
      humano: restricao,
    },
  );
  return true;
}
async function iniciarPedidoPeloTexto(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  config: ConfiguracaoAtendimentoLoja,
  agora: number,
): Promise<boolean> {
  if (!mensagemIniciaPedidoRestaurante(config, evento, agora)) return false;
  if (!(await iniciarPedidoAtendimento(t, evento, config, agora))) return false;
  return continuarPedidoAtendimento(t, evento, { config, agora });
}
function solicitacaoInicialLivre(evento: EventoMensagemRecebida): boolean {
  const texto = textoRecebidoPedido(evento);
  return !resolverOpcaoMenu(texto) && possuiSolicitacaoLivrePedido(texto);
}
