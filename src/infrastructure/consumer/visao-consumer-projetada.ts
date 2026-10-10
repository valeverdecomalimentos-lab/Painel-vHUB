import type {
  ClienteConsumer,
  CompraClienteConsumer,
  ItemCompraClienteConsumer,
  ListaProjetadaConsumer,
  MovimentacaoContaClienteConsumer,
  PerfilClienteConsumer,
  ProdutoConsumer,
  ReferenciaSnapshotConsumer,
} from '@contracts/operacoes-integracoes';
import type { ProjecaoConsumerSqlite, SnapshotConsumerProjetado } from './projecao-consumer-sqlite';

type RegistroConsumer = Readonly<Record<string, boolean | number | string | null>>;

export class VisaoConsumerProjetada {
  constructor(private readonly projecao: ProjecaoConsumerSqlite) {}

  async obterPerfilPorTelefone(
    lojaId: string,
    telefone: string,
  ): Promise<PerfilClienteConsumer | undefined> {
    if (!/^\d{8,15}$/.test(telefone)) return undefined;
    const atual = await this.projecao.obterAtual(lojaId);
    if (!atual) return undefined;
    const clientes = (await this.projecao.listarRegistros(atual.id, 'contatos'))
      .map(converterCliente)
      .filter(clienteVisivel);
    const correspondencias = clientes.filter((c) =>
      [c.celular, c.telefonePrincipal ?? null, c.whatsappId].some(
        (v) => normalizarTelefone(v) === telefone,
      ),
    );
    if (correspondencias.length !== 1) return undefined;
    return this.obterPerfilNoSnapshot(atual, correspondencias[0]?.id ?? -1);
  }

  async listarClientes(lojaId: string): Promise<ListaProjetadaConsumer<ClienteConsumer>> {
    const atual = await this.projecao.obterAtual(lojaId);
    if (atual === undefined) return { registros: [], snapshot: null };
    const registros = await this.projecao.listarRegistros(atual.id, 'contatos');
    return {
      registros: registros.map(converterCliente).filter(clienteVisivel).sort(compararPorNome),
      snapshot: converterSnapshot(atual),
    };
  }

  async listarProdutos(lojaId: string): Promise<ListaProjetadaConsumer<ProdutoConsumer>> {
    const atual = await this.projecao.obterAtual(lojaId);
    if (atual === undefined) return { registros: [], snapshot: null };
    const [produtos, categorias] = await Promise.all([
      this.projecao.listarRegistros(atual.id, 'produtos'),
      this.projecao.listarRegistros(atual.id, 'categorias'),
    ]);
    const categoriasPorId = new Map(
      categorias.map((categoria) => [numero(categoria, 'id'), texto(categoria, 'descricao')]),
    );
    return {
      registros: produtos
        .map((produto) => converterProduto(produto, categoriasPorId))
        .filter(produtoVisivel)
        .sort(compararPorNome),
      snapshot: converterSnapshot(atual),
    };
  }

  async obterPerfilCliente(
    lojaId: string,
    clienteId: number,
  ): Promise<PerfilClienteConsumer | undefined> {
    const atual = await this.projecao.obterAtual(lojaId);
    if (atual === undefined) return undefined;
    return this.obterPerfilNoSnapshot(atual, clienteId);
  }

  private async obterPerfilNoSnapshot(
    atual: SnapshotConsumerProjetado,
    clienteId: number,
  ): Promise<PerfilClienteConsumer | undefined> {
    const [contatos, pedidos, itens, produtos, conta] = await Promise.all([
      this.projecao.listarRegistros(atual.id, 'contatos'),
      this.projecao.listarRegistros(atual.id, 'pedidos'),
      this.projecao.listarRegistros(atual.id, 'itensPedido'),
      this.projecao.listarRegistros(atual.id, 'produtos'),
      this.projecao.listarRegistros(atual.id, 'contaCorrente'),
    ]);
    const cliente = contatos
      .map(converterCliente)
      .find((contato) => contato.id === clienteId && clienteVisivel(contato));
    if (cliente === undefined) return undefined;
    const pedidosCliente = pedidos
      .filter(
        (pedido) =>
          numero(pedido, 'clienteId') === clienteId &&
          texto(pedido, 'excluidoEm') === null &&
          texto(pedido, 'fechadoEm') !== null,
      )
      .sort(compararPedidos)
      .slice(0, 10);
    const produtosPorId = new Map(
      produtos.map((produto) => [numero(produto, 'id'), texto(produto, 'nome')]),
    );
    const itensPorPedido = agruparItens(itens, produtosPorId);
    return {
      cliente,
      compras: pedidosCliente.map((pedido) => converterCompra(pedido, itensPorPedido)),
      movimentacoesConta: conta
        .filter((movimento) => numero(movimento, 'clienteId') === clienteId)
        .sort(compararPorData)
        .slice(0, 10)
        .map(converterMovimentacao),
      snapshot: converterSnapshot(atual),
    };
  }
}

function normalizarTelefone(valor: string | null): string | null {
  if (!valor || valor.includes('@lid') || !/^\+?[\d\s().-]+(?:@c\.us)?$/.test(valor)) return null;
  const digitos = valor.replace(/@c\.us$/, '').replace(/\D/g, '');
  if (/^\d{10,11}$/.test(digitos)) return `55${digitos}`;
  return /^\d{8,15}$/.test(digitos) ? digitos : null;
}

