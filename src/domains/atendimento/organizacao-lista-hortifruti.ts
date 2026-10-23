import { listaHortifrutiRecebida, textoListaHortifruti } from './lista-hortifruti';

export function organizacaoListaValida(original: string, organizada: string): boolean {
  if (!listaHortifrutiRecebida(original) || !listaHortifrutiRecebida(organizada)) return false;
  const linhas = clausulasDaLista(organizada);
  if (linhas.some(linhaSemProduto)) return false;
  return (
    JSON.stringify(clausulasDaLista(original).map(termosDaLista)) ===
    JSON.stringify(linhas.map(termosDaLista))
  );
}
function clausulasDaLista(texto: string): string[] {
  return texto
    .split(/[\n;]/)
    .map((linha) => linha.trim())
    .filter(Boolean);
}
export function organizarListaLocal(original: string): string {
  const organizada = textoListaHortifruti(original)
    .replace(/\s*;\s*/g, '\n')
    .replace(/(\d)(\p{L})/gu, '$1 $2');
  return organizacaoListaValida(original, organizada) ? organizada : original;
}
function termosDaLista(texto: string): string[] {
  return (
    texto
      .normalize('NFC')
      .toLowerCase()
      .match(/[+-]?\d+(?:[.,]\d+)?|[\p{L}\p{M}]+|[^\s]/gu) ?? []
  );
}
function linhaSemProduto(linha: string): boolean {
  return (
    !/\p{L}{2}/u.test(linha) ||
    /^\s*[+-]?\d+(?:[.,]\d+)?\s*(?:kg|g|un|unidades?|quilos?|gramas?|ma[cç]os?|l|litros?)\s*$/iu.test(
      linha,
    )
  );
}
