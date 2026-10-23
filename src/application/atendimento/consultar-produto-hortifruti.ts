import type {
  ConsultaCatalogoAtendimento,
  RespostaCatalogoAtendimento,
} from '@contracts/catalogo-atendimento';
import type {
  EventoMensagemRecebida,
  PersistenciaAtendimento,
  TransacaoAtendimento,
} from '@contracts/index';
import { normalizarPedido } from '@domains/atendimento/pedido-assistido';
import { avaliarGateEntradaAtendimento } from '@domains/index';
import { possuiRestricaoSensivelPedido } from '@domains/atendimento/restricoes-pedido';
export type ProdutoHortifrutiPreparado = Readonly<{
  pedidoId: string;
  revisao: number;
  texto: string;
  validaAteEmMs?: number;
}>;
export async function prepararConsultaProdutoHortifruti(
  persistencia: PersistenciaAtendimento,
  evento: EventoMensagemRecebida,
  opcoes: Readonly<{
    consultar?: ConsultaCatalogoAtendimento | undefined;
    registrar: (codigo: 'CONSULTA_PRODUTO_INDISPONIVEL') => void;
  }>,
): Promise<ProdutoHortifrutiPreparado | undefined> {
  if (!opcoes.consultar || evento.direcao !== 'recebida' || evento.conteudo.tipo !== 'texto')
    return undefined;
  if (possuiRestricaoSensivelPedido(evento.conteudo.texto)) return undefined;
  const termo = reconhecerConsultaProduto(evento.conteudo.texto);
  if (!termo) return undefined;
  const leitura = await persistencia.executar((t) => obterReferenciaConsulta(t, evento));
  if (!leitura.ok) {
    opcoes.registrar('CONSULTA_PRODUTO_INDISPONIVEL');
    return undefined;
  }
  if (!leitura.value) return undefined;
  try {
    const resposta = await opcoes.consultar({ lojaId: evento.lojaId, termo });
    if (!resposta || resposta.validaAteEmMs < Date.now())
      return {
        ...leitura.value,
        texto:
          'Nossa equipe vai conferir se temos esse produto hoje e qual o valor. Pode enviar sua lista com as quantidades que deseja.',
      };
    validarRespostaCatalogo(resposta);
    const texto = resposta.nomes.length
      ? `Costumamos trabalhar com: ${resposta.nomes.join(', ')}. Nossa equipe vai conferir se temos hoje e confirmar o valor. Pode incluir na sua lista com a quantidade que deseja.`
      : 'Não encontrei esse produto na nossa lista, mas a equipe vai conferir se temos. Pode enviar seu pedido com as quantidades que deseja.';
    return { ...leitura.value, texto, validaAteEmMs: resposta.validaAteEmMs };
  } catch {
    opcoes.registrar('CONSULTA_PRODUTO_INDISPONIVEL');
    return {
      ...leitura.value,
      texto:
        'Não consegui conferir esse produto agora. Nossa equipe vai verificar se temos. Pode enviar sua lista com as quantidades que deseja.',
    };
  }
}
export function validarRespostaCatalogo(resposta: RespostaCatalogoAtendimento): void {
  if (
    resposta.nomes.length > 5 ||
    resposta.nomes.some(
      (nome) =>
        !nome.trim() || nome.length > 160 || Array.from(nome).some((c) => c.charCodeAt(0) < 32),
    ) ||
    !Number.isSafeInteger(resposta.validaAteEmMs)
  )
    throw new Error('Catálogo inválido.');
}
async function obterReferenciaConsulta(t: TransacaoAtendimento, evento: EventoMensagemRecebida) {
  const pedido = await t.obterPedidoAtivo?.(evento.lojaId, evento.contatoId);
  const conversa = await t.obterConversa(evento.lojaId, evento.contatoId);
  if (
    pedido?.setor !== 'hortifruti' ||
    pedido.estado !== 'rascunho' ||
    !conversa ||
    (await t.entradaAnteriorRetomada(evento))
  )
    return undefined;
  const gate = avaliarGateEntradaAtendimento({
    evento: {
      correlacao: evento.correlacao,
      direcao: evento.direcao,
      mensagem: evento.conteudo.tipo === 'texto' ? evento.conteudo.texto : '',
      agoraEmMs: evento.observadaEmMs ?? evento.recebidaEmMs,
      conversa,
    },
    correlacaoJaProcessada: false,
    atendimentoAutomaticoBloqueado: await t.atendimentoAutomaticoEstaBloqueado(
      evento.lojaId,
      evento.contatoId,
    ),
  });
  return gate.acao === 'processar' ? { pedidoId: pedido.id, revisao: pedido.revisao } : undefined;
}
function reconhecerConsultaProduto(mensagem: string): string | undefined {
  const termo = /^(?:voc[eê]s (?:t[eê]m|vendem)|tem|t[eê]m|vende|vendem|trabalham com)\s+(.+?)\??$/i
    .exec(mensagem.trim())?.[1]
    ?.replace(/\?$/, '')
    .trim();
  return termo &&
    termo.length >= 3 &&
    termo.length <= 80 &&
    !/\b(saldo|divida|cpf|endereco)\b/.test(normalizarPedido(termo))
    ? termo
    : undefined;
}
