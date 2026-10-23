import type {
  ConfiguracaoAtendimentoLoja,
  EventoMensagemRecebida,
  FalhaPersistenciaAtendimento,
  PersistenciaAtendimento,
  TransacaoAtendimento,
} from '@contracts/index';
import { instanteRecepcaoAtendimento } from '@contracts/canal-mensageria';
import {
  avaliarGateEntradaAtendimento,
  decidirEntradaAtendimento,
  resolverOpcaoMenu,
  type EventoEntradaAtendimento,
} from '@domains/index';
import type { Result } from '@shared/result';
import type { ConsultaFinanceiraAtendimento } from '@contracts/consulta-financeira-atendimento';
import {
  enfileirarCardapioAtendimento,
  orientarPedidoDoDia,
} from './enfileirar-cardapio-atendimento';
import {
  reconhecerConsultaFinanceira,
  enfileirarConsultaFinanceira,
  enfileirarConsultaFinanceiraPendente,
} from './enfileirar-consulta-financeira';
import {
  continuarPedidoAtendimento,
  apresentarPedidoAtendimento,
} from './conduzir-pedido-atendimento';
import type { InterpretacaoPedidoPreparada } from './interpretar-pedido-ia';
import { aguardarFerramentaAtendimento } from './enfileirar-processamento-pendente';
import { registrarOptOutAtendimento } from './enfileirar-opt-out-atendimento';
import type { EnderecoPedidoPreparado } from './endereco-cadastrado-pedido';
import {
  prepararFerramentasPedido,
  type FerramentasPedidoAtendimento,
} from './preparar-ferramentas-pedido';
import type { ProdutoHortifrutiPreparado } from './consultar-produto-hortifruti';
import { retomarOuResponderDuvida } from './retomar-rascunho-atendimento';
import { enfileirarMenuAtendimento as enfileirarMenu } from './enfileirar-menu-atendimento';
import {
  DICA_NAVEGACAO_ATENDIMENTO,
  numerarOpcoesAtendimento,
} from '@domains/atendimento/formatacao-atendimento';
import { possuiSolicitacaoLivrePedido } from '@domains/atendimento/pedido-assistido';

export type ResultadoRecepcaoAtendimento =
  | 'menu_enfileirado'
  | 'menu_outros_enfileirado'
  | 'handoff_enfileirado'
  | 'opt_out_registrado'
  | 'encaminhado_para_intencao'
  | 'orientacao_enfileirada'
  | 'aguardando_ferramenta'
  | 'ignorado_duplicado'
  | 'ignorado_mensagem_propria'
  | 'ignorado_automacao'
  | 'ignorado_suprimido'
  | 'falha_configuracao';

export type RecebedorMensagemAtendimento = Readonly<{
  executar(
    evento: EventoMensagemRecebida,
  ): Promise<Result<ResultadoRecepcaoAtendimento, FalhaPersistenciaAtendimento>>;
}>;

function textoDoEvento(evento: EventoMensagemRecebida): string {
  return evento.conteudo.tipo === 'texto' ? evento.conteudo.texto : '';
}

function criarEventoDominio(
  evento: EventoMensagemRecebida,
  conversa: Awaited<ReturnType<TransacaoAtendimento['obterConversa']>>,
  configuracao: ConfiguracaoAtendimentoLoja | undefined,
): EventoEntradaAtendimento {
  return {
    correlacao: evento.correlacao,
    direcao: evento.direcao,
    mensagem: textoDoEvento(evento),
    agoraEmMs: instanteRecepcaoAtendimento(evento),
    ...(conversa ? { conversa } : {}),
    ...(configuracao?.duracaoConversaMs === undefined
      ? {}
      : { duracaoConversaMs: configuracao.duracaoConversaMs }),
    ...(configuracao?.comandosMenu === undefined
      ? {}
      : { comandosMenu: configuracao.comandosMenu }),
  };
}

async function concluirIgnorado(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  resultado: 'ignorado_mensagem_propria' | 'ignorado_automacao' | 'ignorado_suprimido',
): Promise<ResultadoRecepcaoAtendimento> {
  await transacao.concluirEvento(evento.lojaId, evento.correlacao, resultado);
  return resultado;
}

