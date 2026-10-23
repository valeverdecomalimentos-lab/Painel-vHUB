import type {
  ConfiguracaoAtendimentoLoja,
  EventoMensagemRecebida,
  PersistenciaAtendimento,
  TransacaoAtendimento,
} from '@contracts/index';
import { instanteRecepcaoAtendimento } from '@contracts/canal-mensageria';
import {
  avaliarGateEntradaAtendimento,
  decidirEntradaAtendimento,
  solicitaReinicioMenu,
  resolverOpcaoMenu,
} from '@domains/atendimento/menu-atendimento';
import {
  perguntarRetomadaRascunho,
  resolverRetomadaRascunho,
  pedidoTemPublicacaoVigente,
} from '@domains/atendimento/retomada-rascunho';
import { perguntarEtapaPedido } from '@domains/atendimento/resumo-pedido';
import type { PedidoAssistido } from '@domains/atendimento/pedido-assistido';
import type { RetomadaRascunho } from '@contracts/persistencia-atendimento';
import {
  prazoPublicacaoCardapio,
  type PublicacaoCardapio,
} from '@domains/atendimento/publicacao-cardapio';
import { numerarOpcoesAtendimento } from '@domains/atendimento/formatacao-atendimento';
import { continuarPedidoAtendimento } from './conduzir-pedido-atendimento';
import { enfileirarMenuAtendimento } from './enfileirar-menu-atendimento';
import { possuiRestricaoSensivelPedido } from '@domains/atendimento/restricoes-pedido';
import { avancarPedidoAssistido } from '@domains/atendimento/avancar-pedido';
import { enfileirarDuvidaAtendimento } from './duvidas-atendimento';

type ContextoRetomada = Readonly<{
  temConsultaProduto?: boolean;
  config: ConfiguracaoAtendimentoLoja;
  agora: number;
  decisao: ReturnType<typeof decidirEntradaAtendimento>;
}>;
type ResultadoRetomada =
  'encaminhado_para_intencao' | 'handoff_enfileirado' | 'reiniciar_menu' | undefined;
