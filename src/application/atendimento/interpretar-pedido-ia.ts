import type {
  ConfiguracaoIaPedidos,
  ProvedorInterpretacaoPedido,
  InterpretacaoIaPedido,
} from '@contracts/ia-pedido';
import type { EventoMensagemRecebida, PersistenciaAtendimento } from '@contracts/index';
import { avaliarGateEntradaAtendimento, decidirEntradaAtendimento } from '@domains/index';
import { cardapioEstaVigente } from '@domains/atendimento/publicacao-cardapio';
import { reconhecerConsultaFinanceira } from './enfileirar-consulta-financeira';
import { criarContextoIaPedido } from './contexto-ia-pedido';
import { possuiRestricaoSensivelPedido } from '@domains/atendimento/restricoes-pedido';
import type { ConversaAtendimento } from '@domains/index';
import {
  normalizarPedido,
  itemEmMontagemPedido,
  type PedidoAssistido,
} from '@domains/atendimento/pedido-assistido';
import type { ConfiguracaoAtendimentoLoja, TransacaoAtendimento } from '@contracts/index';
import { aplicarPedidoRapido } from '@domains/atendimento/pedido-rapido';
import { adicionarPratoPedido } from '@domains/atendimento/adicionar-prato-pedido';
import { ehDuvidaInformativa } from '@domains/atendimento/duvida-informativa';
import { resolverEscolha, extrairPreferenciasPedido } from '@domains/atendimento/escolhas-pedido';

