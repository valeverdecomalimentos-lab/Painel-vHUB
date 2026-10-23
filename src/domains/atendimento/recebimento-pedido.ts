export type RecebimentoPedido = Readonly<{
  recebidoNaPrevia?: true;
  requerAtendente?: true;
  producaoEmMs?: number;
  solicitacoesCliente?: readonly Readonly<{
    texto: string;
    emMs: number;
    aposImpressao: boolean;
  }>[];
}>;

export function validarRecebimentoPedido(p: Record<string, unknown>): RecebimentoPedido {
  validarSinal(p['recebidoNaPrevia']);
  validarSinal(p['requerAtendente']);
  const producao = p['producaoEmMs'];
  if (producao !== undefined && !instanteValido(producao))
    throw new Error('Produção do pedido inválida.');
  const solicitacoes = p['solicitacoesCliente'];
  if (solicitacoes !== undefined && (!Array.isArray(solicitacoes) || solicitacoes.length > 20))
    throw new Error('Solicitações do pedido inválidas.');
  return {
    ...(p['recebidoNaPrevia'] ? { recebidoNaPrevia: true as const } : {}),
    ...(p['requerAtendente'] ? { requerAtendente: true as const } : {}),
    ...(producao === undefined ? {} : { producaoEmMs: producao }),
    ...(solicitacoes === undefined
      ? {}
      : { solicitacoesCliente: (solicitacoes as unknown[]).map(validarSolicitacao) }),
  };
}
function validarSinal(valor: unknown): void {
  if (valor !== undefined && valor !== true) throw new Error('Sinal do recebimento inválido.');
}
function validarSolicitacao(valor: unknown) {
  if (!valor || typeof valor !== 'object') throw new Error('Solicitação inválida.');
  const r = valor as Record<string, unknown>;
  if (!instanteValido(r['emMs']) || typeof r['aposImpressao'] !== 'boolean')
    throw new Error('Solicitação inválida.');
  const texto = r['texto'];
  if (
    typeof texto !== 'string' ||
    !texto.trim() ||
    texto.length > 800 ||
    Array.from(texto).some((c) => c.charCodeAt(0) < 32)
  )
    throw new Error('Texto da solicitação inválido.');
  return { texto, emMs: r['emMs'], aposImpressao: r['aposImpressao'] };
}
function instanteValido(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isSafeInteger(valor) && valor >= 0;
}
