import type { EventoMensagemRecebida, TransacaoAtendimento } from '@contracts/index';
import { instanteRecepcaoAtendimento } from '@contracts/canal-mensageria';
import type { ConversaAtendimento } from '@domains/index';
import type {
  ConsultaFinanceiraAtendimento,
  RespostaFinanceiraAtendimento,
  SolicitacaoFinanceiraAtendimento,
} from '@contracts/consulta-financeira-atendimento';

export function reconhecerConsultaFinanceira(
  evento: EventoMensagemRecebida,
  conversa?: ConversaAtendimento,
  selecionar = false,
): Pick<
  SolicitacaoFinanceiraAtendimento,
  'tipo' | 'compraId' | 'posicaoCompra' | 'listaCompras'
> | null {
  if (evento.conteudo.tipo !== 'texto') return null;
  const texto = evento.conteudo.texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
  if (/^(saldo|dividas?|saldo em aberto)$/.test(texto)) return { tipo: 'saldo' };
  if (/^(ultimas(?: 10)? compras|minhas compras)$/.test(texto)) return { tipo: 'compras' };
  const listaCompras = selecionar ? conversa?.listaCompras : undefined;
  if (listaCompras && /^\d{1,3}$/.test(texto))
    return { tipo: 'detalhes', posicaoCompra: Number(texto), listaCompras };
  const numero = /^detalhes(?: da compra)?\s+#?(\d{1,12})$/.exec(texto)?.[1];
  return numero === undefined ? null : { tipo: 'detalhes', compraId: Number(numero) };
}

export async function enfileirarConsultaFinanceira(
  transacao: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  consulta: ConsultaFinanceiraAtendimento,
  pedido: Pick<
    SolicitacaoFinanceiraAtendimento,
    'tipo' | 'compraId' | 'posicaoCompra' | 'listaCompras'
  >,
): Promise<'handoff_enfileirado' | 'encaminhado_para_intencao'> {
  const resposta = await consulta({
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    ...pedido,
  }).catch((): RespostaFinanceiraAtendimento => ({
    texto:
      'Não consegui consultar os valores agora. Nossa equipe vai conferir e continuar com você por aqui.',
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
    ultimaInteracaoEmMs: instanteRecepcaoAtendimento(evento),
    ...(!resposta.exigeHumano && resposta.listaCompras
      ? {
          listaCompras: {
            ...resposta.listaCompras,
            ...(resposta.sessaoCanalId === undefined
              ? {}
              : { sessaoCanalId: resposta.sessaoCanalId }),
          },
        }
      : {}),
  });
  if (resposta.exigeHumano) await transacao.protegerContinuidade?.(evento.lojaId, evento.contatoId);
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
        ? 'Preciso conferir as informações mais recentes. Nossa equipe vai ajudar com os valores por aqui.'
        : 'Não consegui localizar sua conta com segurança por este WhatsApp. Nossa equipe vai ajudar com a consulta, sem expor seus dados.',
    },
  });
  await transacao.salvarConversa(evento.lojaId, evento.contatoId, {
    estado: 'aguardando_humano',
    ultimaInteracaoEmMs: instanteRecepcaoAtendimento(evento),
  });
  await transacao.protegerContinuidade?.(evento.lojaId, evento.contatoId);
  await transacao.concluirEvento(evento.lojaId, evento.correlacao, 'aguardando_ferramenta');
  return 'aguardando_ferramenta';
}
