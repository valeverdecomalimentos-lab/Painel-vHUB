import {
  normalizarPedido,
  itemEmMontagemPedido,
  atualizarMontagemPedido,
  proximaEtapaRestaurante,
  type ItemPedidoAssistido,
  type PedidoAssistido,
} from './pedido-assistido';
import { substituirItem } from './avancar-pedido';
import {
  resolverEscolha,
  extrairPreferenciasPedido,
  preencherModalidadePedido,
} from './escolhas-pedido';
import { perguntarEtapaPedido } from './resumo-pedido';
import type { PratoCardapio } from './pratos-cardapio';
import { possuiEscolhasAmbiguasPedido } from './restricoes-pedido';
import { exigeAtendenteDelivery, aplicarSemTrocoAgrupado } from './delivery-quentinhas';
import { resolverOpcaoAproximada } from './opcao-aproximada-pedido';

type Escolha = Readonly<{ campo: string; valor: string; trecho: string }>;
type Entrada = Readonly<{
  pedido: PedidoAssistido;
  pratos: readonly PratoCardapio[];
  mensagem: string;
  escolhas: readonly Escolha[];
  agora: number;
}>;
export function aplicarEscolhasIa(entrada: Entrada): PedidoAssistido | undefined {
  if (exigeAtendenteDelivery(entrada.pedido, entrada.mensagem)) return undefined;
  if (!escolhasVerificaveis(entrada)) return undefined;
  let pedido: PedidoAssistido = {
    ...entrada.pedido,
    revisao: entrada.pedido.revisao + 1,
    atualizadoEmMs: entrada.agora,
  };
  const escolhas = [...entrada.escolhas].sort(
    (a, b) => Number(b.campo === 'prato') - Number(a.campo === 'prato'),
  );
  for (const escolha of escolhas) {
    const alterado = aplicarEscolha(
      pedido,
      escolha,
      entrada.pratos.filter((p) => p.publicado),
    );
    if (!alterado) return undefined;
    pedido = alterado;
  }
  const item = itemEmMontagemPedido(pedido);
  if (!item) return undefined;
  const detalhes = detalhesDaMensagem(entrada);
  if (detalhes) {
    const anteriores =
      entrada.pedido.itens[pedido.itemEmMontagem ?? pedido.itens.length - 1]?.observacoes ?? '';
    if (detalhes.length + anteriores.length > 235) return undefined;
    pedido = substituirItem(pedido, {
      ...item,
      observacoes: [anteriores, detalhes].filter(Boolean).join('; '),
    });
  }
  pedido = aplicarSemTrocoAgrupado(pedido, entrada.mensagem);
  return atualizarMontagemPedido(
    { ...pedido, etapa: proximaEtapaRestaurante(pedido) },
    proximaEtapaRestaurante,
  );
}
function detalhesDaMensagem(entrada: Entrada): string {
  if (/\b(substitu\w*|trocar|troca|lugar)\b/u.test(normalizarPedido(entrada.mensagem)))
    return entrada.mensagem;
  let restante = normalizarPedido(entrada.mensagem);
  for (const escolha of entrada.escolhas) {
    const termo = normalizarPedido(escolha.trecho).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    restante = restante.replace(
      new RegExp(`(?:^|[^\\p{L}\\d])${termo}(?=$|[^\\p{L}\\d])`, 'gu'),
      ' ',
    );
  }
  const conectivos = new Set([
    'quero',
    'gostaria',
    'queria',
    'uma',
    'um',
    'quentinha',
    'quentinhas',
    'pagamento',
    'pagar',
    'em',
    'no',
    'na',
    'de',
    'com',
    'e',
    'a',
    'o',
    'as',
    'os',
    'salada',
    'guarnicao',
    'unidade',
    'unidades',
    'por',
    'favor',
    'para',
    'loja',
    'balcao',
  ]);
  const termos = (restante.match(/[\p{L}\d]+/gu) ?? []).filter((p) => !conectivos.has(p));
  const observacao = entrada.escolhas.find((e) => e.campo === 'observacao')?.trecho ?? '';
  if (!termos.length) return observacao;
  const negativa = /\bsem\s+[^,;.!?\n]+[.!]*$/iu.exec(entrada.mensagem)?.[0].replace(/[.!]+$/u, '');
  if (negativa && termos.join(' ') === normalizarPedido(negativa)) return negativa;
  return entrada.mensagem;
}
function escolhasVerificaveis(entrada: Entrada): boolean {
  if (possuiEscolhasAmbiguasPedido(entrada.mensagem) || !entrada.escolhas.length) return false;
  if (entrada.escolhas.some((e) => preferenciaIncerta(entrada.mensagem, e))) return false;
  if (new Set(entrada.escolhas.map((e) => e.campo)).size !== entrada.escolhas.length) return false;
  if (
    /\b(ou|trocar|troca|n[aã]o quero)\b/i.test(entrada.mensagem) &&
    entrada.escolhas.some((e) => e.campo !== 'observacao')
  )
    return false;
  return entrada.escolhas.every(
    (e) =>
      e.trecho.trim() &&
      entrada.mensagem.includes(e.trecho) &&
      (e.campo === 'observacao' || !escolhaNegada(entrada.mensagem, e.trecho)),
  );
}
function preferenciaIncerta(mensagem: string, e: Escolha): boolean {
  if (!['modalidade', 'pagamento'].includes(e.campo)) return false;
  const preferencia = extrairPreferenciasPedido(e.trecho).find(
    (p) => p.campo === e.campo && p.valor === e.valor,
  );
  if (!preferencia) return true;
  const inicio = mensagem.indexOf(e.trecho) + e.trecho.indexOf(preferencia.trecho);
  const anterior =
    normalizarPedido(mensagem.slice(0, inicio))
      .split(/\b(?:mas|porem)\b/u)
      .at(-1) ?? '';
  const posterior = normalizarPedido(mensagem.slice(inicio + preferencia.trecho.length)).replace(
    /^[\s,;:.!?]+/u,
    '',
  );
  return (
    /\b(?:nao|sem|talvez|acho|se|sera)\b[^,;.!?\n]{0,100}$/u.test(anterior) ||
    /^(?:nao|talvez|ainda nao)\b/u.test(posterior)
  );
}
export function escolhaNegada(mensagem: string, trecho: string): boolean {
  const termo = normalizarPedido(trecho).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)(?:sem|nao)(?:\\s+(?:o|a|quero|com)){0,2}\\s+${termo}(?:\\b|$)`).test(
    normalizarPedido(mensagem),
  );
}
function aplicarEscolha(
  pedido: PedidoAssistido,
  e: Escolha,
  pratos: readonly PratoCardapio[],
): PedidoAssistido | undefined {
  if (e.campo === 'prato') return selecionarPrato(pedido, e, pratos);
  if (['modalidade', 'pagamento'].includes(e.campo)) return aplicarPreferencia(pedido, e);
  const item = itemEmMontagemPedido(pedido);
  if (!item) return undefined;
  if (e.campo === 'quantidade') {
    const quantidade = extrairQuantidade(e);
    if (quantidade === undefined) return undefined;
    return substituirItem(pedido, { ...item, quantidade });
  }
  if (e.campo === 'formato') return preencherFormatoIa(pedido, item, e);
  if (e.campo === 'observacao') {
    if (e.valor !== e.trecho || e.valor.length + item.observacoes.length > 235) return undefined;
    return substituirItem(pedido, {
      ...item,
      observacoes: [item.observacoes, e.valor].filter(Boolean).join('; '),
    });
  }
  return selecionarAcompanhamento(pedido, item, e);
}
function preencherFormatoIa(
  pedido: PedidoAssistido,
  item: ItemPedidoAssistido,
  e: Escolha,
): PedidoAssistido | undefined {
  const valor = normalizarPedido(e.valor);
  if (pedido.somenteQuentinhas && valor !== 'qt') return undefined;
  const trecho = normalizarPedido(e.trecho);
  const nomes: Record<string, string> = {
    qt: 'qt|quentinhas?',
    ex: 'ex|executivos?',
    rf: 'rf|refeicao para dois',
  };
  if (!Object.hasOwn(nomes, valor)) return undefined;
  if (!new RegExp(`(?:^|[^\\p{L}])(?:${nomes[valor] ?? ''})(?=$|[^\\p{L}\\d])`, 'u').test(trecho))
    return undefined;
  return substituirItem(pedido, { ...item, formato: valor.toUpperCase() });
}
function extrairQuantidade(e: Escolha): number | undefined {
  const valor = normalizarPedido(e.valor);
  const quantidade = Number(valor);
  const palavras: Record<string, number> = {
    um: 1,
    uma: 1,
    dois: 2,
    duas: 2,
    tres: 3,
    quatro: 4,
    cinco: 5,
    seis: 6,
    sete: 7,
    oito: 8,
    nove: 9,
    dez: 10,
  };
  return /^\d{1,2}$/.test(valor) &&
    quantidade >= 1 &&
    quantidade <= 50 &&
    normalizarPedido(e.trecho)
      .split(/\s+/)
      .some(
        (p) =>
          p === valor ||
          palavras[p] === quantidade ||
          new RegExp(`^${valor}(?:qt|ex|rf)$`, 'i').test(p),
      )
    ? quantidade
    : undefined;
}
function selecionarPrato(
  pedido: PedidoAssistido,
  e: Escolha,
  pratos: readonly PratoCardapio[],
): PedidoAssistido | undefined {
  if (pedido.etapa !== 'prato' || pedido.itens.length >= 8 || !/^\d{1,2}$/.test(e.valor))
    return undefined;
  const prato = pratos[Number(e.valor) - 1];
  const trecho = normalizarPedido(e.trecho);
  if (
    !prato ||
    trecho.length < 3 ||
    resolverEscolha(
      pratos.map((p) => p.nome),
      trecho,
    ) !== prato.nome
  )
    return undefined;
  const { quantidadePendente, ...base } = pedido;
  return {
    ...base,
    itens: [
      ...pedido.itens,
      {
        prato,
        quantidade: quantidadePendente ?? null,
        formato: pedido.somenteQuentinhas ? 'QT' : null,
        guarnicao: null,
        salada: null,
        observacoes: '',
      },
    ],
  };
}
function selecionarAcompanhamento(
  pedido: PedidoAssistido,
  item: ItemPedidoAssistido,
  e: Escolha,
): PedidoAssistido | undefined {
  if (e.campo !== 'salada' && e.campo !== 'guarnicao') return undefined;
  if (e.campo === 'guarnicao' && !item.prato.incluiGuarnicao) return undefined;
  const opcoes = e.campo === 'salada' ? item.prato.opcoesSalada : item.prato.opcoesGuarnicao;
  const valor = resolverEscolha(opcoes, e.valor);
  const trecho = normalizarPedido(e.trecho);
  if (!valor || trecho.length < 3 || resolverOpcaoAproximada(opcoes, trecho) !== valor)
    return undefined;
  return substituirItem(pedido, { ...item, [e.campo]: valor });
}
function aplicarPreferencia(pedido: PedidoAssistido, e: Escolha): PedidoAssistido | undefined {
  const preferencias = extrairPreferenciasPedido(e.trecho).filter((p) => p.campo === e.campo);
  if (preferencias.length !== 1 || preferencias[0]?.valor !== e.valor) return undefined;
  const valor = preferencias[0].valor;
  if (pedido.somenteQuentinhas && valor === 'local') return undefined;
  if (e.campo === 'modalidade' && ['entrega', 'retirada', 'local'].includes(valor))
    return preencherModalidadePedido(pedido, valor);
  const { troco: _anterior, ...base } = pedido;
  return {
    ...(valor === pedido.formaPagamento ? pedido : base),
    formaPagamento: valor as NonNullable<PedidoAssistido['formaPagamento']>,
  };
}
export function respostaPedidoIa(pedido: PedidoAssistido): string {
  const item = itemEmMontagemPedido(pedido);
  if (!item) return perguntarEtapaPedido(pedido);
  const dados = [
    `*${item.prato.nome}*`,
    item.quantidade === null ? '' : `${String(item.quantidade)} un.`,
    item.guarnicao,
    item.salada,
    item.observacoes ? 'observação anotada' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return `Anotei: ${dados}.\n\n${perguntarEtapaPedido(pedido)}`;
}
