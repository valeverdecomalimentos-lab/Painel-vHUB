import { aplicarEscolhasIa, respostaPedidoIa, escolhaNegada } from './aplicar-escolhas-ia';
import { avancarPedidoAssistido, type AvancoPedido } from './avancar-pedido';
import {
  normalizarPedido,
  itemEmMontagemPedido,
  proximaEtapaRestaurante,
  type PedidoAssistido,
} from './pedido-assistido';
import type { PratoCardapio } from './pratos-cardapio';
import { possuiRestricaoSensivelPedido, possuiEscolhasAmbiguasPedido } from './restricoes-pedido';
import { exigeAtendenteDelivery } from './delivery-quentinhas';
import { adicionarPratoPedido } from './adicionar-prato-pedido';
import { resolverEscolha, extrairPreferenciasPedido } from './escolhas-pedido';
import { extrairDadosEntregaMensagem } from './dados-entrega-mensagem';
import { aplicarCombinacoesQuentinhas } from './combinacoes-quentinhas';
type Escolha = Readonly<{ campo: string; valor: string; trecho: string }>;
export function aplicarPedidoRapido(
  atual: PedidoAssistido,
  pratos: readonly PratoCardapio[],
  mensagem: string,
  agora: number,
): AvancoPedido | undefined {
  if (pedidoRapidoIndisponivel(atual, mensagem)) return undefined;
  const combinacoes = aplicarCombinacoesQuentinhas(
    { atual, pratos, mensagem: removerPrefixoNovoPedido(mensagem), agora },
    (pedido, texto) =>
      aplicarEscolhasIa({
        pedido,
        pratos,
        mensagem: texto,
        escolhas: extrairEscolhas(
          pedido,
          pratos.filter((p) => p.publicado),
          texto,
        ),
        agora,
      }),
  );
  if (combinacoes) return combinacoes;
  const entrega = aplicarEnderecoDaMensagem(atual, pratos, mensagem, agora);
  if (entrega) return entrega;
  const adicional = adicionarPratoPedido(
    { ...atual, revisao: atual.revisao + 1, atualizadoEmMs: agora },
    pratos,
    mensagem,
  );
  if (adicional) return adicional;
  if (respostaDeliveryIndividual(atual, mensagem)) return undefined;
  if (possuiEscolhasAmbiguasPedido(mensagem)) return encaminharAmbiguidade(atual, mensagem, agora);
  const par = aplicarParNumerado(atual, pratos, mensagem, agora);
  if (par) return par;
  const antecipada = registrarQuantidadeAntesDoPrato(atual, mensagem, agora);
  if (antecipada) return antecipada;
  const escolhas = extrairEscolhas(
    atual,
    pratos.filter((p) => p.publicado),
    mensagem,
  );
  const pedido = aplicarEscolhasIa({ pedido: atual, pratos, mensagem, escolhas, agora });
  if (!pedido && escolhas.length) return encaminharAmbiguidade(atual, mensagem, agora);
  return pedido ? { pedido, texto: respostaPedidoIa(pedido), exigeHumano: false } : undefined;
}
function removerPrefixoNovoPedido(mensagem: string): string {
  return mensagem.replace(
    /^\s*(?:(?:oi|ol[áa]|bom dia|boa tarde|boa noite)[,.! ]+)?(?:(?:quero|gostaria de|preciso)(?: fazer)? )?(?:um )?(?:novo|outro) pedido\b[:,.! ]*/iu,
    '',
  );
}
function encaminharAmbiguidade(
  atual: PedidoAssistido,
  mensagem: string,
  agora: number,
): AvancoPedido {
  const observacoes = [atual.observacoes, mensagem.trim()].filter(Boolean).join('; ');
  return {
    pedido: {
      ...atual,
      revisao: atual.revisao + 1,
      atualizadoEmMs: agora,
      observacoes: observacoes.length <= 400 ? observacoes : atual.observacoes,
    },
    exigeHumano: true,
    texto:
      'Fiquei com dúvida em uma parte do pedido. Nossa equipe vai conferir sua mensagem completa com você para não trocar nenhuma escolha ou observação. O que já estava anotado continua salvo.',
  };
}
function aplicarParNumerado(
  atual: PedidoAssistido,
  pratos: readonly PratoCardapio[],
  mensagem: string,
  agora: number,
): AvancoPedido | undefined {
  const par = /^g\s*(\d{1,2})\s+s\s*(\d{1,2})$/i.exec(mensagem.trim());
  if (!par || atual.etapa !== 'guarnicao') return undefined;
  const item = itemEmMontagemPedido(atual);
  if (
    !item?.prato.opcoesGuarnicao[Number(par[1]) - 1] ||
    !item.prato.opcoesSalada[Number(par[2]) - 1]
  )
    return undefined;
  const primeiro = avancarPedidoAssistido(atual, pratos, par[1] ?? '', agora);
  const segundo = avancarPedidoAssistido(primeiro.pedido, pratos, par[2] ?? '', agora);
  return { ...segundo, pedido: { ...segundo.pedido, revisao: atual.revisao + 1 } };
}
function extrairEscolhas(
  atual: PedidoAssistido,
  pratos: readonly PratoCardapio[],
  mensagem: string,
): readonly Escolha[] {
  const escolhas: Escolha[] = [];
  escolhas.push(...extrairPreferenciasPedido(mensagem, atual.somenteQuentinhas));
  const selecionado =
    atual.etapa === 'prato'
      ? escolherNome(
          pratos.map((p) => p.nome),
          mensagem,
        )
      : undefined;
  if (selecionado)
    escolhas.push({
      campo: 'prato',
      valor: String(pratos.findIndex((p) => p.nome === selecionado.valor) + 1),
      trecho: selecionado.trecho,
    });
  const prato = selecionado
    ? pratos.find((p) => p.nome === selecionado.valor)
    : itemEmMontagemPedido(atual)?.prato;
  if (!prato) return escolhas;
  const quantidade =
    quantidadeExpressa(mensagem, atual) ??
    (selecionado ? quantidadeAntesDoPrato(mensagem, selecionado.trecho, atual) : undefined);
  if (quantidade) escolhas.push({ campo: 'quantidade', ...quantidade });
  const formato =
    /(?:\b|(?<=\d))(qt|ex|rf|quentinhas?|executivos?|refei[cç][aã]o para dois)\b/i.exec(
      mensagem,
    )?.[1];
  if (formato)
    escolhas.push({ campo: 'formato', valor: formatoCanonico(formato), trecho: formato });
  const acompanhamento = selecionado ? mensagem.replace(selecionado.trecho, ' ') : mensagem;
  escolhas.push(...extrairAcompanhamentos(prato, acompanhamento));
  return escolhas;
}
function extrairAcompanhamentos(prato: PratoCardapio, mensagem: string): readonly Escolha[] {
  const escolhas: Escolha[] = [];
  for (const campo of ['guarnicao', 'salada'] as const) {
    if (campo === 'guarnicao' && !prato.incluiGuarnicao) continue;
    const escolha = escolherNome(
      campo === 'guarnicao' ? prato.opcoesGuarnicao : prato.opcoesSalada,
      mensagem,
      false,
    );
    if (escolha) escolhas.push({ campo, ...escolha });
  }
  return escolhas;
}
function escolherNome(
  opcoes: readonly string[],
  mensagem: string,
  aceitarNegadas = true,
): Readonly<{ valor: string; trecho: string }> | undefined {
  const completas = opcoes.flatMap((valor) => {
    const trecho = encontrarTrecho(valor, mensagem);
    return trecho && (aceitarNegadas || !escolhaNegada(mensagem, trecho))
      ? [{ valor, trecho }]
      : [];
  });
  if (completas.length) return completas.length === 1 ? completas[0] : undefined;
  const parciais = (mensagem.match(/[\p{L}]{3,}/gu) ?? []).flatMap((trecho) => {
    if (
      [
        'quero',
        'sem',
        'nao',
        'não',
        'gostaria',
        'salada',
        'guarnicao',
        'com',
        'prato',
        'file',
        'frito',
        'frita',
        'grelhado',
        'grelhada',
        'cozido',
        'cozida',
      ].includes(normalizarPedido(trecho))
    )
      return [];
    const valor = resolverEscolha(opcoes, trecho);
    return valor && (aceitarNegadas || !escolhaNegada(mensagem, trecho)) ? [{ valor, trecho }] : [];
  });
  return new Set(parciais.map((p) => p.valor)).size === 1 ? parciais[0] : undefined;
}
function encontrarTrecho(nome: string, mensagem: string): string | undefined {
  for (const forma of [...new Set([nome, nome.split(/\s+[-–—]\s+/u)[0] ?? nome])]) {
    const escapado = forma.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const trecho = new RegExp(`(?:^|[^\\p{L}\\d])(${escapado})(?=$|[^\\p{L}\\d])`, 'iu').exec(
      mensagem,
    )?.[1];
    if (trecho) return trecho;
  }
  return undefined;
}
function quantidadeAntesDoPrato(mensagem: string, trechoPrato: string, pedido: PedidoAssistido) {
  const prefixo = mensagem.slice(0, mensagem.indexOf(trechoPrato));
  const quantidade =
    /(?:^|\s)(\d{1,2}|um|uma|dois|duas|três|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:de\s+)?$/iu.exec(
      prefixo,
    )?.[1];
  return quantidade ? quantidadeExpressa(`${quantidade} QT`, pedido) : undefined;
}
function quantidadeExpressa(mensagem: string, pedido: PedidoAssistido) {
  const compacto = /(?:^|\s)(\d{1,2})(qt|ex|rf)\b/i.exec(mensagem);
  if (compacto)
    return { valor: compacto[1] ?? '', trecho: `${compacto[1] ?? ''}${compacto[2] ?? ''}` };
  const expressa =
    /(?:^|\s)(\d{1,2}|um|uma|dois|duas|três|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:qt|ex|rf|quentinhas?|executivos?|unidades?)\b/i.exec(
      mensagem,
    )?.[1];
  const trecho =
    expressa ??
    (pedido.etapa === 'quantidade'
      ? quantidadeIsolada(mensagem, itemEmMontagemPedido(pedido)?.formato)
      : undefined);
  if (!trecho) return undefined;
  const palavras: Readonly<Record<string, number>> = {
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
  return {
    valor: String(
      Object.hasOwn(palavras, normalizarPedido(trecho))
        ? palavras[normalizarPedido(trecho)]
        : Number(trecho),
    ),
    trecho,
  };
}
function quantidadeIsolada(mensagem: string, formato?: string | null): string | undefined {
  const final = formato === 'QT' ? 'unidades?|pessoas?|por favor' : 'unidades?|por favor';
  return new RegExp(
    `^(?:(?:eu\\s+)?(?:quero|gostaria de)\\s+)?(\\d{1,2}|um|uma|dois|duas|três|tres|quatro|cinco|seis|sete|oito|nove|dez)(?:\\s+(?:${final}))?[.!;,]*$`,
    'iu',
  ).exec(mensagem.trim())?.[1];
}
function formatoCanonico(formato: string): string {
  const nome = normalizarPedido(formato);
  if (nome.startsWith('quentinha')) return 'QT';
  if (nome.startsWith('executivo')) return 'EX';
  return nome.startsWith('refeicao') ? 'RF' : nome.toUpperCase();
}
function aplicarEnderecoDaMensagem(
  atual: PedidoAssistido,
  pratos: readonly PratoCardapio[],
  mensagem: string,
  agora: number,
): AvancoPedido | undefined {
  const dados = extrairDadosEntregaMensagem(mensagem);
  if (!dados && atual.enderecoPendente && /^\d{1,6}\s+\p{L}{3}/iu.test(mensagem.trim()))
    return aplicarEnderecoDaMensagem(atual, pratos, `${atual.enderecoPendente} ${mensagem}`, agora);
  if (!dados) return undefined;
  if (!dados.completo && (atual.itens.length === 0 || dados.restante)) return undefined;
  const anterior = dados.restante
    ? aplicarPedidoRapido(atual, pratos, dados.restante, agora)
    : {
        pedido: { ...atual, revisao: atual.revisao + 1, atualizadoEmMs: agora },
        exigeHumano: false,
      };
  if (!anterior || anterior.exigeHumano) return encaminharAmbiguidade(atual, mensagem, agora);
  if (!dados.completo)
    return {
      pedido: { ...anterior.pedido, enderecoPendente: dados.endereco },
      exigeHumano: false,
      texto: `Anotei ${dados.endereco}. Qual é o número e o bairro? Pode enviar os dois juntos.`,
    };
  const { enderecoCadastrado: _origem, enderecoPendente: _parcial, ...base } = anterior.pedido;
  const preenchido = { ...base, endereco: dados.endereco };
  const pedido = { ...preenchido, etapa: proximaEtapaRestaurante(preenchido) };
  return {
    pedido,
    exigeHumano: false,
    texto: `Endereço anotado: ${dados.endereco}.\n\n${respostaPedidoIa(pedido)}`,
  };
}
function registrarQuantidadeAntesDoPrato(
  atual: PedidoAssistido,
  mensagem: string,
  agora: number,
): AvancoPedido | undefined {
  if (!atual.somenteQuentinhas || atual.etapa !== 'prato' || atual.itens.length) return undefined;
  if (
    !/^(?:(?:eu\s+)?(?:quero|queria|gostaria(?: de)?)\s+)?(?:\d{1,2}|uma?|duas?|dois|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez)\s*(?:quentinhas?|qt)(?:\s+por favor)?[.!]*$/iu.test(
      mensagem.trim(),
    )
  )
    return undefined;
  const quantidade = quantidadeExpressa(mensagem, atual);
  if (!quantidade || Number(quantidade.valor) < 1 || Number(quantidade.valor) > 50)
    return undefined;
  const pedido = {
    ...atual,
    revisao: atual.revisao + 1,
    atualizadoEmMs: agora,
    quantidadePendente: Number(quantidade.valor),
  };
  return {
    pedido,
    exigeHumano: false,
    texto: `Anotei ${quantidade.valor} quentinha(s). Qual prato você deseja? Pode enviar o nome ou o número do cardápio.`,
  };
}

function respostaDeliveryIndividual(atual: PedidoAssistido, mensagem: string): boolean {
  if (exigeAtendenteDelivery(atual, mensagem)) return true;
  return (
    !!atual.somenteQuentinhas &&
    atual.etapa === 'pagamento' &&
    /^(?:nao, )?cartao ou pix[.!]?$/u.test(normalizarPedido(mensagem))
  );
}

function pedidoRapidoIndisponivel(atual: PedidoAssistido, mensagem: string): boolean {
  return (
    atual.estado !== 'rascunho' ||
    atual.setor === 'hortifruti' ||
    (!atual.esclarecimentoPendente &&
      ![
        'prato',
        'quantidade',
        'formato',
        'guarnicao',
        'salada',
        'modalidade',
        'endereco',
        'pagamento',
      ].includes(atual.etapa)) ||
    mensagem.length > 400 ||
    possuiRestricaoSensivelPedido(mensagem) ||
    /\?|\b(preco|valor|custa|disponivel|estoque)\b/.test(normalizarPedido(mensagem))
  );
}
