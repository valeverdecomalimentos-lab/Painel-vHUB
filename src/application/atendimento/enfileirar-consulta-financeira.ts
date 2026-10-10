import type { EventoMensagemRecebida, TransacaoAtendimento } from '@contracts/index';
import type {
  ConsultaFinanceiraAtendimento,
  RespostaFinanceiraAtendimento,
  SolicitacaoFinanceiraAtendimento,
} from '@contracts/consulta-financeira-atendimento';

export function reconhecerConsultaFinanceira(
  evento: EventoMensagemRecebida,
): Pick<SolicitacaoFinanceiraAtendimento, 'tipo' | 'compraId'> | null {
  if (evento.conteudo.tipo !== 'texto') return null;
  const texto = evento.conteudo.texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  if (/^(saldo|dividas?|saldo em aberto)$/.test(texto)) return { tipo: 'saldo' };
  if (/^(ultimas(?: 10)? compras|minhas compras)$/.test(texto)) return { tipo: 'compras' };
  const numero = /^detalhes(?: da compra)?\s+#?(\d{1,12})$/.exec(texto)?.[1];
  return numero === undefined ? null : { tipo: 'detalhes', compraId: Number(numero) };
}

export async function enfileirarConsultaFinanceira(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  consulta: ConsultaFinanceiraAtendimento,
  pedido: Pick<SolicitacaoFinanceiraAtendimento, 'tipo' | 'compraId'>,
): Promise<'handoff_enfileirado' | 'encaminhado_para_intencao'> {
  const resposta = await consulta({
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    ...pedido,
  }).catch((): RespostaFinanceiraAtendimento => ({
    texto:
      'Não foi possível consultar os dados financeiros com segurança. Nenhum valor será estimado. Aguarde um atendente.',
    exigeHumano: true,
  }));
  await transacao.enfileirarMensagem({
    versao: 1,
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    correlacaoOrigem: evento.correlacao,
    idempotencia: `${evento.lojaId}:${evento.correlacao}:financeiro`,
    finalidade: 'atendimento_solicitado',
    criadaEmMs: evento.recebidaEmMs,
    conteudo: { tipo: 'texto', texto: resposta.texto },
    ...(resposta.validaAteEmMs === undefined ? {} : { validaAteEmMs: resposta.validaAteEmMs }),
    ...(resposta.sessaoCanalId === undefined ? {} : { sessaoCanalId: resposta.sessaoCanalId }),
  });
  const resultado = resposta.exigeHumano ? 'handoff_enfileirado' : 'encaminhado_para_intencao';
  await transacao.salvarConversa(evento.lojaId, evento.contatoId, {
    estado: resposta.exigeHumano ? 'aguardando_humano' : 'automatica',
    ultimaInteracaoEmMs: evento.recebidaEmMs,
  });
  await transacao.concluirEvento(evento.lojaId, evento.correlacao, resultado);
  return resultado;
}

export async function enfileirarConsultaFinanceiraPendente(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  opcao: '1' | '2',
): Promise<'aguardando_ferramenta'> {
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
