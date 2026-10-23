import type { EventoMensagemRecebida, TransacaoAtendimento } from '@contracts/index';
import { instanteRecepcaoAtendimento } from '@contracts/canal-mensageria';
import { normalizarPedido, type PedidoAssistido } from '@domains/atendimento/pedido-assistido';
import { possuiRestricaoSensivelPedido } from '@domains/atendimento/restricoes-pedido';
import { resumirPedidoAssistido } from '@domains/atendimento/resumo-pedido';
import type { EnderecoPedidoPreparado } from './endereco-cadastrado-pedido';

export async function continuarPedidoRecebido(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  pedido: PedidoAssistido,
  endereco?: EnderecoPedidoPreparado,
): Promise<boolean> {
  const texto = evento.conteudo.tipo === 'texto' ? evento.conteudo.texto.trim() : '';
  const comando = normalizarPedido(texto);
  if (['menu', 'inicio', 'cardapio'].includes(comando)) return false;
  if (comando === 'resumo') return responderResumo(t, evento, pedido, endereco);
  const { simples, disponivel, humano } = avaliarSolicitacao(pedido, texto);
  const aposImpressao =
    disponivel && !simples
      ? await salvarSolicitacao(t, evento, { pedido, texto, humano })
      : pedido.producaoEmMs !== undefined;
  if (!disponivel)
    await t.salvarPedido?.(evento.lojaId, evento.contatoId, {
      ...pedido,
      requerAtendente: true,
      revisao: pedido.revisao + 1,
      atualizadoEmMs: instanteRecepcaoAtendimento(evento),
    });
  await t.enfileirarMensagem({
    versao: 1,
    idempotencia: `${evento.lojaId}:${evento.correlacao}:pedido`,
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    correlacaoOrigem: evento.correlacao,
    finalidade: 'atendimento_solicitado',
    criadaEmMs: evento.recebidaEmMs,
    conteudo: {
      tipo: 'texto',
      texto: respostaSolicitacao(pedido, { humano, simples, aposImpressao }),
    },
  });
  await t.salvarConversa(evento.lojaId, evento.contatoId, {
    estado: humano ? 'aguardando_humano' : 'automatica',
    ultimaInteracaoEmMs: instanteRecepcaoAtendimento(evento),
  });
  if (humano) await t.protegerContinuidade?.(evento.lojaId, evento.contatoId);
  await t.concluirEvento(
    evento.lojaId,
    evento.correlacao,
    humano ? 'handoff_enfileirado' : 'encaminhado_para_intencao',
  );
  return true;
}
async function responderResumo(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  pedido: PedidoAssistido,
  endereco?: EnderecoPedidoPreparado,
): Promise<boolean> {
  const seguro =
    endereco?.pedidoId === pedido.id &&
    endereco.revisao === pedido.revisao &&
    endereco.endereco === pedido.endereco &&
    endereco.validaAteEmMs >= instanteRecepcaoAtendimento(evento);
  const visivel = pedido.enderecoCadastrado && !seguro ? { ...pedido, endereco: '' } : pedido;
  await t.enfileirarMensagem({
    versao: 1,
    idempotencia: `${evento.lojaId}:${evento.correlacao}:pedido`,
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    correlacaoOrigem: evento.correlacao,
    finalidade: 'atendimento_solicitado',
    criadaEmMs: evento.recebidaEmMs,
    ...(seguro
      ? { sessaoCanalId: endereco.sessaoCanalId, validaAteEmMs: endereco.validaAteEmMs }
      : {}),
    conteudo: { tipo: 'texto', texto: limitarResumo(resumirPedidoAssistido(visivel, true)) },
  });
  await t.concluirEvento(evento.lojaId, evento.correlacao, 'encaminhado_para_intencao');
  return true;
}
function limitarResumo(texto: string): string {
  return texto.length <= 4096
    ? texto
    : 'Suas escolhas e solicitações estão preservadas. Nossa equipe vai conferir a notinha completa com você.';
}
function avaliarSolicitacao(pedido: PedidoAssistido, texto: string) {
  const simples =
    /^(?:1|confirmar(?: escolhas)?[.!]?|ok[.!]?|obrigad[oa][.!]?|oi|ola|bom dia|boa tarde|boa noite)$/u.test(
      normalizarPedido(texto),
    );
  const disponivel =
    texto.length > 0 && texto.length <= 800 && (pedido.solicitacoesCliente?.length ?? 0) < 20;
  return {
    simples,
    disponivel,
    humano:
      !disponivel ||
      /\b(atendente|humano|cancelar|cancela|saldo|divida|extrato)\b/u.test(
        normalizarPedido(texto),
      ) ||
      possuiRestricaoSensivelPedido(texto),
  };
}
async function salvarSolicitacao(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  entrada: Readonly<{ pedido: PedidoAssistido; texto: string; humano: boolean }>,
): Promise<boolean> {
  const { pedido, texto } = entrada;
  const aposImpressao =
    pedido.producaoEmMs !== undefined ||
    !!(await t.impressaoPedidoIniciada?.(evento.lojaId, pedido.id));
  await t.salvarPedido?.(evento.lojaId, evento.contatoId, {
    ...pedido,
    ...(entrada.humano ? { requerAtendente: true as const } : {}),
    revisao: pedido.revisao + 1,
    atualizadoEmMs: instanteRecepcaoAtendimento(evento),
    solicitacoesCliente: [
      ...(pedido.solicitacoesCliente ?? []),
      {
        texto: texto.replace(/[\r\n\t]+/gu, ' '),
        emMs: instanteRecepcaoAtendimento(evento),
        aposImpressao,
      },
    ],
  });
  return aposImpressao;
}
function respostaSolicitacao(
  pedido: PedidoAssistido,
  entrada: Readonly<{ humano: boolean; simples: boolean; aposImpressao: boolean }>,
): string {
  if (entrada.humano)
    return 'Nossa equipe vai conferir sua mensagem com você. Seu pedido está preservado; aguarde o atendimento por aqui.';
  if (entrada.simples)
    return pedido.producaoEmMs === undefined
      ? 'Seu pedido já está recebido. Avisaremos quando seguir para produção. Se quiser acrescentar algo, escreva aqui.'
      : 'Seu pedido já seguiu para produção. Para acrescentar algo, escreva aqui; nossa equipe vai conferir com você.';
  return entrada.aposImpressao
    ? 'A impressão da primeira comanda já foi iniciada. Anotei este acréscimo ou correção separado dela; a equipe vai conferir o que ainda pode atender e o valor com você.'
    : 'Anotei sua solicitação em destaque na comanda. A equipe vai conferir a correção ou o acréscimo e o valor antes do preparo.';
}
