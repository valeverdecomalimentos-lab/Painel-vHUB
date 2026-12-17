import {
  liberacaoPedidoConsumerSchema,
  type RepositorioPublicacaoConsumer,
} from '@contracts/publicacao-pedido-consumer';
import { err, ok, type Result } from '@shared/result';

type FalhaPublicacao = Readonly<{
  codigo:
    | 'PEDIDO_INVALIDO'
    | 'CONFERENCIA_COMERCIAL'
    | 'PUBLICACAO_CONFLITANTE'
    | 'PERSISTENCIA_INDISPONIVEL';
  mensagem: string;
}>;

function centavos(valor: number): bigint | null {
  if (!Number.isFinite(valor) || valor < 0) return null;
  const decimal = String(valor);
  if (!/^\d+(?:\.\d{1,2})?$/u.test(decimal)) return null;
  const [inteiro = '0', fracao = ''] = decimal.split('.');
  return BigInt(inteiro) * 100n + BigInt(fracao.padEnd(2, '0'));
}

function conferirComercial(
  pedido: Parameters<RepositorioPublicacaoConsumer['publicar']>[0]['pedido'],
): boolean {
  if (pedido.benefits?.length || pedido.total.benefits || pedido.total.additionalFees) return false;
  const totais = conferirItens(pedido.items);
  const subtotal = centavos(pedido.total.subTotal);
  const taxa = centavos(pedido.total.deliveryFee);
  const montante = centavos(pedido.total.orderAmount);
  if (totais === null || subtotal === null || taxa === null || montante === null) return false;
  if (totais !== subtotal || subtotal + taxa !== montante) return false;
  return conferirPagamento(pedido.payments, montante);
}

function conferirItens(
  itens: Parameters<RepositorioPublicacaoConsumer['publicar']>[0]['pedido']['items'],
): bigint | null {
  let soma = 0n;
  const ids = new Set<string>();
  for (const item of itens) {
    const unitario = centavos(item.unitPrice);
    const total = centavos(item.totalPrice);
    if (unitario === null || total === null || ids.has(item.id)) return null;
    if (total !== unitario * BigInt(item.quantity)) return null;
    if (!itemSemAcrescimo(item, total)) return null;
    ids.add(item.id);
    soma += total;
  }
  return soma;
}

function itemSemAcrescimo(
  item: Parameters<RepositorioPublicacaoConsumer['publicar']>[0]['pedido']['items'][number],
  total: bigint,
): boolean {
  if (centavos(item.optionsPrice ?? 0) !== 0n || centavos(item.addition ?? 0) !== 0n) return false;
  if (item.price !== undefined && centavos(item.price) !== total) return false;
  return !item.options?.some(
    (opcao) =>
      centavos(opcao.unitPrice) !== 0n ||
      centavos(opcao.price) !== 0n ||
      centavos(opcao.addition ?? 0) !== 0n,
  );
}

function conferirPagamento(
  pagamento: Parameters<RepositorioPublicacaoConsumer['publicar']>[0]['pedido']['payments'],
  total: bigint,
): boolean {
  if (centavos(pagamento.pending) !== total || centavos(pagamento.prepaid ?? 0) !== 0n)
    return false;
  if (pagamento.methods.length !== 1) return false;
  const metodo = pagamento.methods[0];
  return (
    metodo?.currency === 'BRL' &&
    metodo.type === 'OFFLINE' &&
    metodo.prepaid !== true &&
    centavos(metodo.value) === total
  );
}

export function criarPublicadorPedidoConsumer(
  repositorio: RepositorioPublicacaoConsumer,
  agora: () => number = Date.now,
) {
  return async (
    valor: unknown,
  ): Promise<
    Result<Awaited<ReturnType<RepositorioPublicacaoConsumer['publicar']>>, FalhaPublicacao>
  > => {
    const entrada = liberacaoPedidoConsumerSchema.safeParse(valor);
    if (!entrada.success)
      return err({
        codigo: 'PEDIDO_INVALIDO',
        mensagem: 'Confira os campos obrigatórios do pedido.',
      });
    if (!conferirComercial(entrada.data.pedido))
      return err({
        codigo: 'CONFERENCIA_COMERCIAL',
        mensagem: 'Confira códigos, itens, pagamento e valores antes de liberar.',
      });
    const instante = agora();
    if (!Number.isSafeInteger(instante) || instante < 1)
      return err({ codigo: 'PEDIDO_INVALIDO', mensagem: 'Horário de publicação inválido.' });
    try {
      return ok(await repositorio.publicar(entrada.data, instante));
    } catch (erro) {
      return err({
        codigo:
          erro instanceof Error && erro.message === 'PUBLICACAO_CONFLITANTE'
            ? 'PUBLICACAO_CONFLITANTE'
            : 'PERSISTENCIA_INDISPONIVEL',
        mensagem: 'A publicação não foi confirmada. Confira o pedido antes de tentar novamente.',
      });
    }
  };
}
