import type { ContextoInterpretacaoPedido } from '@contracts/ia-pedido';
import {
  normalizarPedido,
  itemEmMontagemPedido,
  type PedidoAssistido,
} from '@domains/atendimento/pedido-assistido';
import type { PublicacaoCardapio } from '@domains/atendimento/publicacao-cardapio';
import { resolverOpcaoAproximada } from '@domains/atendimento/opcao-aproximada-pedido';
import { possuiRestricaoSensivelPedido } from '@domains/atendimento/restricoes-pedido';
import { semTrocoExplicito } from '@domains/atendimento/delivery-quentinhas';

export function criarContextoIaPedido(
  pedido: PedidoAssistido,
  pub: PublicacaoCardapio,
  mensagem: string,
): ContextoInterpretacaoPedido | undefined {
  if (pedido.enderecoPendente) return undefined;
  if (
    /\b(rua|avenida|travessa|estrada|rodovia|alameda|pra[cç]a|bairro|cep|endere[cç]o|moro|sou|cpf|rg|telefone|celular|email)\b|\bav\.|me chamo|meu nome/i.test(
      mensagem,
    ) ||
    /\d{5,}|(?:\d[\s().+-]*){8,}/u.test(mensagem)
  )
    return undefined;
  if (trocoOuRestricaoForaDaIa(pedido, mensagem)) return undefined;
  const pratos = (pub.pratos ?? []).filter((p) => p.publicado);
  const reduzida = reduzirMensagemPedido(pratos, mensagem);
  if (reduzida === undefined) return undefined;
  const ultimo = itemEmMontagemPedido(pedido);
  return {
    mensagem: reduzida,
    contextoLoja: '',
    regrasDia: '',
    etapa: pedido.etapa,
    ...(pedido.somenteQuentinhas ? { somenteQuentinhas: true as const } : {}),
    ...(pedido.quantidadePendente === undefined
      ? {}
      : { quantidadePendente: pedido.quantidadePendente }),
    pratos: pratos.map((p, n) => ({
      numero: n + 1,
      nome: p.nome,
      acompanhamentos: p.acompanhamentos,
      incluiGuarnicao: p.incluiGuarnicao,
      opcoesGuarnicao: p.opcoesGuarnicao,
      opcoesSalada: p.opcoesSalada,
    })),
    itemAtual: ultimo
      ? {
          nome: ultimo.prato.nome,
          quantidade: ultimo.quantidade,
          formato:
            ultimo.formato && ['qt', 'ex', 'rf'].includes(normalizarPedido(ultimo.formato))
              ? ultimo.formato
              : null,
          guarnicao: ultimo.guarnicao,
          salada: ultimo.salada,
        }
      : null,
  };
}
function trocoOuRestricaoForaDaIa(pedido: PedidoAssistido, mensagem: string): boolean {
  if (pedido.etapa === 'troco' || possuiRestricaoSensivelPedido(mensagem)) return true;
  return (
    /\btroco\b/iu.test(mensagem) &&
    (!semTrocoExplicito(mensagem) || /\btroco\b/iu.test(mensagem.replace(/\bsem troco\b/giu, '')))
  );
}
function reduzirMensagemPedido(
  pratos: NonNullable<PublicacaoCardapio['pratos']>,
  mensagem: string,
): string | undefined {
  const publicas = normalizarPedido(
    pratos
      .flatMap((p) => [p.nome, ...p.acompanhamentos, ...p.opcoesGuarnicao, ...p.opcoesSalada])
      .join(' '),
  )
    .split(/[^\p{L}\d]+/u)
    .filter(Boolean);
  const palavras = new Set(
    normalizarPedido(
      [
        PALAVRAS_PEDIDO,
        ...pratos.flatMap((p) => [
          p.nome,
          ...p.acompanhamentos,
          ...p.opcoesGuarnicao,
          ...p.opcoesSalada,
        ]),
      ].join(' '),
    ).split(/[^\p{L}\d]+/u),
  );
  const reduzida = mensagem.replace(/[\p{L}\d]+/gu, (termo) =>
    palavras.has(normalizarPedido(termo)) ||
    /^\d{1,2}$/.test(termo) ||
    resolverOpcaoAproximada(publicas, termo) ||
    prefixoPublicoUnico(publicas, termo)
      ? termo
      : '[omitido]',
  );
  return reduzida.includes('[omitido]') ? undefined : reduzida;
}
function prefixoPublicoUnico(publicas: readonly string[], termo: string): boolean {
  const texto = normalizarPedido(termo);
  return (
    texto.length >= 4 &&
    [...new Set(publicas)].filter((p) => p.startsWith(texto) && p.length - texto.length <= 2)
      .length === 1
  );
}
const PALAVRAS_PEDIDO =
  'quero gostaria desejo queria vou querer pedir uma um duas dois três quatro cinco seis sete oito nove dez ' +
  'quentinha quentinhas executivo executivos refeição refeições para dois qt ex rf com sem separado separada ' +
  'não por favor arroz feijão de da do e salada guarnição fritas batata aipim observação colocar coloca marmita marmitas ' +
  'entrega retirada retirar buscar busco balcão local pix débito crédito dinheiro espécie cartão pagar pagamento vou no na em ' +
  'substitui substituir substitua trocar troca coloca troca-se quero tira tirar troco exato obrigado obrigada obda obg grato gratidão coentro cebola alho molho talheres';