async function processarEventoNovo(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  consultarFinanceiro: ConsultaFinanceiraAtendimento | undefined,
  opcoes: Readonly<{
    agora: () => number;
    ia: InterpretacaoPedidoPreparada | undefined;
    endereco: EnderecoPedidoPreparado | undefined;
    produto: ProdutoHortifrutiPreparado | undefined;
  }>,
): Promise<ResultadoRecepcaoAtendimento> {
  if (evento.direcao === 'propria') {
    return concluirIgnorado(transacao, evento, 'ignorado_mensagem_propria');
  }

  const atendimentoAutomaticoBloqueado = await transacao.atendimentoAutomaticoEstaBloqueado(
    evento.lojaId,
    evento.contatoId,
  );
  const conversa = await transacao.obterConversa(evento.lojaId, evento.contatoId);
  const configuracao = await transacao.obterConfiguracao(evento.lojaId);
  const gate = avaliarGateEntradaAtendimento({
    evento: criarEventoDominio(evento, conversa, configuracao),
    correlacaoJaProcessada: false,
    atendimentoAutomaticoBloqueado,
  });

  if (gate.acao === 'registrar_opt_out')
    return registrarOptOutAtendimento(transacao, evento, gate.escopo);
  if (await transacao.entradaAnteriorRetomada(evento))
    return concluirIgnorado(transacao, evento, 'ignorado_automacao');
  if (await transacao.automacaoTemporariamentePausada?.(evento.lojaId, evento.contatoId))
    return concluirIgnorado(transacao, evento, 'ignorado_automacao');
  if (gate.acao === 'ignorar_suprimido') {
    return concluirIgnorado(transacao, evento, 'ignorado_suprimido');
  }
  if (gate.acao !== 'processar') {
    return concluirIgnorado(transacao, evento, 'ignorado_automacao');
  }
  if (!configuracao) {
    await transacao.concluirEvento(evento.lojaId, evento.correlacao, 'falha_configuracao');
    return 'falha_configuracao';
  }

  return executarDecisao({
    agora: opcoes.agora,
    transacao,
    evento,
    configuracao,
    entrada: gate.entrada,
    consultarFinanceiro,
    ia: opcoes.ia,
    endereco: opcoes.endereco,
    produto: opcoes.produto,
  });
}

type ContextoDecisaoAtendimento = Readonly<{
  agora: () => number;
  transacao: TransacaoAtendimento;
  evento: EventoMensagemRecebida;
  configuracao: ConfiguracaoAtendimentoLoja;
  entrada: Parameters<typeof decidirEntradaAtendimento>[0];
  consultarFinanceiro: ConsultaFinanceiraAtendimento | undefined;
  ia: InterpretacaoPedidoPreparada | undefined;
  endereco: EnderecoPedidoPreparado | undefined;
  produto: ProdutoHortifrutiPreparado | undefined;
}>;
async function bloquearDecisao(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  decisao: ReturnType<typeof decidirEntradaAtendimento>,
) {
  if (decisao === 'ignorar_automacao')
    return concluirIgnorado(transacao, evento, 'ignorado_automacao');
  if (decisao === 'aguardar_processamento') return aguardarFerramentaAtendimento(transacao, evento);
  return undefined;
}
async function executarDecisao({
  agora,
  transacao,
  evento,
  configuracao,
  entrada,
  consultarFinanceiro,
  ia,
  endereco,
  produto,
}: ContextoDecisaoAtendimento): Promise<ResultadoRecepcaoAtendimento> {
  const decisao = decidirEntradaAtendimento(entrada);
  const bloqueio = await bloquearDecisao(transacao, evento, decisao);
  if (bloqueio) return bloqueio;
  const pedidoFinanceiro = reconhecerConsultaFinanceira(
    evento,
    entrada.conversa,
    decisao === 'continuar_conversa',
  );
  if (pedidoFinanceiro && consultarFinanceiro)
    return enfileirarConsultaFinanceira(transacao, evento, consultarFinanceiro, pedidoFinanceiro);
  const retomada = await retomarOuResponderDuvida(transacao, evento, {
    config: configuracao,
    agora: agora(),
    decisao,
    temConsultaProduto: produto !== undefined,
  });
  if (retomada) return retomada;
  if (
    await continuarPedidoAtendimento(transacao, evento, {
      config: configuracao,
      agora: agora(),
      ia,
      endereco,
      produto,
      reiniciar: decisao === 'apresentar_menu',
    })
  )
    return 'encaminhado_para_intencao';
  if (entrada.conversa?.estado === 'menu_outros') {
    if (decisao === 'apresentar_menu') return enfileirarMenu(transacao, evento, configuracao);
    return executarOpcaoOutros(transacao, evento, configuracao, consultarFinanceiro);
  }
  if (resolverOpcaoMenu(entrada.mensagem) === 'duvidas_atendente') {
    return enfileirarHandoff(transacao, evento);
  }
  if (resolverOpcaoMenu(entrada.mensagem) === 'cardapio') {
    return enfileirarCardapioAtendimento(transacao, evento, configuracao, agora());
  }
  if (continuaConversaOuPedido(decisao, entrada.mensagem)) {
    return continuarAtendimento(transacao, evento, {
      texto: entrada.mensagem,
      configuracao,
      agoraEmMs: agora(),
    });
  }

  return enfileirarMenu(transacao, evento, configuracao);
}
function continuaConversaOuPedido(
  decisao: ReturnType<typeof decidirEntradaAtendimento>,
  mensagem: string,
): boolean {
  return decisao === 'continuar_conversa' || possuiSolicitacaoLivrePedido(mensagem);
}

