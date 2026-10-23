import type { TransacaoAtendimento, EventoMensagemRecebida } from '@contracts/index';
import { criarConfirmacaoOptOut, type EscopoOptOut } from '@domains/index';
import { instanteRecepcaoAtendimento } from '@contracts/canal-mensageria';
export async function registrarOptOutAtendimento(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  escopo: EscopoOptOut,
): Promise<'opt_out_registrado'> {
  await t.registrarOptOut(evento, escopo);
  if (
    !(await t.entradaAnteriorRetomada(evento)) &&
    !(await t.automacaoTemporariamentePausada?.(evento.lojaId, evento.contatoId))
  )
    await confirmarOptOut(t, evento, escopo);
  await t.concluirEvento(evento.lojaId, evento.correlacao, 'opt_out_registrado');
  return 'opt_out_registrado';
}
async function confirmarOptOut(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  escopo: EscopoOptOut,
): Promise<void> {
  await t.enfileirarMensagem({
    versao: 1,
    idempotencia: `${evento.lojaId}:${evento.correlacao}:confirmacao-opt-out`,
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    correlacaoOrigem: evento.correlacao,
    finalidade: 'confirmacao_preferencia',
    criadaEmMs: evento.recebidaEmMs,
    conteudo: { tipo: 'texto', texto: criarConfirmacaoOptOut(escopo) },
  });
  await t.salvarConversa(evento.lojaId, evento.contatoId, {
    estado: 'encerrada',
    ultimaInteracaoEmMs: instanteRecepcaoAtendimento(evento),
  });
}
