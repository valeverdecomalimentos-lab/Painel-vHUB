import type {
  ConfiguracaoAtendimentoLoja,
  EventoMensagemRecebida,
  TransacaoAtendimento,
} from '@contracts/index';
import { orientarDuvidaMontagem } from './orientacao-montagem-pedido';
import { instanteRecepcaoAtendimento } from '@contracts/canal-mensageria';
import { ehDuvidaInformativa } from '@domains/atendimento/duvida-informativa';

export async function enfileirarDuvidaAtendimento(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  config: ConfiguracaoAtendimentoLoja,
  agora: number,
): Promise<'orientacao_enfileirada' | 'encaminhado_para_intencao' | undefined> {
  if (evento.conteudo.tipo !== 'texto' || !ehDuvidaInformativa(evento.conteudo.texto))
    return undefined;
  const pedido = await t.obterPedidoAtivo?.(evento.lojaId, evento.contatoId);
  const orientacao = orientarDuvidaMontagem(pedido, config, evento.conteudo.texto, agora);
  await t.enfileirarMensagem({
    versao: 1,
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    correlacaoOrigem: evento.correlacao,
    idempotencia: `${evento.lojaId}:${evento.correlacao}:orientacao`,
    finalidade: 'atendimento_solicitado',
    criadaEmMs: evento.recebidaEmMs,
    conteudo: {
      tipo: 'texto',
      texto:
        orientacao ??
        'Posso ajudar com o cardápio e as informações publicadas da loja. Nossa equipe confirma os detalhes que ainda não estiverem informados. *ATENDENTE* chama a loja.',
    },
  });
  await t.salvarConversa(evento.lojaId, evento.contatoId, {
    estado: 'automatica',
    ultimaInteracaoEmMs: instanteRecepcaoAtendimento(evento),
  });
  const resultado = orientacao ? 'encaminhado_para_intencao' : 'orientacao_enfileirada';
  await t.concluirEvento(evento.lojaId, evento.correlacao, resultado);
  return resultado;
}
