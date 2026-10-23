import { normalizarPedido, type PedidoAssistido } from './pedido-assistido';
import { simplificarSolicitacaoOpcao } from './escolhas-pedido';

export function exigeAtendenteDelivery(pedido: PedidoAssistido, mensagem: string): boolean {
  if (!pedido.somenteQuentinhas) return false;
  const texto = simplificarSolicitacaoOpcao(normalizarPedido(mensagem).replace(/[.!;,]+$/u, ''));
  return (
    /\b(?:reserv\w*|mesa|executivos?|refeicao)\b|(?:\b|(?<=\d))(?:ex|rf)\b/u.test(texto) ||
    /\b(?:comer|consumir|consumo)\s+(?:no local|na loja|ai|aqui)\b/u.test(texto) ||
    texto === 'local' ||
    (pedido.etapa === 'modalidade' && texto === '3')
  );
}

export function reconhecerTrocoPedido(mensagem: string): string | undefined {
  const texto = normalizarPedido(mensagem).replace(/[.!]+$/u, '');
  if (/^(?:nao|nao preciso|nao precisa|sem troco|valor exato)$/u.test(texto)) return 'Sem troco';
  const partes =
    /^(?:(?:preciso de )?troco(?: para)?\s+|para\s+)?(?:r\$\s*)?(\d{1,5})(?:[.,](\d{1,2}))?\s*(?:reais)?$/u.exec(
      texto,
    );
  if (!partes) return undefined;
  const inteiro = Number(partes[1]);
  const centavos = (partes[2] ?? '').padEnd(2, '0');
  const valor = inteiro * 100 + Number(centavos);
  if (valor <= 0 || valor > 1000000) return undefined;
  return `Troco para R$ ${String(inteiro)},${centavos}`;
}

export function aplicarSemTrocoAgrupado(
  pedido: PedidoAssistido,
  mensagem: string,
): PedidoAssistido {
  if (pedido.formaPagamento !== 'dinheiro' || !semTrocoExplicito(mensagem)) return pedido;
  return { ...pedido, troco: 'Sem troco' };
}

export function semTrocoExplicito(mensagem: string): boolean {
  const texto = normalizarPedido(mensagem);
  if (/\b(?:talvez|acho|nao|se|caso|depende)\b/u.test(texto)) return false;
  if (/\?|\d|r\$/u.test(texto)) return false;
  const clausulas = texto.split(/[,.;!\n]+/u).map((c) => c.trim());
  return clausulas.some((c) =>
    /^(?:(?:pagamento em |pagar em |em )?dinheiro\s+)?sem troco(?:\s+(?:por favor|obrigad[oa]|obg|obda))?$/u.test(
      c,
    ),
  );
}