async function continuarAtendimento(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  entrada: Readonly<{
    texto: string;
    configuracao: ConfiguracaoAtendimentoLoja;
    agoraEmMs: number;
  }>,
): Promise<ResultadoRecepcaoAtendimento> {
  const opcao = resolverOpcaoMenu(entrada.texto);
  if (opcao === 'outros') return enfileirarMenuOutros(transacao, evento);
  if (
    (opcao === 'delivery' || possuiSolicitacaoLivrePedido(entrada.texto)) &&
    (await apresentarPedidoAtendimento(transacao, evento, entrada.configuracao, entrada.agoraEmMs))
  )
    return 'encaminhado_para_intencao';
  await transacao.enfileirarProcessamento({
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    correlacao: evento.correlacao,
    motivo: 'classificar_intencao',
    criadoEmMs: evento.recebidaEmMs,
  });
  const orientacao =
    opcao === 'delivery'
      ? orientarPedidoDoDia(entrada.configuracao, entrada.agoraEmMs)
      : {
          texto: DICA_NAVEGACAO_ATENDIMENTO,
        };
  await enfileirarOrientacao(transacao, evento, orientacao);
  await transacao.concluirEvento(evento.lojaId, evento.correlacao, 'orientacao_enfileirada');
  return 'orientacao_enfileirada';
}

async function enfileirarOrientacao(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  orientacao: Readonly<{ texto: string; validaAteEmMs?: number }>,
): Promise<void> {
  await transacao.enfileirarMensagem({
    versao: 1,
    idempotencia: `${evento.lojaId}:${evento.correlacao}:orientacao`,
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    correlacaoOrigem: evento.correlacao,
    finalidade: 'atendimento_solicitado',
    criadaEmMs: evento.recebidaEmMs,
    ...(orientacao.validaAteEmMs === undefined ? {} : { validaAteEmMs: orientacao.validaAteEmMs }),
    conteudo: {
      tipo: 'texto',
      texto: orientacao.texto,
    },
  });
  await transacao.salvarConversa(evento.lojaId, evento.contatoId, {
    estado: 'automatica',
    ultimaInteracaoEmMs: instanteRecepcaoAtendimento(evento),
  });
}

async function enfileirarHandoff(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
): Promise<ResultadoRecepcaoAtendimento> {
  await transacao.enfileirarMensagem({
    versao: 1,
    idempotencia: `${evento.lojaId}:${evento.correlacao}:handoff`,
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    correlacaoOrigem: evento.correlacao,
    finalidade: 'atendimento_solicitado',
    criadaEmMs: evento.recebidaEmMs,
    conteudo: {
      tipo: 'texto',
      texto: 'Claro! Nossa equipe vai continuar com você por aqui.',
    },
  });
  await transacao.salvarConversa(evento.lojaId, evento.contatoId, {
    estado: 'aguardando_humano',
    ultimaInteracaoEmMs: instanteRecepcaoAtendimento(evento),
  });
  await transacao.concluirEvento(evento.lojaId, evento.correlacao, 'handoff_enfileirado');
  return 'handoff_enfileirado';
}

