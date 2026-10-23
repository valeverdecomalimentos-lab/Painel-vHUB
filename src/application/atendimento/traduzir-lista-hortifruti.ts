import type {
  ConfiguracaoIaPedidos,
  ProvedorInterpretacaoPedido,
  ContextoInterpretacaoPedido,
} from '@contracts/ia-pedido';
import type { EventoMensagemRecebida, PersistenciaAtendimento } from '@contracts/index';
import type { ConsultaCatalogoAtendimento } from '@contracts/catalogo-atendimento';
import type { AssistentePedido } from './interpretar-pedido-ia';
import { avancarPedidoAssistido } from '@domains/atendimento/avancar-pedido';
import { normalizarPedido } from '@domains/atendimento/pedido-assistido';
import {
  listaHortifrutiRecebida,
  listaHortifrutiCompleta,
} from '@domains/atendimento/lista-hortifruti';
import { resolverModalidadePedido } from '@domains/atendimento/escolhas-pedido';
import { possuiRestricaoSensivelPedido } from '@domains/atendimento/restricoes-pedido';
import type { PedidoAssistido } from '@domains/atendimento/pedido-assistido';
import { validarRespostaCatalogo } from './consultar-produto-hortifruti';

type OpcoesTradutor = Readonly<{
  consultarCatalogo?: ConsultaCatalogoAtendimento;
  registrar?: (codigo: string) => void;
}>;
type ReferenciaLista = Readonly<{ pedidoId: string; revisao: number; listaOriginal: string }>;
export function criarTradutorListaHortifruti(
  persistencia: PersistenciaAtendimento & ConfiguracaoIaPedidos,
  provedor: ProvedorInterpretacaoPedido,
  opcoes: OpcoesTradutor = {},
): AssistentePedido {
  return async (evento) => {
    try {
      const config = await persistencia.obterConfiguracaoIaPedido(evento.lojaId);
      if (!config.habilitada || !opcoes.consultarCatalogo) return undefined;
      const ref = await obterReferencia(persistencia, evento);
      if (!ref) return undefined;
      if (listaHortifrutiCompleta(ref.listaOriginal)) return undefined;
      if (!(await textoMinimoPermitido(ref.listaOriginal, evento.lojaId, opcoes.consultarCatalogo)))
        return undefined;
      const contexto = contextoLista(ref.listaOriginal);
      if (JSON.stringify(contexto).length > config.maxCaracteresContexto) return undefined;
      if (!(await persistencia.reservarConsultaIaPedido(entradaReserva(ref, evento))))
        return undefined;
      const interpretacao = await provedor.interpretar(config, contexto);
      if (!interpretacao) return undefined;
      const atual = await persistencia.obterConfiguracaoIaPedido(evento.lojaId);
      if (JSON.stringify(atual) !== JSON.stringify(config)) return undefined;
      return {
        ...ref,
        interpretacao,
        finalidade: 'organizar_hortifruti',
        assinaturaConfiguracao: JSON.stringify(config),
      };
    } catch {
      opcoes.registrar?.('IA_HORTIFRUTI_FALLBACK');
      return undefined;
    }
  };
}
async function obterReferencia(
  persistencia: PersistenciaAtendimento,
  evento: EventoMensagemRecebida,
) {
  const mensagem = textoEntrada(evento);
  if (!mensagem || !textoCandidato(mensagem)) return undefined;
  const resultado = await persistencia.executar(async (t) => {
    const pedido = await t.obterPedidoAtivo?.(evento.lojaId, evento.contatoId);
    const conversa = await t.obterConversa(evento.lojaId, evento.contatoId);
    if (
      !pedidoAberto(pedido) ||
      !conversa ||
      !['automatica', 'menu_apresentado'].includes(conversa.estado)
    )
      return undefined;
    if (
      (await t.atendimentoAutomaticoEstaBloqueado(evento.lojaId, evento.contatoId)) ||
      (await t.entradaAnteriorRetomada(evento)) ||
      (await t.obterRetomadaRascunho?.(evento.lojaId, evento.contatoId))
    )
      return undefined;
    return referenciaLista(pedido, mensagem, evento.observadaEmMs ?? evento.recebidaEmMs);
  });
  if (!resultado.ok) throw new Error('Referência de pedido indisponível.');
  return resultado.value;
}
function referenciaLista(
  pedido: PedidoAssistido,
  mensagem: string,
  agora: number,
): ReferenciaLista | undefined {
  const avanco = avancarPedidoAssistido(pedido, [], mensagem, agora);
  const lista = avanco.pedido.listaHortifruti;
  if (
    avanco.exigeHumano ||
    !lista ||
    lista === pedido.listaHortifruti ||
    !listaHortifrutiRecebida(lista)
  )
    return undefined;
  return { pedidoId: pedido.id, revisao: pedido.revisao, listaOriginal: lista };
}
function pedidoAberto(pedido: PedidoAssistido | undefined): pedido is PedidoAssistido {
  return (
    pedido?.setor === 'hortifruti' &&
    pedido.estado === 'rascunho' &&
    ['lista_hortifruti', 'modalidade'].includes(pedido.etapa)
  );
}
function entradaReserva(ref: ReferenciaLista, evento: EventoMensagemRecebida) {
  return {
    lojaId: evento.lojaId,
    contatoId: evento.contatoId,
    correlacao: evento.correlacao,
    pedidoId: ref.pedidoId,
    revisao: ref.revisao,
    mensagem: textoEntrada(evento),
    recebidaEmMs: evento.recebidaEmMs,
    finalidade: 'organizar_hortifruti' as const,
    ...(evento.observadaEmMs === undefined ? {} : { observadaEmMs: evento.observadaEmMs }),
    ...(evento.sequenciaRecepcao === undefined
      ? {}
      : { sequenciaRecepcao: evento.sequenciaRecepcao }),
  };
}
function textoEntrada(e: EventoMensagemRecebida): string {
  return e.direcao === 'recebida' && e.conteudo.tipo === 'texto' ? e.conteudo.texto : '';
}
function textoCandidato(texto: string): boolean {
  return (
    listaHortifrutiRecebida(texto) &&
    !resolverModalidadePedido(texto) &&
    !possuiRestricaoSensivelPedido(texto) &&
    !/[?@]|\b(rua|avenida|bairro|cep|endereco|cpf|rg|telefone|celular|email|pix|saldo|divida|atendente|menu|resumo|corrigir|cancelar)\b/.test(
      normalizarPedido(texto),
    )
  );
}
function contextoLista(mensagem: string): ContextoInterpretacaoPedido {
  return {
    mensagem,
    contextoLoja: '',
    regrasDia: '',
    etapa: 'lista_hortifruti',
    pratos: [],
    itemAtual: null,
  };
}
async function textoMinimoPermitido(
  texto: string,
  lojaId: string,
  consultar: ConsultaCatalogoAtendimento,
): Promise<boolean> {
  if (!textoCandidato(texto) || /\d{6,}|(?:\d[\s().+-]*){8,}/.test(texto)) return false;
  const palavras = normalizarPedido(texto).match(/\p{L}+/gu) ?? [];
  const desconhecidas = [...new Set(palavras.filter((p) => !PALAVRAS_LISTA.has(p)))];
  if (!desconhecidas.length || desconhecidas.length > 8) return false;
  const reconhecidas = new Set<string>();
  for (const palavra of desconhecidas) {
    const resposta = await consultar({ lojaId, termo: palavra.replace(/s$/, '') });
    if (!resposta) return false;
    validarRespostaCatalogo(resposta);
    if (resposta.validaAteEmMs < Date.now()) return false;
    acrescentarPalavrasProdutos(reconhecidas, resposta.nomes);
  }
  return desconhecidas.every((p) => reconhecidas.has(p));
}
function acrescentarPalavrasProdutos(palavras: Set<string>, nomes: readonly string[]): void {
  for (const nome of nomes)
    for (const termo of normalizarPedido(nome).match(/\p{L}+/gu) ?? []) {
      palavras.add(termo);
      palavras.add(`${termo}s`);
    }
}
const PALAVRAS_LISTA = new Set(
  normalizarPedido(
    'quero gostaria queria preciso de da do e um uma dois duas tres quatro cinco seis sete oito nove dez ' +
      'kg g grama gramas quilo quilos kilo kilos un unidade unidades l litro litros ml maço maços pacote pacotes bandeja bandejas ' +
      'pequeno pequena pequenos pequenas grande grandes medio media medios medias maduro madura maduros maduras verde verdes ' +
      'por favor sem nao com separado separada maduros bem para quero me ve mandar manda enviar envie lista',
  ).split(' '),
);
