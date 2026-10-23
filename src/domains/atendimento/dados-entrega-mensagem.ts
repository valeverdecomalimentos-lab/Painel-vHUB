export function extrairDadosEntregaMensagem(
  mensagem: string,
): Readonly<{ endereco: string; restante: string; completo: boolean }> | undefined {
  const inicio = /\b(?:rua|avenida|av\.|travessa|estrada|rodovia|alameda|praça)\s+\p{L}/iu.exec(
    mensagem,
  );
  if (!inicio) return undefined;
  const antes = mensagem
    .slice(0, inicio.index)
    .replace(/(?:endere[cç]o(?: de entrega)?\s*:?\s*)$/iu, '');
  const trecho = mensagem.slice(inicio.index);
  const fim =
    /(?:[,;\n]\s*|\s+)(?=(?:pagamento|pagar|pago|vou buscar|retirada|entrega|pix|dinheiro|cart[aã]o)\b)/iu.exec(
      trecho,
    );
  const endereco = (fim ? trecho.slice(0, fim.index) : trecho)
    .replace(/\s+/gu, ' ')
    .trim()
    .replace(/[,;.]$/u, '');
  if (endereco.length < 8 || endereco.length > 240) return undefined;
  if (/\b(?:rua|avenida|travessa|estrada|alameda)\b/iu.test(endereco.slice(inicio[0].length)))
    return undefined;
  const restante = [antes, fim ? trecho.slice(fim.index) : '']
    .join(' ')
    .replace(/\s+/gu, ' ')
    .trim();
  return { endereco, restante, completo: /\d|\bs\s*\/\s*n\b/iu.test(endereco) };
}
