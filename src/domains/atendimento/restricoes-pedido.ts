import { normalizarPedido } from './pedido-assistido';
export function possuiRestricaoSensivelPedido(texto: string): boolean {
  return /\b(alerg\w*|intolera\w*|celiac\w*|gluten|lactose|diabet\w*)\b/.test(
    normalizarPedido(texto),
  );
}
export function possuiEscolhasAmbiguasPedido(texto: string): boolean {
  const normalizado = normalizarPedido(texto);
  const formatos =
    normalizado.match(/(?:\b|(?<=\d))(?:qt|ex|rf|quentinhas?|executivos?|refeicao para dois)\b/g) ??
    [];
  const quantidades =
    normalizado.match(
      /\b(?:\d{1,2}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\s*(?:qt|ex|rf|quentinhas?|executivos?|unidades?)\b/g,
    ) ?? [];
  return (
    formatos.length > 1 ||
    quantidades.length > 1 ||
    /\b(?:sem|nao(?: quero)?)\s+[^,;.!?\n]{0,120}\b(?:e|nem|ou)\b/.test(normalizado)
  );
}
