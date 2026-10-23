import {
  normalizarPedido,
  proximaEtapaPagamento,
  type ModalidadePedido,
  type PedidoAssistido,
} from './pedido-assistido';
export function ehConfirmacaoPedido(mensagem: string): boolean {
  const comando = simplificarSolicitacaoOpcao(normalizarPedido(mensagem).replace(/[.!;,]+$/u, ''));
  return ['1', 'confirmar', 'confirmar escolhas'].includes(comando);
}

export function extrairPreferenciasPedido(mensagem: string, somenteQuentinhas = false) {
  const opcoes = [
    { campo: 'modalidade', valor: 'entrega', padrao: /\bentrega\b/iu },
    {
      campo: 'modalidade',
      valor: 'retirada',
      padrao: /\b(?:retirada|retirar|buscar|busco|balc[aã]o)\b/iu,
    },
    { campo: 'modalidade', valor: 'local', padrao: /\blocal\b/iu },
    { campo: 'pagamento', valor: 'pix', padrao: /\bpix\b/iu },
    { campo: 'pagamento', valor: 'debito', padrao: /\bd[eé]bito\b/iu },
    { campo: 'pagamento', valor: 'credito', padrao: /\bcr[eé]dito\b/iu },
    { campo: 'pagamento', valor: 'dinheiro', padrao: /\b(?:dinheiro|esp[eé]cie)\b/iu },
    {
      campo: 'pagamento',
      valor: 'maquininha',
      padrao: /\bmaquininha\b|\bcart[aã]o\b(?!\s+(?:de\s+)?(?:d[eé]bito|cr[eé]dito))/iu,
    },
  ];
  return opcoes.flatMap(({ campo, valor, padrao }) => {
    if (somenteQuentinhas && campo === 'modalidade' && valor === 'local') return [];
    const trecho = padrao.exec(mensagem)?.[0];
    return trecho ? [{ campo, valor, trecho }] : [];
  });
}

export function simplificarSolicitacaoOpcao(texto: string): string {
  return texto
    .replace(/^(?:o|a)\s+(?=opcao|numero)/u, '')
    .replace(
      /^(?:(?:eu\s+)?(?:quero|prefiro|gostaria(?:\s+de)?|vou querer)(?:\s+(?:ver|receber))?|(?:me\s+)?(?:mostre|mande|envie)|pode ser|com|opcao|numero)\s+/u,
      '',
    )
    .replace(/^(?:o|a)\s+/u, '')
    .replace(/\s+por favor$/u, '')
    .trim();
}
export function resolverEscolha(opcoes: readonly string[], mensagem: string): string | undefined {
  const comando = simplificarSolicitacaoOpcao(normalizarPedido(mensagem).replace(/[.!;,]+$/u, ''));
  if (/^\d{1,2}$/.test(comando)) return opcoes[Number(comando) - 1];
  const exatas = opcoes.filter((o) => normalizarPedido(o) === comando);
  if (exatas.length) return unica(exatas);
  if (comando.length < 3) return undefined;
  const alternativas = opcoes.filter((o) => !/\s+(?:ou|e)\s+|[,;]/iu.test(o));
  const prefixos = alternativas.filter((o) => normalizarPedido(o).startsWith(`${comando} `));
  if (prefixos.length) return unica(prefixos);
  const termo = comando.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const trecho = new RegExp(`(?:^|[^\\p{L}\\d])${termo}(?=$|[^\\p{L}\\d])`, 'u');
  return unica(alternativas.filter((o) => trecho.test(normalizarPedido(o))));
}
function unica(opcoes: readonly string[]): string | undefined {
  return opcoes.length === 1 ? opcoes[0] : undefined;
}
export function resolverModalidadePedido(
  mensagem: string,
  somenteQuentinhas = false,
): ModalidadePedido | undefined {
  const comando = simplificarSolicitacaoOpcao(normalizarPedido(mensagem));
  if (comando === 'delivery') return 'entrega';
  if (['entregar', 'para entrega'].includes(comando)) return 'entrega';
  if (['retirar', 'buscar', 'vou buscar', 'buscar na loja', 'para retirada'].includes(comando))
    return 'retirada';
  if (
    ['retirada na loja', 'retirar na loja', 'retirar no local', 'retira no local'].includes(comando)
  )
    return 'retirada';
  const escolha = resolverEscolha(
    somenteQuentinhas ? ['Entrega', 'Retirada'] : ['Entrega', 'Retirada', 'Local'],
    mensagem,
  );
  if (escolha === 'Entrega') return 'entrega';
  if (escolha === 'Retirada') return 'retirada';
  return escolha === 'Local' ? 'local' : undefined;
}
export function preencherModalidadePedido(
  pedido: PedidoAssistido,
  mensagem: string,
): PedidoAssistido {
  const modalidade = resolverModalidadePedido(mensagem, pedido.somenteQuentinhas);
  if (!modalidade || (pedido.setor === 'hortifruti' && modalidade === 'local')) return pedido;
  if (pedido.setor === 'hortifruti' && modalidade !== 'entrega') {
    const { enderecoCadastrado: _origem, ...base } = pedido;
    return { ...base, modalidade, endereco: '', etapa: 'pagamento' };
  }
  const { enderecoPendente: _parcial, ...semParcial } = pedido;
  const preenchido = { ...(modalidade === 'retirada' ? semParcial : pedido), modalidade };
  return {
    ...preenchido,
    etapa: modalidade === 'entrega' ? 'endereco' : proximaEtapaPagamento(preenchido),
  };
}
