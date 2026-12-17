import type {
  ContextoRespostaAtendimento,
  ReferenciaContinuidade,
  RespostaIaAtendimento,
} from '@contracts/continuidade-atendimento';
import {
  cardapioEstaVigente,
  prazoPublicacaoCardapio,
} from '@domains/atendimento/publicacao-cardapio';
import { normalizarPedido, itemEmMontagemPedido } from '@domains/atendimento/pedido-assistido';
import { possuiRestricaoSensivelPedido } from '@domains/atendimento/restricoes-pedido';
import {
  informacoesLojaAtendimento,
  informacoesSobrePergunta,
} from './informacoes-loja-atendimento';
import { ehDuvidaInformativa } from '@domains/atendimento/duvida-informativa';
import { perguntarEtapaPedido } from '@domains/atendimento/resumo-pedido';

export function mensagemProtegidaAtendimento(texto: string): boolean {
  return (
    (possuiRestricaoSensivelPedido(texto) ||
      /\b(saldo|d[ií]vida|compras|detalhes|financeir[oa]|finan[cç]as|pagamento|paguei|pix|troco|valor|pre[cç]o|custa|estoque|pronto|chegou|alergia|cpf|rg|endere[cç]o)\b/i.test(
        texto,
      )) &&
    !duvidaPublicaDeLoja(texto)
  );
}
function duvidaPublicaDeLoja(texto: string): boolean {
  return (
    ehDuvidaInformativa(texto) &&
    /\b(horario|horário|onde fica|endereco da loja|endereço da loja|formas de pagamento|aceita pix|aceitam pix|aceita cartao|aceita cartão)\b/iu.test(
      texto,
    )
  );
}
export function solicitaAtendenteContinuidade(texto: string): boolean {
  return /\b(atendente|humano)\b/i.test(texto);
}
export function criarContextoRespostaAtendimento(
  ref: ReferenciaContinuidade,
  pergunta: string,
): ContextoRespostaAtendimento {
  const pub = ref.configuracao.publicacaoCardapio;
  const pratos = cardapioEstaVigente(pub, ref.preparadaEmMs)
    ? (pub?.pratos ?? []).filter((p) => p.publicado)
    : [];
  const conhecidas = new Set(
    normalizarPedido(
      [
        PALAVRAS,
        ...pratos.flatMap((p) => [
          p.nome,
          ...p.acompanhamentos,
          ...p.opcoesGuarnicao,
          ...p.opcoesSalada,
        ]),
      ].join(' '),
    ).split(/[^\p{L}\d]+/u),
  );
  const sanitizada = pergunta
    .slice(0, 400)
    .replace(/[\p{L}\d]+/gu, (palavra) =>
      conhecidas.has(normalizarPedido(palavra)) || /^\d{1,2}$/.test(palavra)
        ? palavra
        : '[omitido]',
    );
  return {
    informacoes: informacoesLojaAtendimento(ref),
    contextoLoja: ref.ia.contextoLoja.replace(
      /(?:AIza|AQ\.|sk-)[\w.-]+|\b\d{5,}\b|\S+@\S+/g,
      '[omitido]',
    ),
    pergunta: perguntaForaDaIa(ref, pergunta) ? '[omitido]' : sanitizada,
    aguardandoLoja: ref.estado === 'aguardando_humano',
    pedidoConfirmado: ref.pedido?.estado === 'aguardando_revisao',
    itemAtual: ref.pedido ? (itemEmMontagemPedido(ref.pedido)?.prato.nome ?? null) : null,
    pratos: pratos.map((p, i) => ({
      numero: i + 1,
      nome: p.nome,
      acompanhamentos: p.acompanhamentos,
      guarnicoes: p.incluiGuarnicao ? p.opcoesGuarnicao : [],
      saladas: p.opcoesSalada,
    })),
  };
}
function perguntaForaDaIa(ref: ReferenciaContinuidade, pergunta: string): boolean {
  return (
    ref.pedido?.etapa === 'troco' ||
    !!ref.pedido?.enderecoPendente ||
    /\b(?:rua|avenida|travessa|estrada|rodovia|alameda|pra[cç]a)\b|\bav\.\s+/iu.test(pergunta)
  );
}
export function criarRespostaContextual(
  ref: ReferenciaContinuidade,
  pergunta: string,
  ia?: RespostaIaAtendimento,
) {
  const contexto = criarContextoRespostaAtendimento(ref, pergunta);
  const informacao = responderInformacao(ref, contexto, pergunta, ia);
  if (informacao) return informacao;
  if (ref.pedido?.setor === 'hortifruti')
    return {
      texto:
        'Sua lista do hortifruti está anotada. Nossa equipe vai conferir os produtos, o valor e os detalhes com você.\n\n*ATENDENTE* chama nossa equipe. *MENU* volta ao início sem apagar pedidos já enviados.',
    };
  const acao =
    ref.sensivel ||
    mensagemProtegidaAtendimento(pergunta) ||
    solicitaAtendenteContinuidade(pergunta)
      ? 'aguardar_loja'
      : (ia?.acao ?? 'acolher');
  const detalhe = detalharPrato(contexto, ref, { ia, acao });
  const abertura = aberturaContextual(ref, acao);
  const pedido = descreverPedidoPreservado(ref);
  const fechamento = ref.duvidaInformativa
    ? continuarAposDuvida(ref)
    : '*MENU* reinicia as opções; depois escolha *1* para ver o cardápio. *ATENDENTE* pede ajuda da loja.';
  const texto = `${abertura}${pedido}${detalhe}\n\n${fechamento}`;
  const pub = ref.configuracao.publicacaoCardapio;
  return { texto, ...(detalhe && pub ? { validaAteEmMs: prazoPublicacaoCardapio(pub) } : {}) };
}
function responderInformacao(
  ref: ReferenciaContinuidade,
  contexto: ContextoRespostaAtendimento,
  pergunta: string,
  ia: RespostaIaAtendimento | undefined,
) {
  if (
    ref.sensivel ||
    mensagemProtegidaAtendimento(pergunta) ||
    solicitaAtendenteContinuidade(pergunta)
  )
    return undefined;
  const texto = informacoesSobrePergunta(contexto, pergunta, ia?.informacoes);
  if (!texto) return undefined;
  const pub = ref.configuracao.publicacaoCardapio;
  return {
    texto: `${texto}\n\n${continuarAposDuvida(ref)}`,
    ...(pub && cardapioEstaVigente(pub, ref.preparadaEmMs)
      ? { validaAteEmMs: prazoPublicacaoCardapio(pub) }
      : {}),
  };
}
function continuarAposDuvida(ref: ReferenciaContinuidade): string {
  const pedido = ref.pedido;
  const pergunta =
    pedido?.estado === 'rascunho' && !['confirmacao', 'setor'].includes(pedido.etapa)
      ? `Suas escolhas continuam anotadas.\n\n${perguntarEtapaPedido(pedido)}`
      : 'Pode continuar por aqui.';
  return `${pergunta}\n\nPara outras conferências, envie *ATENDENTE*.`;
}
function aberturaContextual(
  ref: ReferenciaContinuidade,
  acao: RespostaIaAtendimento['acao'],
): string {
  const abertura =
    acao === 'aguardar_loja'
      ? 'Nossa equipe vai conferir sua solicitação e os detalhes antes de confirmar com você.'
      : ref.estado === 'aguardando_humano'
        ? 'Enquanto nossa equipe continua com você, posso ajudar a conferir o cardápio e suas escolhas.'
        : 'Estou aqui para ajudar. Você pode escrever o que deseja ou navegar pelas opções.';
  return abertura;
}
function descreverPedidoPreservado(ref: ReferenciaContinuidade): string {
  if (ref.pedido?.estado === 'aguardando_revisao')
    return '\n\nSeu pedido está com a equipe para conferência. O preparo ainda precisa ser confirmado; para mudar algo, envie *ATENDENTE*.';
  const item = ref.pedido ? itemEmMontagemPedido(ref.pedido) : undefined;
  return item ? `\n\nSeu pedido com *${item.prato.nome}* continua anotado.` : '';
}
function detalharPrato(
  contexto: ContextoRespostaAtendimento,
  ref: ReferenciaContinuidade,
  resposta: Readonly<{
    ia: RespostaIaAtendimento | undefined;
    acao: RespostaIaAtendimento['acao'];
  }>,
): string {
  const prato = contexto.pratos.find((p) => p.numero === resposta.ia?.numeroPrato);
  if (
    !prato ||
    !['sugerir_prato', 'explicar_prato'].includes(resposta.acao) ||
    (ref.espera && !ref.permiteSugestao) ||
    (resposta.acao === 'sugerir_prato' && !ref.permiteSugestao)
  )
    return '';
  return `\n\n*${prato.nome}* — no cardápio de hoje.\n*Acompanha:* ${prato.acompanhamentos.join(', ')}.\n*Guarnições:* ${prato.guarnicoes.join(' / ') || 'Sem extra'}.\n*Saladas:* ${prato.saladas.join(' / ')}.\nNossa equipe confirma o valor e se ainda temos esse prato.`;
}
const PALAVRAS =
  'oi ola bom dia boa tarde noite obrigado obrigada quero gostaria preciso ajuda pedido cardapio comida prato quentinha qt ex rf acompanhamento acompanha guarnicao salada tem existe hoje sim nao pode mostrar ver escolher esperar demora aguardando atendente loja restaurante hortifruti fruta frutas suco bebida agua outra outras opcao opcoes me voce voces o a de da do para com sem e qual quais que quanto por favor horario horarios horas hora onde fica localizacao abrem abre fecham fecha funcionamento formas pagamento aceita aceitam pix cartao entregam delivery retirada buscar como faco pedir telefone numero contato';
