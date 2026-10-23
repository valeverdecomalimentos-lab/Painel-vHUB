import type { EventoMensagemRecebida, TransacaoAtendimento } from '@contracts/index';
import { instanteRecepcaoAtendimento } from '@contracts/canal-mensageria';

export async function responderPedido(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  texto: string,
  opcoes: Readonly<{ humano: boolean; validaAteEmMs?: number; sessaoCanalId?: string }>,
): Promise<void> {
  const { humano, validaAteEmMs } = opcoes;
  if (texto.length > 4096) throw new Error('Resumo excede o limite de mensagem.');
  await t.enfileirarMensagem({
    versao: 1,
    idempotencia: `${evento.lojaId}:${evento.correlacao}:pedido`,
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    correlacaoOrigem: evento.correlacao,
    finalidade: 'atendimento_solicitado',
    criadaEmMs: evento.recebidaEmMs,
    ...(validaAteEmMs === undefined ? {} : { validaAteEmMs }),
    ...(opcoes.sessaoCanalId === undefined ? {} : { sessaoCanalId: opcoes.sessaoCanalId }),
    conteudo: { tipo: 'texto', texto },
  });
  await t.salvarConversa(evento.lojaId, evento.contatoId, {
    estado: humano ? 'aguardando_humano' : 'automatica',
    ultimaInteracaoEmMs: instanteRecepcaoAtendimento(evento),
  });
  await t.concluirEvento(
    evento.lojaId,
    evento.correlacao,
    humano ? 'handoff_enfileirado' : 'encaminhado_para_intencao',
  );
}
