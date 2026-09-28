import type {
  ConfiguracaoAtendimentoLoja,
  EventoMensagemRecebida,
  FalhaPersistenciaAtendimento,
  PersistenciaAtendimento,
  TransacaoAtendimento,
} from '@contracts/index';
import {
  avaliarGateEntradaAtendimento,
  criarMenuAtendimento,
  decidirEntradaAtendimento,
  type EventoEntradaAtendimento,
} from '@domains/index';
import type { Result } from '@shared/result';

export type ResultadoRecepcaoAtendimento =
  | 'menu_enfileirado'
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
  await transacao.concluirEvento(evento.correlacao, resultado);
  return resultado;
}

async function processarEventoNovo(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
): Promise<ResultadoRecepcaoAtendimento> {
  if (evento.direcao === 'propria') {
    return concluirIgnorado(transacao, evento, 'ignorado_mensagem_propria');
  }

  const contatoSuprimido = await transacao.contatoEstaSuprimido(evento.lojaId, evento.contatoId);
  const conversa = await transacao.obterConversa(evento.lojaId, evento.contatoId);
  const configuracao = await transacao.obterConfiguracao(evento.lojaId);
  const gate = avaliarGateEntradaAtendimento({
    evento: criarEventoDominio(evento, conversa, configuracao),
    correlacaoJaProcessada: false,
    contatoSuprimido,
  });

  if (gate.acao === 'registrar_opt_out') {
    await transacao.registrarOptOut(evento);
    await transacao.salvarConversa(evento.lojaId, evento.contatoId, {
      estado: 'suprimida',
      ultimaInteracaoEmMs: evento.recebidaEmMs,
    });
    await transacao.concluirEvento(evento.correlacao, 'opt_out_registrado');
    return 'opt_out_registrado';
  }
  if (gate.acao === 'ignorar_suprimido') {
    return concluirIgnorado(transacao, evento, 'ignorado_suprimido');
  }
  if (gate.acao !== 'processar') {
    return concluirIgnorado(transacao, evento, 'ignorado_automacao');
  }
  if (!configuracao) {
    await transacao.concluirEvento(evento.correlacao, 'falha_configuracao');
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
  if (decisao === 'aguardar_processamento') {
    await transacao.enfileirarProcessamento({
      lojaId: evento.lojaId,
      contatoId: evento.contatoId,
      correlacao: evento.correlacao,
      motivo: 'aguardar_ferramenta',
      criadoEmMs: evento.recebidaEmMs,
    });
    await transacao.concluirEvento(evento.correlacao, 'aguardando_ferramenta');
    return 'aguardando_ferramenta';
  }
  if (decisao === 'continuar_conversa') {
    await transacao.enfileirarProcessamento({
      lojaId: evento.lojaId,
      contatoId: evento.contatoId,
      correlacao: evento.correlacao,
      motivo: 'classificar_intencao',
      criadoEmMs: evento.recebidaEmMs,
    });
    await transacao.concluirEvento(evento.correlacao, 'encaminhado_para_intencao');
    return 'encaminhado_para_intencao';
  }

  return enfileirarMenu(transacao, evento, configuracao);
}

async function enfileirarMenu(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  configuracao: ConfiguracaoAtendimentoLoja,
): Promise<ResultadoRecepcaoAtendimento> {
  const menu = criarMenuAtendimento(configuracao.menu);
  if (!menu.ok) {
    await transacao.concluirEvento(evento.correlacao, 'falha_configuracao');
    return 'falha_configuracao';
  }

  await transacao.enfileirarMensagem({
    versao: 1,
    idempotencia: `${evento.correlacao}:menu`,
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
  await transacao.concluirEvento(evento.correlacao, 'menu_enfileirado');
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