export async function retomarOuResponderDuvida(
  t: TransacaoAtendimento,
  e: EventoMensagemRecebida,
  entrada: ContextoRetomada,
) {
  const retomada = await executarRetomadaRascunho(t, e, entrada);
  if (retomada) return retomada;
  if (entrada.temConsultaProduto) return undefined;
  if (e.conteudo.tipo === 'texto' && resolverOpcaoMenu(e.conteudo.texto) === 'cardapio')
    return undefined;
  return (await enfileirarDuvidaAtendimento(t, e))
    ? ('orientacao_enfileirada' as const)
    : undefined;
}
async function executarRetomadaRascunho(
  t: TransacaoAtendimento,
  e: EventoMensagemRecebida,
  contexto: ContextoRetomada,
) {
  const resultado = await retomarRascunhoAtendimento(t, e, contexto);
  if (resultado !== 'reiniciar_menu') return resultado;
  await continuarPedidoAtendimento(t, e, {
    config: contexto.config,
    agora: contexto.agora,
    reiniciar: true,
  });
  return enfileirarMenuAtendimento(t, e, contexto.config);
}
async function obterRascunhoParaRetomada(t: TransacaoAtendimento, e: EventoMensagemRecebida) {
  const p = await t.obterPedidoAtivo?.(e.lojaId, e.contatoId);
  const pendente = await t.obterRetomadaRascunho?.(e.lojaId, e.contatoId);
  if (p?.estado === 'rascunho') return { p, pendente };
  if (pendente) await t.removerRetomadaRascunho?.(e.lojaId, e.contatoId);
  return undefined;
}
function acaoVigente(p: PedidoAssistido, pendente: RetomadaRascunho | undefined, texto: string) {
  return pendente?.pedidoId === p.id && pendente.revisao === p.revisao
    ? resolverRetomadaRascunho(texto)
    : undefined;
}
async function retomarRascunhoAtendimento(
  t: TransacaoAtendimento,
  e: EventoMensagemRecebida,
  contexto: ContextoRetomada,
): Promise<ResultadoRetomada> {
  if (!t.obterRetomadaRascunho || !t.aguardarRetomadaRascunho) return undefined;
  const leitura = await obterRascunhoParaRetomada(t, e);
  if (!leitura) return undefined;
  const { p, pendente } = leitura;
  const texto = e.conteudo.tipo === 'texto' ? e.conteudo.texto : '';
  if (possuiRestricaoSensivelPedido(texto))
    return encaminharRestricao(t, e, p, { ...contexto, texto });
  if (solicitaReinicioMenu(texto)) return undefined;
  if (!pendente && contexto.decisao !== 'apresentar_menu') return undefined;
  const acao = acaoVigente(p, pendente, texto);
  if (!acao) {
    await t.aguardarRetomadaRascunho(e.lojaId, e.contatoId, { pedidoId: p.id, revisao: p.revisao });
    return responder(t, e, perguntarRetomadaRascunho(), { humano: false });
  }
  await t.removerRetomadaRascunho?.(e.lojaId, e.contatoId);
  return aplicarRetomada(t, e, p, { ...contexto, acao });
}
async function encaminharRestricao(
  t: TransacaoAtendimento,
  e: EventoMensagemRecebida,
  p: PedidoAssistido,
  contexto: ContextoRetomada & { texto: string },
): Promise<'handoff_enfileirado' | 'encaminhado_para_intencao'> {
  const avanco = avancarPedidoAssistido(
    p,
    contexto.config.publicacaoCardapio?.pratos ?? [],
    contexto.texto,
    instanteRecepcaoAtendimento(e),
  );
  await t.removerRetomadaRascunho?.(e.lojaId, e.contatoId);
  await t.salvarPedido?.(e.lojaId, e.contatoId, avanco.pedido);
  const resultado = await responder(t, e, avanco.texto, { humano: true });
  await t.protegerContinuidade?.(e.lojaId, e.contatoId);
  return resultado;
}
async function aplicarRetomada(
  t: TransacaoAtendimento,
  e: EventoMensagemRecebida,
  p: PedidoAssistido,
  contexto: ContextoRetomada & { acao: NonNullable<ReturnType<typeof resolverRetomadaRascunho>> },
): Promise<ResultadoRetomada> {
  const { acao } = contexto;
  if (acao === 'recomecar') return 'reiniciar_menu';
  if (acao === 'atendente')
    return responder(
      t,
      e,
      'Nossa equipe vai continuar com você. Seu pedido e suas observações estão anotados, ainda sem confirmação.',
      { humano: true },
    );
  if (!pedidoTemPublicacaoVigente(p, contexto.config.publicacaoCardapio, contexto.agora, ''))
    return responder(
      t,
      e,
      'O cardápio mudou ou venceu. Suas escolhas estão preservadas; um atendente precisa conferir antes de continuar. Nada foi confirmado.',
      { humano: true },
    );
  const pub = contexto.config.publicacaoCardapio;
  await t.salvarPedido?.(e.lojaId, e.contatoId, {
    ...p,
    revisao: p.revisao + 1,
    atualizadoEmMs: instanteRecepcaoAtendimento(e),
  });
  return responder(t, e, textoContinuacao(p, pub), {
    humano: false,
    ...(pub && p.setor !== 'hortifruti' && p.setor !== 'a_definir'
      ? { validaAteEmMs: prazoPublicacaoCardapio(pub) }
      : {}),
  });
}
function textoContinuacao(p: PedidoAssistido, pub: PublicacaoCardapio | null | undefined): string {
  const pergunta =
    p.etapa === 'confirmacao' && p.enderecoCadastrado
      ? 'Envie *RESUMO* para conferir os dados; o endereço cadastrado será reconferido. Só *CONFIRMAR* ou *1* na confirmação final encaminha à loja.'
      : perguntarEtapaPedido(p);
  const pratos =
    p.etapa === 'prato'
      ? numerarOpcoesAtendimento(
          (pub?.pratos ?? []).filter((prato) => prato.publicado).map((prato) => prato.nome),
        )
      : '';
  const texto = `*Vamos continuar seu pedido.*\n\nA escolha de continuar não confirmou nem alterou suas escolhas.\n\n${pratos ? `${pratos}\n\n` : ''}${pergunta}`;
  return texto.length <= 4096
    ? texto
    : 'Suas escolhas estão preservadas. Envie *RESUMO* para conferir o pedido antes de confirmar, ou *ATENDENTE* para pedir ajuda.';
}
async function responder(
  t: TransacaoAtendimento,
  e: EventoMensagemRecebida,
  texto: string,
  opcoes: Readonly<{ humano: boolean; validaAteEmMs?: number }>,
): Promise<'encaminhado_para_intencao' | 'handoff_enfileirado'> {
  await t.enfileirarMensagem({
    versao: 1,
    lojaId: e.lojaId,
    contatoId: e.contatoId,
    correlacaoOrigem: e.correlacao,
    idempotencia: `${e.lojaId}:${e.correlacao}:retomada-rascunho`,
    finalidade: 'atendimento_solicitado',
    criadaEmMs: instanteRecepcaoAtendimento(e),
    conteudo: { tipo: 'texto', texto },
    ...(opcoes.validaAteEmMs === undefined ? {} : { validaAteEmMs: opcoes.validaAteEmMs }),
  });
  await t.salvarConversa(e.lojaId, e.contatoId, {
    estado: opcoes.humano ? 'aguardando_humano' : 'automatica',
    ultimaInteracaoEmMs: instanteRecepcaoAtendimento(e),
  });
  const resultado = opcoes.humano ? 'handoff_enfileirado' : 'encaminhado_para_intencao';
  await t.concluirEvento(e.lojaId, e.correlacao, resultado);
  return resultado;
}
export async function ferramentasAguardamRetomada(
  persistencia: PersistenciaAtendimento,
  e: EventoMensagemRecebida,
): Promise<boolean> {
  const leitura = await persistencia.executar(async (t) => {
    if (e.conteudo.tipo === 'texto' && possuiRestricaoSensivelPedido(e.conteudo.texto)) return true;
    const p = await t.obterPedidoAtivo?.(e.lojaId, e.contatoId);
    if (p?.estado !== 'rascunho') return false;
    if (await t.obterRetomadaRascunho?.(e.lojaId, e.contatoId)) return true;
    const conversa = await t.obterConversa(e.lojaId, e.contatoId);
    const config = await t.obterConfiguracao(e.lojaId);
    const gate = avaliarGateEntradaAtendimento({
      evento: {
        correlacao: e.correlacao,
        direcao: e.direcao,
        mensagem: e.conteudo.tipo === 'texto' ? e.conteudo.texto : '',
        agoraEmMs: instanteRecepcaoAtendimento(e),
        ...(conversa ? { conversa } : {}),
        ...complementosConfiguracao(config),
      },
      correlacaoJaProcessada: false,
      atendimentoAutomaticoBloqueado: await t.atendimentoAutomaticoEstaBloqueado(
        e.lojaId,
        e.contatoId,
      ),
    });
    return (
      gate.acao !== 'processar' || decidirEntradaAtendimento(gate.entrada) !== 'continuar_conversa'
    );
  });
  if (!leitura.ok) throw new Error('Não foi possível conferir a retomada antes das ferramentas.');
  return leitura.value;
}
function complementosConfiguracao(config: ConfiguracaoAtendimentoLoja | undefined) {
  return {
    ...(config?.duracaoConversaMs === undefined
      ? {}
      : { duracaoConversaMs: config.duracaoConversaMs }),
    ...(config?.comandosMenu === undefined ? {} : { comandosMenu: config.comandosMenu }),
  };
}