function converterSnapshot(snapshot: SnapshotConsumerProjetado): ReferenciaSnapshotConsumer {
  return {
    backupEm: snapshot.backupEmMs === null ? null : new Date(snapshot.backupEmMs).toISOString(),
    checksumAbreviado: snapshot.checksum.slice(0, 12),
    extraidoEm: new Date(snapshot.extraidoEmMs).toISOString(),
    id: snapshot.id,
    importadoEm: new Date(snapshot.importadoEmMs).toISOString(),
  };
}

function converterCliente(registro: RegistroConsumer): ClienteConsumer {
  return {
    ativo: texto(registro, 'excluidoEm') === null,
    celular: texto(registro, 'celular'),
    telefonePrincipal: texto(registro, 'telefonePrincipal'),
    telefoneRecados: texto(registro, 'telefoneRecados'),
    id: numeroObrigatorio(registro, 'id'),
    nome: texto(registro, 'nome') ?? 'Cliente sem nome',
    saldoAtualContaCorrente: numero(registro, 'saldoAtualContaCorrente'),
    whatsappId: texto(registro, 'whatsappId'),
  };
}

function converterProduto(
  registro: RegistroConsumer,
  categorias: ReadonlyMap<number | null, string | null>,
): ProdutoConsumer {
  const categoriaId = numero(registro, 'categoriaId');
  return {
    ativo: registro['descontinuado'] !== true,
    categoria: categorias.get(categoriaId) ?? null,
    categoriaId,
    estoqueAtual: numero(registro, 'estoqueAtual'),
    id: numeroObrigatorio(registro, 'id'),
    nome: texto(registro, 'nome') ?? 'Produto sem nome',
    precoVenda: numero(registro, 'precoVenda'),
  };
}

function clienteVisivel(cliente: ClienteConsumer): boolean {
  return cliente.ativo && !cliente.nome.toLocaleLowerCase('pt-BR').includes('excluido');
}

function produtoVisivel(produto: ProdutoConsumer): boolean {
  const nome = produto.nome.trim().toLocaleLowerCase('pt-BR');
  return produto.ativo && !['real', 'moeda', 'trx', 'trx1'].includes(nome);
}

function agruparItens(
  registros: readonly RegistroConsumer[],
  produtos: ReadonlyMap<number | null, string | null>,
) {
  const porPedido = new Map<number, ItemCompraClienteConsumer[]>();
  for (const registro of registros) {
    if (texto(registro, 'excluidoEm') !== null) continue;
    const pedidoId = numero(registro, 'pedidoId');
    if (pedidoId === null) continue;
    const produtoId = numero(registro, 'produtoId');
    const lista = porPedido.get(pedidoId) ?? [];
    lista.push({
      nomeProduto: texto(registro, 'nomeProduto') ?? produtos.get(produtoId) ?? null,
      produtoId,
      quantidade: numero(registro, 'quantidade'),
      valorUnitario: numero(registro, 'valorUnitario'),
      valorTotal: numero(registro, 'valorTotal'),
    });
    porPedido.set(pedidoId, lista);
  }
  return porPedido;
}

function converterCompra(
  registro: RegistroConsumer,
  itens: ReadonlyMap<number, readonly ItemCompraClienteConsumer[]>,
): CompraClienteConsumer {
  const id = numeroObrigatorio(registro, 'id');
  return {
    fechadoEm: texto(registro, 'fechadoEm'),
    id,
    itens: itens.get(id) ?? [],
    valorTotal: numero(registro, 'valorTotal'),
  };
}

function converterMovimentacao(registro: RegistroConsumer): MovimentacaoContaClienteConsumer {
  return {
    credito: numero(registro, 'credito'),
    debito: numero(registro, 'debito'),
    ocorridoEm: texto(registro, 'ocorridoEm'),
    pedidoId: numero(registro, 'pedidoId'),
    saldoFinal: numero(registro, 'saldoFinal'),
  };
}

function compararPorNome(a: Readonly<{ nome: string }>, b: Readonly<{ nome: string }>): number {
  return a.nome.localeCompare(b.nome, 'pt-BR');
}

function compararPedidos(a: RegistroConsumer, b: RegistroConsumer): number {
  return (texto(b, 'fechadoEm') ?? '').localeCompare(texto(a, 'fechadoEm') ?? '');
}

function compararPorData(a: RegistroConsumer, b: RegistroConsumer): number {
  return (texto(b, 'ocorridoEm') ?? '').localeCompare(texto(a, 'ocorridoEm') ?? '');
}

function texto(registro: RegistroConsumer, campo: string): string | null {
  const valor = registro[campo];
  return typeof valor === 'string' && valor.trim() !== '' ? valor : null;
}

function numero(registro: RegistroConsumer, campo: string): number | null {
  const valor = registro[campo];
  return typeof valor === 'number' && Number.isFinite(valor) ? valor : null;
}

function numeroObrigatorio(registro: RegistroConsumer, campo: string): number {
  const valor = numero(registro, campo);
  if (valor === null) throw new Error('Registro Consumer projetado sem identificador numérico.');
  return valor;
}
