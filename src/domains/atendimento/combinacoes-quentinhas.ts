import {
  atualizarMontagemPedido,
  itemEmMontagemPedido,
  normalizarPedido,
  proximaEtapaRestaurante,
  type AvancoPedido,
  type ItemPedidoAssistido,
  type PedidoAssistido,
} from './pedido-assistido';
import { resolverEscolha } from './escolhas-pedido';
import { perguntarEtapaPedido } from './resumo-pedido';
import type { PratoCardapio } from './pratos-cardapio';

type InterpretarItem = (pedido: PedidoAssistido, texto: string) => PedidoAssistido | undefined;
type Entrada = Readonly<{
  atual: PedidoAssistido;
  pratos: readonly PratoCardapio[];
  mensagem: string;
  agora: number;
}>;
const QUANTIDADE =
  /\b(\d{1,2}|um|uma|dois|duas|três|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+/giu;

export function aplicarCombinacoesQuentinhas(
  entrada: Entrada,
  interpretar: InterpretarItem,
): AvancoPedido | undefined {
  const { atual, mensagem, agora } = entrada;
  if (!atual.somenteQuentinhas) return undefined;
  const intencaoIncerta = verificarIntencaoGlobal(atual, mensagem, agora);
  if (intencaoIncerta) return intencaoIncerta;
  const especificacao = direcionarEspecificacao(atual, mensagem, agora, interpretar);
  if (especificacao) return especificacao;
  const grupo = dividirGrupo(atual, mensagem, agora, interpretar);
  if (grupo) return grupo;
  if (atual.itens.length && /\b(?:uma?|outra?)\s+(?:delas\s+)?(?:com|sem)\b/iu.test(mensagem))
    return esclarecer(atual, agora);
  return interpretarCombinacoesNomeadas(entrada, interpretar);
}

function interpretarCombinacoesNomeadas(
  entrada: Entrada,
  interpretar: InterpretarItem,
): AvancoPedido | undefined {
  const { atual, pratos, mensagem, agora } = entrada;
  const candidatos = [...mensagem.matchAll(QUANTIDADE)];
  const inicios = candidatos.filter((trecho) =>
    pratoNoInicio(mensagem.slice(trecho.index + trecho[0].length), pratos),
  );
  if (inicios.length < 2)
    return inicios.length === 1 && candidatos.length > 1 ? esclarecer(atual, agora) : undefined;
  if (candidatos.length !== inicios.length) return esclarecer(atual, agora);
  const trechos = inicios.map((trecho, indice) =>
    limparTrecho(mensagem.slice(trecho.index, inicios[indice + 1]?.index)),
  );
  const montagem = interpretarTrechos(atual, trechos, interpretar);
  if (
    !montagem ||
    /\b(ambas|ambos|todas|todos|as duas|os dois)\b/u.test(normalizarPedido(mensagem))
  )
    return esclarecer(atual, agora);
  return incluirCombinacoes(atual, montagem, agora);
}

function verificarIntencaoGlobal(
  atual: PedidoAssistido,
  mensagem: string,
  agora: number,
): AvancoPedido | undefined {
  const quantidades = [...mensagem.matchAll(QUANTIDADE)];
  const divisoes = [...mensagem.matchAll(/\b(?:uma?|outra?)\s+(?:com|sem)\b/giu)];
  if (quantidades.length < 2 && divisoes.length < 2) return undefined;
  const inicio = quantidades[0]?.index ?? divisoes[0]?.index ?? 0;
  const negativa =
    /\b(?:nao|nem|talvez|quem sabe|acho que|se tiver|se houver|se puder|estou pensando)\b/u.test(
      normalizarPedido(mensagem),
    );
  if (!negativa && prefixoAfirmativo(mensagem.slice(0, inicio))) return undefined;
  const literal = [atual.solicitacaoInicial, mensagem.trim()].filter(Boolean).join('\n');
  const resultado = esclarecer(atual, agora);
  return {
    ...resultado,
    pedido:
      literal.length <= 2000
        ? { ...resultado.pedido, solicitacaoInicial: literal }
        : resultado.pedido,
    texto: `Preciso confirmar quais escolhas você deseja antes de alterar as quentinhas anotadas. Diga a quantidade, o prato e os acompanhamentos de cada uma.\n\nSua mensagem: ${mensagem.trim()}`,
  };
}

function prefixoAfirmativo(texto: string): boolean {
  const prefixo = normalizarPedido(texto)
    .replace(/^[\s,;.!]+|[\s,;.!]+$/gu, '')
    .replace(/^(?:oi|ola|bom dia|boa tarde|boa noite)(?:[\s,;.!]+|$)/u, '')
    .replace(/^por favor(?:[\s,;.!]+|$)/u, '')
    .trim();
  return /^(?:(?:eu\s+)?(?:quero|queria|gostaria(?: de)?|vou querer|me manda|me envie|manda|envia|pode mandar|pode enviar)(?:\s+pedir)?(?:\s+por favor)?)?$/u.test(
    prefixo,
  );
}

function direcionarEspecificacao(
  atual: PedidoAssistido,
  mensagem: string,
  agora: number,
  interpretar: InterpretarItem,
): AvancoPedido | undefined {
  const referencia = localizarReferencia(atual, mensagem);
  if (!referencia) return undefined;
  const { indices, restante } = referencia;
  const indice = indices[0];
  if (indice === undefined) return esclarecer(atual, agora);
  const item = atual.itens[indice];
  if (indices.length !== 1 || item?.quantidade !== 1) return esclarecer(atual, agora);
  const foco = { ...atual, itemEmMontagem: indice };
  const pedido =
    interpretar({ ...foco, etapa: proximaEtapaRestaurante(foco) }, restante) ??
    anotarObservacaoIndividual(foco, restante);
  if (!pedido) return esclarecer(atual, agora);
  return {
    pedido: { ...pedido, revisao: atual.revisao + 1, atualizadoEmMs: agora },
    exigeHumano: false,
    texto: `Anotei a escolha da quentinha ${String(indice + 1)} de ${item.prato.nome}.\n\n${perguntarEtapaPedido(pedido)}`,
  };
}

function localizarReferencia(atual: PedidoAssistido, mensagem: string) {
  if (!atual.itens.length) return undefined;
  const ordinal =
    /^(?:a\s+)?(primeira|segunda|terceira|quarta|quinta|sexta|s[eé]tima|oitava)\s+(?:quentinha\s+)?/iu.exec(
      mensagem.trim(),
    );
  if (ordinal)
    return {
      indices: [
        [
          'primeira',
          'segunda',
          'terceira',
          'quarta',
          'quinta',
          'sexta',
          'setima',
          'oitava',
        ].indexOf(normalizarPedido(ordinal[1] ?? '')),
      ],
      restante: mensagem.trim().slice(ordinal[0].length),
    };
  const nome = /^(?:a|na|da|para a)\s+(?:quentinha\s+)?(?:de\s+)?(.+?)\s+(?=com\b|sem\b)/iu.exec(
    mensagem.trim(),
  );
  if (!nome) return undefined;
  return {
    indices: atual.itens.flatMap((item, indice) =>
      resolverEscolha([item.prato.nome], nome[1] ?? '') ? [indice] : [],
    ),
    restante: mensagem.trim().slice(nome[0].length),
  };
}

function anotarObservacaoIndividual(
  pedido: PedidoAssistido,
  texto: string,
): PedidoAssistido | undefined {
  const item = itemEmMontagemPedido(pedido);
  if (!item || !/^sem\s+/iu.test(texto)) return undefined;
  const observacoes = [item.observacoes, texto].filter(Boolean).join('; ');
  if (observacoes.length > 240) return undefined;
  return atualizarMontagemPedido(
    {
      ...pedido,
      itens: pedido.itens.with(pedido.itemEmMontagem ?? 0, { ...item, observacoes }),
    },
    proximaEtapaRestaurante,
  );
}

function incluirCombinacoes(
  atual: PedidoAssistido,
  montagem: PedidoAssistido,
  agora: number,
): AvancoPedido {
  const anterior = itemEmMontagemPedido(atual);
  const substituir =
    atual.etapa !== 'prato' &&
    anterior &&
    anterior.prato.id === montagem.itens[0]?.prato.id &&
    (anterior.quantidade === null || anterior.quantidade === total(montagem.itens));
  if (atual.etapa !== 'prato' && !substituir) return esclarecer(atual, agora);
  const itens = substituir ? preservarEscolhasDoGrupo(anterior, montagem.itens) : montagem.itens;
  if (!itens) return esclarecer(atual, agora);
  const preservados = substituir ? atual.itens.filter((item) => item !== anterior) : atual.itens;
  return concluir(atual, { ...montagem, itens: [...preservados, ...itens] }, agora);
}

function preservarEscolhasDoGrupo(
  anterior: ItemPedidoAssistido,
  novos: readonly ItemPedidoAssistido[],
): readonly ItemPedidoAssistido[] | undefined {
  if (!anterior.guarnicao && !anterior.salada && !anterior.observacoes) return novos;
  const itens: ItemPedidoAssistido[] = [];
  for (const novo of novos) {
    const preservado =
      novo.prato.id === anterior.prato.id
        ? preservarEscolhasIndividuais(anterior, novo)
        : substituirPorCombinacaoExplicita(anterior, novo);
    if (!preservado) return undefined;
    itens.push(preservado);
  }
  return itens;
}

function substituirPorCombinacaoExplicita(
  anterior: ItemPedidoAssistido,
  novo: ItemPedidoAssistido,
): ItemPedidoAssistido | undefined {
  if (
    novo.quantidade === null ||
    !novo.formato ||
    !novo.salada ||
    (novo.prato.incluiGuarnicao && !novo.guarnicao)
  )
    return undefined;
  if (
    anterior.observacoes &&
    normalizarPedido(anterior.observacoes) !== normalizarPedido(novo.observacoes)
  )
    return undefined;
  return novo;
}

function preservarEscolhasIndividuais(
  anterior: ItemPedidoAssistido,
  novo: ItemPedidoAssistido,
): ItemPedidoAssistido | undefined {
  if (
    anterior.observacoes &&
    novo.observacoes &&
    normalizarPedido(anterior.observacoes) !== normalizarPedido(novo.observacoes)
  )
    return undefined;
  const guarnicao = novo.guarnicao ?? anterior.guarnicao;
  const salada = novo.salada ?? anterior.salada;
  if (
    guarnicao !== null &&
    (!novo.prato.incluiGuarnicao || !novo.prato.opcoesGuarnicao.includes(guarnicao))
  )
    return undefined;
  if (salada !== null && !novo.prato.opcoesSalada.includes(salada)) return undefined;
  return { ...novo, guarnicao, salada, observacoes: anterior.observacoes || novo.observacoes };
}

function pratoNoInicio(texto: string, pratos: readonly PratoCardapio[]): boolean {
  const inicio = texto.replace(/^(?:(?:quentinhas?|qt)\s+)?(?:de\s+)?/iu, '');
  const termos = /^[\p{L}]+(?:\s+[\p{L}]+){0,5}/u.exec(inicio)?.[0].split(/\s+/u) ?? [];
  return termos.some(
    (_termo, indice) =>
      resolverEscolha(
        pratos.filter((prato) => prato.publicado).map((prato) => prato.nome),
        termos.slice(0, indice + 1).join(' '),
      ) !== undefined,
  );
}

function interpretarTrechos(
  atual: PedidoAssistido,
  trechos: readonly string[],
  interpretar: InterpretarItem,
): PedidoAssistido | undefined {
  const itens: ItemPedidoAssistido[] = [];
  const { itemEmMontagem: _indice, ...base } = atual;
  let pedido: PedidoAssistido = base;
  for (const trecho of trechos) {
    const texto = trecho.replace(
      /^(\d{1,2}|um|uma|dois|duas|três|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:(?:quentinhas?|qt)\s+)?/iu,
      '$1 QT ',
    );
    const interpretado = interpretar({ ...pedido, etapa: 'prato', itens: [] }, texto);
    const item = interpretado?.itens[0];
    if (!interpretado || item?.quantidade === undefined || item.quantidade === null)
      return undefined;
    itens.push(item);
    pedido = interpretado;
  }
  return { ...pedido, itens };
}

function dividirGrupo(
  atual: PedidoAssistido,
  mensagem: string,
  agora: number,
  interpretar: InterpretarItem,
): AvancoPedido | undefined {
  const item = itemEmMontagemPedido(atual);
  if (!item?.quantidade || item.quantidade < 2) return undefined;
  const inicios = [
    ...mensagem.matchAll(
      /\b(\d{1,2}|um|uma|dois|duas|três|tres|quatro|cinco|seis|sete|oito|nove|dez|outra?)\s+(?:com|sem)\b/giu,
    ),
  ];
  if (inicios.length < 2) return undefined;
  const trechos = inicios.map(
    (inicio, indice) =>
      `${/^outr/iu.test(inicio[1] ?? '') ? '1' : (inicio[1] ?? '')} QT ${item.prato.nome} ${limparTrecho(mensagem.slice(inicio.index, inicios[indice + 1]?.index)).replace(/^\S+\s+/u, '')}`,
  );
  const montagem = interpretarTrechos(atual, trechos, interpretar);
  if (!montagem || total(montagem.itens) !== item.quantidade)
    return esclarecer(atual, agora, item.quantidade);
  const divididos = preservarEscolhasDoGrupo(item, montagem.itens);
  if (!divididos) return esclarecer(atual, agora, item.quantidade);
  const indice = atual.itens.indexOf(item);
  return concluir(
    atual,
    {
      ...montagem,
      itens: [...atual.itens.slice(0, indice), ...divididos, ...atual.itens.slice(indice + 1)],
    },
    agora,
  );
}

function concluir(atual: PedidoAssistido, montagem: PedidoAssistido, agora: number): AvancoPedido {
  if (montagem.itens.length > 8) return esclarecer(atual, agora);
  const { quantidadePendente: _quantidade, esclarecimentoPendente: _pendencia, ...base } = montagem;
  const pedido = atualizarMontagemPedido(
    {
      ...base,
      itemEmMontagem: 0,
      revisao: atual.revisao + 1,
      atualizadoEmMs: agora,
    },
    proximaEtapaRestaurante,
  );
  return {
    pedido,
    exigeHumano: false,
    texto: `Anotei cada combinação separadamente, com suas escolhas e observações.\n\n${perguntarEtapaPedido(pedido)}`,
  };
}

function esclarecer(atual: PedidoAssistido, agora: number, quantidade?: number): AvancoPedido {
  const unidades = quantidade ?? total(atual.itens);
  const contexto =
    unidades > 0
      ? `As ${String(unidades)} quentinhas continuam anotadas.`
      : 'Ainda preciso esclarecer as combinações antes de anotá-las.';
  return {
    pedido: {
      ...atual,
      esclarecimentoPendente: true,
      revisao: atual.revisao + 1,
      atualizadoEmMs: agora,
    },
    exigeHumano: false,
    esclarecimentoNecessario: true,
    texto: `${contexto} Para separar sem trocar as escolhas, diga a quantidade, o prato e os acompanhamentos de cada combinação. Exemplo: 1 bisteca com batata e 1 bisteca com aipim.`,
  };
}

function limparTrecho(texto: string): string {
  return texto
    .trim()
    .replace(/(?:[,;]|\s+e)\s*$/iu, '')
    .trim();
}

function total(itens: readonly ItemPedidoAssistido[]): number {
  return itens.reduce((soma, item) => soma + (item.quantidade ?? 0), 0);
}