export type InterpretacaoPedidoPreparada = Readonly<{
  pedidoId: string;
  revisao: number;
  interpretacao: InterpretacaoIaPedido;
  finalidade?: 'organizar_hortifruti';
  listaOriginal?: string;
  assinaturaConfiguracao?: string;
}>;
export type AssistentePedido = (
  evento: EventoMensagemRecebida,
) => Promise<InterpretacaoPedidoPreparada | undefined>;
export function criarAssistentePedidoIa(
  persistencia: PersistenciaAtendimento & ConfiguracaoIaPedidos,
  provedor: ProvedorInterpretacaoPedido,
  registrar: (codigo: string) => void = () => undefined,
): AssistentePedido {
  return async (evento) => {
    try {
      if (!podeUsarIa(evento)) return undefined;
      const configuracao = await persistencia.obterConfiguracaoIaPedido(evento.lojaId);
      if (!configuracao.habilitada) return undefined;
      const preparada = await prepararContexto(persistencia, evento);
      if (!preparada) return undefined;
      const contexto = { ...preparada.contexto, contextoLoja: configuracao.contextoLoja };
      if (JSON.stringify(contexto).length > configuracao.maxCaracteresContexto) return undefined;
      const reservada = await persistencia.reservarConsultaIaPedido({
        lojaId: evento.lojaId,
        contatoId: evento.contatoId,
        pedidoId: preparada.pedidoId,
        revisao: preparada.revisao,
        correlacao: evento.correlacao,
        recebidaEmMs: evento.recebidaEmMs,
        ...(evento.observadaEmMs === undefined ? {} : { observadaEmMs: evento.observadaEmMs }),
        ...(evento.sequenciaRecepcao === undefined
          ? {}
          : { sequenciaRecepcao: evento.sequenciaRecepcao }),
        mensagem: evento.conteudo.tipo === 'texto' ? evento.conteudo.texto : '',
      });
      if (!reservada) {
        registrar('IA_PEDIDO_LIMITE_OU_ESTADO');
        return undefined;
      }
      const interpretacao = await provedor.interpretar(configuracao, contexto);
      registrar(interpretacao ? 'IA_PEDIDO_INTERPRETADO' : 'IA_PEDIDO_FALLBACK');
      return interpretacao
        ? { pedidoId: preparada.pedidoId, revisao: preparada.revisao, interpretacao }
        : undefined;
    } catch {
      registrar('IA_PEDIDO_FALHA_SANITIZADA');
      return undefined;
    }
  };
}
function podeUsarIa(evento: EventoMensagemRecebida): boolean {
  if (
    evento.direcao !== 'recebida' ||
    evento.conteudo.tipo !== 'texto' ||
    reconhecerConsultaFinanceira(evento)
  )
    return false;
  const mensagem = evento.conteudo.texto;
  if (ehDuvidaInformativa(mensagem)) return false;
  return (
    mensagem.length <= 400 &&
    !possuiRestricaoSensivelPedido(mensagem) &&
    !/^\d+$/.test(mensagem.trim()) &&
    !/\b(menu|atendente|humano|cancelar|confirmar|corrigir|saldo|d[ií]vida|financeir[oa]|cpf|rg|alergia)\b/i.test(
      mensagem,
    ) &&
    !Array.from(mensagem).some((c) => c.charCodeAt(0) < 32)
  );
}
async function prepararContexto(
  persistencia: PersistenciaAtendimento,
  evento: EventoMensagemRecebida,
) {
  const resultado = await persistencia.executar(async (t) => {
    const pedido = await t.obterPedidoAtivo?.(evento.lojaId, evento.contatoId);
    const config = await t.obterConfiguracao(evento.lojaId);
    const conversa = await t.obterConversa(evento.lojaId, evento.contatoId);
    if (
      !pedido ||
      !conversa ||
      !config ||
      !pedidoAceitaIa(pedido) ||
      (await entradaPedidoBloqueada(t, evento))
    )
      return undefined;
    if (!(await gatePermiteIa(t, evento, conversa, config))) return undefined;
    const pub = obterPublicacaoVigente(config, pedido);
    if (!pub) return undefined;
    if (pedidoResolvidoLocalmente(pedido, pub, evento)) return undefined;
    const contexto = criarContextoIaPedido(
      pedido,
      pub,
      evento.conteudo.tipo === 'texto' ? evento.conteudo.texto : '',
    );
    if (!contexto) return undefined;
    return { pedidoId: pedido.id, revisao: pedido.revisao, contexto };
  });
  return resultado.ok ? resultado.value : undefined;
}
async function entradaPedidoBloqueada(
  t: TransacaoAtendimento,
  e: EventoMensagemRecebida,
): Promise<boolean> {
  return (
    (await t.entradaAnteriorRetomada(e)) ||
    !!(await t.obterRetomadaRascunho?.(e.lojaId, e.contatoId))
  );
}
function pedidoResolvidoLocalmente(
  pedido: PedidoAssistido,
  pub: NonNullable<ConfiguracaoAtendimentoLoja['publicacaoCardapio']>,
  evento: EventoMensagemRecebida,
): boolean {
  if (evento.conteudo.tipo !== 'texto') return false;
  const mensagem = evento.conteudo.texto;
  if (adicionarPratoPedido(pedido, pub.pratos ?? [], mensagem)) return true;
  const rapido = aplicarPedidoRapido(pedido, pub.pratos ?? [], mensagem, evento.recebidaEmMs);
  if (rapido?.exigeHumano !== false) return false;
  if (rapido.pedido.quantidadePendente !== undefined) return true;
  return (
    preferenciasSimples(mensagem) ||
    /^(?:\d{1,2}(?:qt|ex|rf)|qt|ex|rf|quentinhas?|(?:\d{1,2}|um|uma|dois|duas|tres|três)\s+pessoas?)[.!;,\s]*$/i.test(
      mensagem.trim(),
    ) ||
    /^(?:\d{1,2}\s+(?:qt|ex|rf)|g\s*\d{1,2}\s+s\s*\d{1,2})$/i.test(mensagem.trim()) ||
    resolverEscolha(opcoesDaEtapa(pedido, pub), mensagem) !== undefined
  );
}
function preferenciasSimples(mensagem: string): boolean {
  const preferencias = extrairPreferenciasPedido(mensagem);
  if (!preferencias.length) return false;
  let restante = normalizarPedido(mensagem);
  for (const p of preferencias) restante = restante.replace(normalizarPedido(p.trecho), ' ');
  restante = restante.replace(
    /\b(?:vou|pagar|pagamento|em|no|na|para|por|favor|quero|ser|pode|cartao|ou|e|com|sem|troco)\b/gu,
    ' ',
  );
  return !/[\p{L}\d]/u.test(restante);
}
function opcoesDaEtapa(
  pedido: PedidoAssistido,
  pub: NonNullable<ConfiguracaoAtendimentoLoja['publicacaoCardapio']>,
): readonly string[] {
  if (pedido.etapa === 'prato')
    return (pub.pratos ?? []).filter((p) => p.publicado).map((p) => p.nome);
  const item = itemEmMontagemPedido(pedido);
  if (pedido.etapa === 'guarnicao') return item?.prato.opcoesGuarnicao ?? [];
  if (pedido.etapa === 'salada') return item?.prato.opcoesSalada ?? [];
  return pedido.etapa === 'formato' ? ['QT', 'EX', 'RF'] : [];
}
function pedidoAceitaIa(pedido: PedidoAssistido): boolean {
  return (
    pedido.setor !== 'hortifruti' &&
    pedido.estado === 'rascunho' &&
    ['prato', 'quantidade', 'formato', 'guarnicao', 'salada', 'modalidade', 'pagamento'].includes(
      pedido.etapa,
    )
  );
}
function obterPublicacaoVigente(config: ConfiguracaoAtendimentoLoja, pedido: PedidoAssistido) {
  const pub = config.publicacaoCardapio;
  return pub && cardapioEstaVigente(pub, Date.now()) && pub.data === pedido.dataCardapio
    ? pub
    : undefined;
}
async function gatePermiteIa(
  t: TransacaoAtendimento,
  evento: EventoMensagemRecebida,
  conversa: ConversaAtendimento,
  config: ConfiguracaoAtendimentoLoja,
): Promise<boolean> {
  const gate = avaliarGateEntradaAtendimento({
    evento: {
      correlacao: evento.correlacao,
      direcao: evento.direcao,
      mensagem: evento.conteudo.tipo === 'texto' ? evento.conteudo.texto : '',
      agoraEmMs: evento.observadaEmMs ?? evento.recebidaEmMs,
      conversa,
      ...(config.duracaoConversaMs === undefined
        ? {}
        : { duracaoConversaMs: config.duracaoConversaMs }),
      ...(config.comandosMenu === undefined ? {} : { comandosMenu: config.comandosMenu }),
    },
    correlacaoJaProcessada: false,
    atendimentoAutomaticoBloqueado: await t.atendimentoAutomaticoEstaBloqueado(
      evento.lojaId,
      evento.contatoId,
    ),
  });
  return (
    gate.acao === 'processar' && decidirEntradaAtendimento(gate.entrada) === 'continuar_conversa'
  );
}
