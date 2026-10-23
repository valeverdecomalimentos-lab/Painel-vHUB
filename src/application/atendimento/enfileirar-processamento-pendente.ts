import type { EventoMensagemRecebida, TransacaoAtendimento } from '@contracts/index';
export async function aguardarFerramentaAtendimento(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
): Promise<'aguardando_ferramenta'> {
  await t.enfileirarProcessamento({
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    correlacao: evento.correlacao,
    motivo: 'aguardar_ferramenta',
    criadoEmMs: evento.recebidaEmMs,
  });
  await t.concluirEvento(evento.lojaId, evento.correlacao, 'aguardando_ferramenta');
  return 'aguardando_ferramenta';
}
