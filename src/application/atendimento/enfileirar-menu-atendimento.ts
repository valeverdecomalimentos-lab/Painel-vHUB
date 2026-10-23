import type {
  ConfiguracaoAtendimentoLoja,
  EventoMensagemRecebida,
  TransacaoAtendimento,
} from '@contracts/index';
import { instanteRecepcaoAtendimento } from '@contracts/canal-mensageria';
import { criarMenuAtendimento } from '@domains/index';

export async function enfileirarMenuAtendimento(
  t: TransacaoAtendimento,
  e: EventoMensagemRecebida,
  configuracao: ConfiguracaoAtendimentoLoja,
): Promise<'menu_enfileirado' | 'falha_configuracao'> {
  const menu = criarMenuAtendimento(configuracao.menu);
  if (!menu.ok) {
    await t.concluirEvento(e.lojaId, e.correlacao, 'falha_configuracao');
    return 'falha_configuracao';
  }
  await t.reiniciarContextoCliente?.(e);
  await t.enfileirarMensagem({
    versao: 1,
    idempotencia: `${e.lojaId}:${e.correlacao}:menu`,
    lojaId: e.lojaId,
    contatoId: e.contatoId,
    correlacaoOrigem: e.correlacao,
    finalidade: 'atendimento_solicitado',
    criadaEmMs: e.recebidaEmMs,
    conteudo: { tipo: 'texto', texto: menu.value.texto },
  });
  await t.salvarConversa(e.lojaId, e.contatoId, {
    estado: 'menu_apresentado',
    ultimaInteracaoEmMs: instanteRecepcaoAtendimento(e),
  });
  await t.concluirEvento(e.lojaId, e.correlacao, 'menu_enfileirado');
  return 'menu_enfileirado';
}
