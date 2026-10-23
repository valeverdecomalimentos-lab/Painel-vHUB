import { normalizarPedido } from './pedido-assistido';
import { resolverEscolha } from './escolhas-pedido';

export function resolverOpcaoAproximada(
  opcoes: readonly string[],
  trecho: string,
): string | undefined {
  const unicas = [...new Set(opcoes)];
  const exata = resolverEscolha(unicas, trecho);
  if (exata) return exata;
  const texto = normalizarPedido(trecho);
  if (texto.length < 4 || !/^[\p{L} ]+$/u.test(texto)) return undefined;
  const candidatas = unicas
    .map((opcao) => {
      const nome = normalizarPedido(opcao);
      const distancia = distanciaTermos(texto, nome);
      return { opcao, distancia, tamanho: Math.max(texto.length, nome.length), inicial: nome[0] };
    })
    .filter((c) => c.inicial === texto[0] && c.distancia / c.tamanho <= 0.26)
    .sort((a, b) => a.distancia - b.distancia);
  const primeira = candidatas[0];
  return primeira && candidatas[1]?.distancia !== primeira.distancia ? primeira.opcao : undefined;
}

function distanciaTermos(a: string, b: string): number {
  let linha = Array.from({ length: b.length + 1 }, (_v, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const proxima = [i];
    for (let j = 1; j <= b.length; j += 1)
      proxima[j] = Math.min(
        (proxima[j - 1] ?? 0) + 1,
        (linha[j] ?? 0) + 1,
        (linha[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    linha = proxima;
  }
  return linha[b.length] ?? a.length;
}
