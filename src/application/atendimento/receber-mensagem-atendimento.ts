import type {
  ConfiguracaoAtendimentoLoja,
  EventoMensagemRecebida,
  FalhaPersistenciaAtendimento,
  PersistenciaAtendimento,
  TransacaoAtendimento,
} from '@contracts/index';
import {
  avaliarGateEntradaAtendimento,
  criarConfirmacaoOptOut,
  criarMenuAtendimento,
  decidirEntradaAtendimento,
  resolverOpcaoMenu,
  type EventoEntradaAtendimento,
} from '@domains/index';
import type { Result } from '@shared/result';

export type ResultadoRecepcaoAtendimento =
  | 'menu_enfileirado'
  | 'menu_outros_enfileirado'
  | 'handoff_enfileirado'
  | 'opt_out_registrado'
  | 'encaminhado_para_intencao'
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
    agoraEmMs: evento.recebidaEmMs,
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

  if (gate.acao === 'registrar_opt_out') {
    await transacao.registrarOptOut(evento, gate.escopo);
    await transacao.enfileirarMensagem({
      versao: 1,
      idempotencia: `${evento.lojaId}:${evento.correlacao}:confirmacao-opt-out`,
      lojaId: evento.lojaId,
      contatoId: evento.contatoId,
      correlacaoOrigem: evento.correlacao,
      finalidade: 'confirmacao_preferencia',
      criadaEmMs: evento.recebidaEmMs,
      conteudo: { tipo: 'texto', texto: criarConfirmacaoOptOut(gate.escopo) },
    });
    await transacao.salvarConversa(evento.lojaId, evento.contatoId, {
      estado: 'encerrada',
      ultimaInteracaoEmMs: evento.recebidaEmMs,
    });
    await transacao.concluirEvento(evento.lojaId, evento.correlacao, 'opt_out_registrado');
    return 'opt_out_registrado';
  }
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

  return executarDecisao(transacao, evento, configuracao, gate.entrada);
}

async function executarDecisao(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  configuracao: ConfiguracaoAtendimentoLoja,
  entrada: Parameters<typeof decidirEntradaAtendimento>[0],
): Promise<ResultadoRecepcaoAtendimento> {
  const decisao = decidirEntradaAtendimento(entrada);
  if (decisao === 'ignorar_automacao') {
    return concluirIgnorado(transacao, evento, 'ignorado_automacao');
  }
  if (entrada.conversa?.estado === 'menu_outros' && decisao === 'apresentar_menu') {
    return enfileirarMenu(transacao, evento, configuracao);
  }
  if (entrada.conversa?.estado === 'menu_outros') {
    return executarOpcaoOutros(transacao, evento, configuracao);
  }
  if (resolverOpcaoMenu(entrada.mensagem) === 'duvidas_atendente') {
    return enfileirarHandoff(transacao, evento);
  }
  if (resolverOpcaoMenu(entrada.mensagem) === 'cardapio') {
    return enfileirarCardapio(transacao, evento, configuracao);
  }
  if (decisao === 'aguardar_processamento') {
    await transacao.enfileirarProcessamento({
      lojaId: evento.lojaId,
      contatoId: evento.contatoId,
      correlacao: evento.correlacao,
      motivo: 'aguardar_ferramenta',
      criadoEmMs: evento.recebidaEmMs,
    });
    await transacao.concluirEvento(evento.lojaId, evento.correlacao, 'aguardando_ferramenta');
    return 'aguardando_ferramenta';
  }
  if (decisao === 'continuar_conversa') {
    const opcao = resolverOpcaoMenu(entrada.mensagem);
    if (opcao === 'outros') return enfileirarMenuOutros(transacao, evento);
    await transacao.enfileirarProcessamento({
      lojaId: evento.lojaId,
      contatoId: evento.contatoId,
      correlacao: evento.correlacao,
      motivo: 'classificar_intencao',
      criadoEmMs: evento.recebidaEmMs,
    });
    await enfileirarOrientacao(transacao, evento, opcao === 'delivery');
    await transacao.concluirEvento(evento.lojaId, evento.correlacao, 'encaminhado_para_intencao');
    return 'encaminhado_para_intencao';
  }

  return enfileirarMenu(transacao, evento, configuracao);
}

async function enfileirarOrientacao(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  delivery: boolean,
): Promise<void> {
  await transacao.enfileirarMensagem({
    versao: 1,
    idempotencia: `${evento.lojaId}:${evento.correlacao}:orientacao`,
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    correlacaoOrigem: evento.correlacao,
    finalidade: 'atendimento_solicitado',
    criadaEmMs: evento.recebidaEmMs,
    conteudo: {
      tipo: 'texto',
      texto: delivery
        ? 'Para delivery ou reserva, informe os produtos e quantidades desejados. Preço, disponibilidade e entrega dependem da confirmação da loja. Digite 1 para ver o cardápio ou 3 para falar com um atendente.'
        : 'Para ajudar você agora, envie 1 para o cardápio, 2 para delivery ou 3 para falar com um atendente. Para voltar às opções, digite MENU.',
    },
  });
  await transacao.salvarConversa(evento.lojaId, evento.contatoId, {
    estado: 'automatica',
    ultimaInteracaoEmMs: evento.recebidaEmMs,
  });
}

