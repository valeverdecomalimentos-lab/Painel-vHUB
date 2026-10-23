export function validarPreferenciasIniciaisPedido(p: Record<string, unknown>) {
  if (
    p['pagamentoNaRetirada'] !== undefined &&
    (p['pagamentoNaRetirada'] !== true ||
      p['somenteQuentinhas'] !== true ||
      p['setor'] === 'hortifruti')
  )
    throw new Error('Política de retirada inválida.');
  const quantidade = p['quantidadePendente'];
  validarQuantidadePendente(p, quantidade);
  const endereco = validarEnderecoPendente(p['enderecoPendente']);
  return {
    ...(p['pagamentoNaRetirada'] === true ? { pagamentoNaRetirada: true as const } : {}),
    ...(quantidade === undefined ? {} : { quantidadePendente: quantidade as number }),
    ...(endereco === undefined ? {} : { enderecoPendente: endereco }),
  };
}
function validarEnderecoPendente(endereco: unknown): string | undefined {
  if (endereco === undefined) return undefined;
  if (
    typeof endereco !== 'string' ||
    !endereco.trim() ||
    endereco.length > 240 ||
    Array.from(endereco).some((c) => c.charCodeAt(0) < 32)
  )
    throw new Error('Endereço pendente inválido.');
  return endereco;
}
function validarQuantidadePendente(p: Record<string, unknown>, quantidade: unknown): void {
  if (
    quantidade !== undefined &&
    (!Number.isInteger(quantidade) ||
      Number(quantidade) < 1 ||
      Number(quantidade) > 50 ||
      p['etapa'] !== 'prato' ||
      !Array.isArray(p['itens']) ||
      p['itens'].length > 0)
  )
    throw new Error('Quantidade pendente inválida.');
}