async function enfileirarMenuOutros(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
): Promise<ResultadoRecepcaoAtendimento> {
  await transacao.enfileirarMensagem({
    versao: 1,
    idempotencia: `${evento.lojaId}:${evento.correlacao}:menu-outros`,
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    correlacaoOrigem: evento.correlacao,
    finalidade: 'atendimento_solicitado',
    criadaEmMs: evento.recebidaEmMs,
    conteudo: {
      tipo: 'texto',
      texto: `*Outras opções*\n\n${numerarOpcoesAtendimento(['Consultar saldo em aberto', 'Últimas 10 compras', 'Preferências de mensagens', 'Voltar ao menu principal', 'Falar com atendente'])}\n\nEnvie o número da opção. *MENU* volta ao início.`,
    },
  });
  await transacao.salvarConversa(evento.lojaId, evento.contatoId, {
    estado: 'menu_outros',
    ultimaInteracaoEmMs: instanteRecepcaoAtendimento(evento),
  });
  await transacao.concluirEvento(evento.lojaId, evento.correlacao, 'menu_outros_enfileirado');
  return 'menu_outros_enfileirado';
}

async function executarOpcaoOutros(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  configuracao: ConfiguracaoAtendimentoLoja,
  consultarFinanceiro?: ConsultaFinanceiraAtendimento,
): Promise<ResultadoRecepcaoAtendimento> {
  const opcao = evento.conteudo.tipo === 'texto' ? evento.conteudo.texto.trim() : '';
  if (opcao === '4') return enfileirarMenu(transacao, evento, configuracao);
  if (opcao === '5') return enfileirarHandoff(transacao, evento);
  if (opcao === '1' || opcao === '2') {
    if (consultarFinanceiro)
      return enfileirarConsultaFinanceira(transacao, evento, consultarFinanceiro, {
        tipo: opcao === '1' ? 'saldo' : 'compras',
      });
    return enfileirarConsultaFinanceiraPendente(transacao, evento, opcao);
  }
  if (opcao === '3') {
    await transacao.enfileirarMensagem({
      versao: 1,
      idempotencia: `${evento.lojaId}:${evento.correlacao}:preferencias`,
      lojaId: evento.lojaId,
      contatoId: evento.contatoId,
      correlacaoOrigem: evento.correlacao,
      finalidade: 'atendimento_solicitado',
      criadaEmMs: evento.recebidaEmMs,
      conteudo: {
        tipo: 'texto',
        texto: 'Envie *PREFERÊNCIAS* para ajustar suas mensagens automáticas.',
      },
    });
    await transacao.salvarConversa(evento.lojaId, evento.contatoId, {
      estado: 'automatica',
      ultimaInteracaoEmMs: instanteRecepcaoAtendimento(evento),
    });
    await transacao.concluirEvento(evento.lojaId, evento.correlacao, 'menu_outros_enfileirado');
    return 'menu_outros_enfileirado';
  }
  return enfileirarMenuOutros(transacao, evento);
}

export function criarRecebedorMensagemAtendimento(
  persistencia: PersistenciaAtendimento,
  consultarFinanceiro?: ConsultaFinanceiraAtendimento,
  agora: () => number = Date.now,
  ferramentas?: FerramentasPedidoAtendimento,
): RecebedorMensagemAtendimento {
  return {
    executar: async (evento) => {
      const preparadas = await prepararFerramentasPedido(persistencia, evento, ferramentas);
      return persistencia.executar(async (transacao) => {
        const reserva = await transacao.reservarEvento(evento);
        if (reserva === 'duplicado') return 'ignorado_duplicado';
        return processarEventoNovo(transacao, evento, consultarFinanceiro, {
          agora,
          ...preparadas,
        });
      });
    },
  };
}