async function enfileirarCardapio(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  configuracao: ConfiguracaoAtendimentoLoja,
): Promise<ResultadoRecepcaoAtendimento> {
  const texto = configuracao.cardapioTexto;
  const textoFinal =
    texto === undefined || texto === '' ? 'O cardápio de hoje ainda não foi publicado.' : texto;
  await transacao.enfileirarMensagem({
    versao: 1,
    idempotencia: `${evento.lojaId}:${evento.correlacao}:cardapio`,
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    correlacaoOrigem: evento.correlacao,
    finalidade: 'atendimento_solicitado',
    criadaEmMs: evento.recebidaEmMs,
    conteudo:
      configuracao.cardapioImagem === undefined || configuracao.cardapioImagem === null
        ? { tipo: 'texto', texto: textoFinal }
        : {
            tipo: 'imagem',
            arquivoId: configuracao.cardapioImagem.arquivoId,
            legenda: textoFinal,
          },
  });
  await transacao.salvarConversa(evento.lojaId, evento.contatoId, {
    estado: 'automatica',
    ultimaInteracaoEmMs: evento.recebidaEmMs,
  });
  await transacao.concluirEvento(evento.lojaId, evento.correlacao, 'encaminhado_para_intencao');
  return 'encaminhado_para_intencao';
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
      texto: 'Certo! Aguarde um momento: um atendente continuará com você.',
    },
  });
  await transacao.salvarConversa(evento.lojaId, evento.contatoId, {
    estado: 'aguardando_humano',
    ultimaInteracaoEmMs: evento.recebidaEmMs,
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
      texto:
        'Outras opções:\n1 - Consultar saldo em aberto\n2 - Últimas 10 compras\n3 - Preferências de mensagens\n4 - Voltar ao menu principal\n5 - Falar com atendente',
    },
  });
  await transacao.salvarConversa(evento.lojaId, evento.contatoId, {
    estado: 'menu_outros',
    ultimaInteracaoEmMs: evento.recebidaEmMs,
  });
  await transacao.concluirEvento(evento.lojaId, evento.correlacao, 'menu_outros_enfileirado');
  return 'menu_outros_enfileirado';
}

async function executarOpcaoOutros(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  configuracao: ConfiguracaoAtendimentoLoja,
): Promise<ResultadoRecepcaoAtendimento> {
  const opcao = evento.conteudo.tipo === 'texto' ? evento.conteudo.texto.trim() : '';
  if (opcao === '4') return enfileirarMenu(transacao, evento, configuracao);
  if (opcao === '5') return enfileirarHandoff(transacao, evento);
  if (opcao === '1' || opcao === '2') {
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
        texto: 'Envie PREFERÊNCIAS para ajustar suas mensagens automáticas.',
      },
    });
    await transacao.salvarConversa(evento.lojaId, evento.contatoId, {
      estado: 'automatica',
      ultimaInteracaoEmMs: evento.recebidaEmMs,
    });
    await transacao.concluirEvento(evento.lojaId, evento.correlacao, 'menu_outros_enfileirado');
    return 'menu_outros_enfileirado';
  }
  return enfileirarMenuOutros(transacao, evento);
}

async function enfileirarConsultaFinanceiraPendente(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  opcao: '1' | '2',
): Promise<ResultadoRecepcaoAtendimento> {
  const telefoneVerificado = /^\d{8,15}$/.test(evento.contatoId);
  if (telefoneVerificado)
    await transacao.enfileirarProcessamento({
      lojaId: evento.lojaId,
      contatoId: evento.contatoId,
      correlacao: evento.correlacao,
      motivo: opcao === '1' ? 'consultar_saldo' : 'consultar_ultimas_compras',
      criadoEmMs: evento.recebidaEmMs,
    });
  await transacao.enfileirarMensagem({
    versao: 1,
    idempotencia: `${evento.lojaId}:${evento.correlacao}:financeiro-pendente`,
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    correlacaoOrigem: evento.correlacao,
    finalidade: 'atendimento_solicitado',
    criadaEmMs: evento.recebidaEmMs,
    conteudo: {
      tipo: 'texto',
      texto: telefoneVerificado
        ? 'A consulta financeira ainda não está disponível com dados atualizados. Aguarde um atendente para continuar.'
        : 'Por segurança, esta consulta exige o telefone verificado da conversa. Nenhum dado financeiro será enviado neste chat. Aguarde um atendente para continuar.',
    },
  });
  await transacao.salvarConversa(evento.lojaId, evento.contatoId, {
    estado: 'aguardando_humano',
    ultimaInteracaoEmMs: evento.recebidaEmMs,
  });
  await transacao.concluirEvento(evento.lojaId, evento.correlacao, 'aguardando_ferramenta');
  return 'aguardando_ferramenta';
}

async function enfileirarMenu(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  configuracao: ConfiguracaoAtendimentoLoja,
): Promise<ResultadoRecepcaoAtendimento> {
  const menu = criarMenuAtendimento(configuracao.menu);
  if (!menu.ok) {
    await transacao.concluirEvento(evento.lojaId, evento.correlacao, 'falha_configuracao');
    return 'falha_configuracao';
  }

  await transacao.enfileirarMensagem({
    versao: 1,
    idempotencia: `${evento.lojaId}:${evento.correlacao}:menu`,
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    correlacaoOrigem: evento.correlacao,
    finalidade: 'atendimento_solicitado',
    criadaEmMs: evento.recebidaEmMs,
    conteudo: { tipo: 'texto', texto: menu.value.texto },
  });
  await transacao.salvarConversa(evento.lojaId, evento.contatoId, {
    estado: 'menu_apresentado',
    ultimaInteracaoEmMs: evento.recebidaEmMs,
  });
  await transacao.concluirEvento(evento.lojaId, evento.correlacao, 'menu_enfileirado');
  return 'menu_enfileirado';
}

export function criarRecebedorMensagemAtendimento(
  persistencia: PersistenciaAtendimento,
): RecebedorMensagemAtendimento {
  return {
    executar: (evento) =>
      persistencia.executar(async (transacao) => {
        const reserva = await transacao.reservarEvento(evento);
        if (reserva === 'duplicado') return 'ignorado_duplicado';
        return processarEventoNovo(transacao, evento);
      }),
  };
}
