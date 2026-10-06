export type CompraRetencao = Readonly<{
  emMs: number;
  produtoId: string;
  quantidade: number;
}>;

export type ProdutoSugerivel = Readonly<{
  ativo: boolean;
  derivadoDe?: string;
  id: string;
  nome: string;
}>;

export type EntradaRetencao = Readonly<{
  compras: readonly CompraRetencao[];
  consentimentoExplicito: boolean;
  contatoValido: boolean;
  ultimoEnvioEmMs?: number;
  agoraEmMs: number;
  produtos: readonly ProdutoSugerivel[];
  snapshotValido: boolean;
}>;

export type OportunidadeRetencao = Readonly<{
  diasSemComprar: number;
  motivo: string;
  produto: ProdutoSugerivel;
  tipo: 'recorrente' | 'derivado';
}>;

export type ResultadoRetencao =
  | Readonly<{ elegivel: true; oportunidade: OportunidadeRetencao }>
  | Readonly<{ bloqueios: readonly string[]; elegivel: false }>;

const INTERVALO_MINIMO_MS = 24 * 60 * 60 * 1_000;
const HORA_INICIAL = 7;
const HORA_FINAL_EXCLUSIVA = 12;
const MINIMO_COMPRAS = 3;

export function avaliarOportunidadeRetencao(entrada: EntradaRetencao): ResultadoRetencao {
  const bloqueios = obterBloqueios(entrada);
  if (bloqueios.length > 0) return { elegivel: false, bloqueios };
  const compras = ordenarCompras(entrada.compras);
  const recorrente = produtoRecorrente(compras, entrada.produtos);
  if (recorrente === undefined) return { elegivel: false, bloqueios: ['sem_produto_elegivel'] };
  const derivado = entrada.produtos.find(
    (produto) => produto.ativo && produto.derivadoDe === recorrente.id,
  );
  const ultimaCompra = compras.at(-1);
  if (ultimaCompra === undefined) return { elegivel: false, bloqueios: ['sem_historico'] };
  const diasSemComprar = Math.floor(
    (entrada.agoraEmMs - ultimaCompra.emMs) / (24 * 60 * 60 * 1_000),
  );
  return {
    elegivel: true,
    oportunidade: {
      diasSemComprar,
      motivo: `Ritmo de recompra identificado para ${recorrente.nome}.`,
      produto: derivado ?? recorrente,
      tipo: derivado === undefined ? 'recorrente' : 'derivado',
    },
  };
}

function obterBloqueios(entrada: EntradaRetencao): string[] {
  const bloqueios: string[] = [];
  if (!entrada.consentimentoExplicito) bloqueios.push('sem_consentimento');
  if (!entrada.contatoValido) bloqueios.push('contato_invalido');
  if (!entrada.snapshotValido) bloqueios.push('snapshot_invalido');
  if (!Number.isSafeInteger(entrada.agoraEmMs)) bloqueios.push('momento_invalido');
  if (entrada.compras.length < MINIMO_COMPRAS) bloqueios.push('historico_insuficiente');
  if (!estaNaJanela(entrada.agoraEmMs)) bloqueios.push('fora_da_janela');
  if (
    entrada.ultimoEnvioEmMs !== undefined &&
    entrada.agoraEmMs - entrada.ultimoEnvioEmMs < INTERVALO_MINIMO_MS
  ) {
    bloqueios.push('intervalo_minimo');
  }
  return bloqueios;
}

function estaNaJanela(agoraEmMs: number): boolean {
  const hora = new Date(agoraEmMs).getHours();
  return hora >= HORA_INICIAL && hora < HORA_FINAL_EXCLUSIVA;
}

function ordenarCompras(compras: readonly CompraRetencao[]): readonly CompraRetencao[] {
  return [...compras]
    .filter(
      (compra) =>
        compra.produtoId.trim() && compra.quantidade > 0 && Number.isSafeInteger(compra.emMs),
    )
    .sort((a, b) => a.emMs - b.emMs);
}

function produtoRecorrente(
  compras: readonly CompraRetencao[],
  produtos: readonly ProdutoSugerivel[],
): ProdutoSugerivel | undefined {
  const quantidades = new Map<string, number>();
  for (const compra of compras)
    quantidades.set(compra.produtoId, (quantidades.get(compra.produtoId) ?? 0) + compra.quantidade);
  return produtos
    .filter((produto) => produto.ativo && quantidades.has(produto.id))
    .sort((a, b) => (quantidades.get(b.id) ?? 0) - (quantidades.get(a.id) ?? 0))[0];
}
