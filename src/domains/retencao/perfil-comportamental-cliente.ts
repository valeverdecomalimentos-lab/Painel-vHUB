type ItemPerfil = Readonly<{
  produtoId: number | null;
  nomeProduto: string | null;
  quantidade: number | null;
  valorTotal?: number | null;
}>;
type CompraPerfil = Readonly<{
  fechadoEm: string | null;
  id: number;
  valorTotal: number | null;
  itens: readonly ItemPerfil[];
}>;
type ProdutoPerfil = Readonly<{
  id: number;
  nome: string;
  categoria: string | null;
  ativo: boolean;
  precoVenda: number | null;
  estoqueAtual: number | null;
}>;
type AfinidadeProdutoCliente = Readonly<{
  itensComValor: number;
  produtoId: number;
  nome: string;
  categoria: string | null;
  quantidade: number;
  compras: number;
  totalCentavos: number;
  ultimaCompraEm: string;
  disponivel: boolean;
}>;
export type PerfilComportamentalCliente = Readonly<{
  versaoRegra: 'perfil-v1';
  calculadoEm: string;
  comprasValidas: number;
  comprasComValor: number;
  totalCentavos: number;
  ticketMedioCentavos: number | null;
  primeiraCompraEm: string | null;
  ultimaCompraEm: string | null;
  diasSemComprar: number | null;
  intervaloMedioDias: number | null;
  intervaloMedianoDias: number | null;
  intervalosObservados: number;
  diasPreferidos: readonly Readonly<{ dia: number; compras: number }>[];
  horariosPreferidos: readonly Readonly<{ faixa: string; compras: number }>[];
  produtos: readonly AfinidadeProdutoCliente[];
  categorias: readonly Readonly<{ nome: string; compras: number; totalCentavos: number }>[];
  acompanhamento: 'sem_historico' | 'amostra_insuficiente' | 'no_ritmo' | 'acompanhar';
}>;
const DIA_MS = 86_400_000;
export function analisarComportamentoCliente(
  entrada: Readonly<{
    compras: readonly CompraPerfil[];
    produtos: readonly ProdutoPerfil[];
    agoraMs: number;
  }>,
): PerfilComportamentalCliente {
  const compras = comprasValidas(entrada.compras, entrada.agoraMs);
  const instantes = compras.map((c) => instanteCompra(c.fechadoEm));
  const intervalos = instantes.slice(1).map((v, i) => (v - (instantes[i] ?? v)) / DIA_MS);
  const mediana = calcularMediana(intervalos);
  const ultima = compras.at(-1)?.fechadoEm ?? null;
  const dias = ultima === null ? null : (entrada.agoraMs - instanteCompra(ultima)) / DIA_MS;
  const valores = compras.flatMap((c) => (valorValido(c.valorTotal) ? [c.valorTotal] : []));
  const total = valores.reduce((soma, v) => soma + Math.round(v * 100), 0);
  return {
    versaoRegra: 'perfil-v1',
    calculadoEm: new Date(entrada.agoraMs).toISOString(),
    comprasValidas: compras.length,
    comprasComValor: valores.length,
    totalCentavos: total,
    ticketMedioCentavos: valores.length ? Math.round(total / valores.length) : null,
    primeiraCompraEm: compras[0]?.fechadoEm ?? null,
    ultimaCompraEm: ultima,
    diasSemComprar: dias === null ? null : Math.floor(dias),
    intervaloMedioDias: intervalos.length
      ? intervalos.reduce((s, v) => s + v, 0) / intervalos.length
      : null,
    intervaloMedianoDias: mediana,
    intervalosObservados: intervalos.length,
    ...calcularHorarios(compras),
    produtos: calcularAfinidades(compras, entrada.produtos),
    categorias: calcularCategorias(compras, entrada.produtos),
    acompanhamento: situacao(compras.length, dias, mediana),
  };
}
function instanteCompra(valor: string | null): number {
  if (!valor) return Number.NaN;
  const texto = valor.replace(' ', 'T');
  return Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/.test(texto) ? texto : `${texto}-03:00`);
}
function comprasValidas(compras: readonly CompraPerfil[], agora: number) {
  const unicas = new Map(compras.map((c) => [c.id, c]));
  return [...unicas.values()]
    .filter(
      (c) => Number.isFinite(instanteCompra(c.fechadoEm)) && instanteCompra(c.fechadoEm) <= agora,
    )
    .sort((a, b) => instanteCompra(a.fechadoEm) - instanteCompra(b.fechadoEm));
}
function valorValido(valor: number | null | undefined): valor is number {
  return typeof valor === 'number' && Number.isFinite(valor) && valor >= 0;
}
function calcularMediana(valores: readonly number[]): number | null {
  if (!valores.length) return null;
  const ordenados = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ordenados.length / 2);
  return ordenados.length % 2
    ? (ordenados[meio] ?? null)
    : ((ordenados[meio - 1] ?? 0) + (ordenados[meio] ?? 0)) / 2;
}
function situacao(total: number, dias: number | null, mediana: number | null) {
  if (!total) return 'sem_historico';
  if (total < 3) return 'amostra_insuficiente';
  return mediana !== null && mediana > 0 && dias !== null && dias > mediana * 1.5
    ? 'acompanhar'
    : 'no_ritmo';
}
function calcularAfinidades(compras: readonly CompraPerfil[], catalogo: readonly ProdutoPerfil[]) {
  const produtos = new Map(catalogo.map((p) => [p.id, p]));
  const afinidades = new Map<number, AfinidadeProdutoCliente>();
  for (const compra of compras) {
    const vistos = new Set<number>();
    for (const item of compra.itens) {
      if (item.produtoId === null || !item.quantidade || item.quantidade < 0) continue;
      afinidades.set(
        item.produtoId,
        acumularAfinidade({
          item,
          compra,
          produto: produtos.get(item.produtoId),
          anterior: afinidades.get(item.produtoId),
          primeira: !vistos.has(item.produtoId),
        }),
      );
      vistos.add(item.produtoId);
    }
  }
  return [...afinidades.values()]
    .sort(
      (a, b) =>
        b.compras - a.compras ||
        b.quantidade - a.quantidade ||
        a.nome.localeCompare(b.nome, 'pt-BR'),
    )
    .slice(0, 12);
}
function acumularAfinidade(
  e: Readonly<{
    item: ItemPerfil;
    compra: CompraPerfil;
    produto: ProdutoPerfil | undefined;
    anterior: AfinidadeProdutoCliente | undefined;
    primeira: boolean;
  }>,
): AfinidadeProdutoCliente {
  const { item, produto, anterior } = e;
  const base = anterior ?? { quantidade: 0, compras: 0, totalCentavos: 0, itensComValor: 0 };
  return {
    produtoId: item.produtoId ?? 0,
    nome: produto?.nome ?? item.nomeProduto ?? 'Produto removido',
    categoria: produto?.categoria ?? null,
    quantidade: base.quantidade + (item.quantidade ?? 0),
    compras: base.compras + Number(e.primeira),
    itensComValor: base.itensComValor + Number(valorValido(item.valorTotal)),
    totalCentavos:
      base.totalCentavos + (valorValido(item.valorTotal) ? Math.round(item.valorTotal * 100) : 0),
    ultimaCompraEm: e.compra.fechadoEm ?? '',
    disponivel: produtoDisponivel(produto),
  };
}
function produtoDisponivel(p: ProdutoPerfil | undefined): boolean {
  return !!p?.ativo && (p.precoVenda ?? 0) > 0 && (p.estoqueAtual ?? 0) > 0;
}
function calcularCategorias(compras: readonly CompraPerfil[], catalogo: readonly ProdutoPerfil[]) {
  const produtos = new Map(catalogo.map((p) => [p.id, p.categoria ?? 'Sem categoria']));
  const categorias = new Map<string, { nome: string; compras: number; totalCentavos: number }>();
  for (const compra of compras) {
    const vistas = new Set<string>();
    for (const item of compra.itens) {
      if (!item.quantidade || item.quantidade < 0) continue;
      const nome = produtos.get(item.produtoId ?? -1) ?? 'Sem categoria';
      const atual = categorias.get(nome) ?? { nome, compras: 0, totalCentavos: 0 };
      atual.compras += Number(!vistas.has(nome));
      atual.totalCentavos += valorValido(item.valorTotal) ? Math.round(item.valorTotal * 100) : 0;
      categorias.set(nome, atual);
      vistas.add(nome);
    }
  }
  return [...categorias.values()].sort((a, b) => b.compras - a.compras).slice(0, 5);
}
function calcularHorarios(compras: readonly CompraPerfil[]) {
  const dias = new Map<number, number>();
  const horarios = new Map<string, number>();
  const formato = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'short',
    hour: 'numeric',
    hourCycle: 'h23',
  });
  for (const compra of compras) {
    const partes = formato.formatToParts(instanteCompra(compra.fechadoEm));
    const dia = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(
      partes.find((p) => p.type === 'weekday')?.value ?? '',
    );
    const hora = Number(partes.find((p) => p.type === 'hour')?.value);
    const faixa = ['00–05h', '06–11h', '12–17h', '18–23h'][Math.floor(hora / 6)] ?? 'Sem horário';
    dias.set(dia, (dias.get(dia) ?? 0) + 1);
    horarios.set(faixa, (horarios.get(faixa) ?? 0) + 1);
  }
  return {
    diasPreferidos: [...dias]
      .map(([dia, total]) => ({ dia, compras: total }))
      .sort((a, b) => b.compras - a.compras),
    horariosPreferidos: [...horarios]
      .map(([faixa, total]) => ({ faixa, compras: total }))
      .sort((a, b) => b.compras - a.compras),
  };
}
