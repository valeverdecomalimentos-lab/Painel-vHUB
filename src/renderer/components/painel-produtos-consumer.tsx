import { useEffect, useMemo, useState } from 'react';
import type { ListaProjetadaConsumer, ProdutoConsumer } from '@contracts/operacoes-integracoes';

export function PainelProdutosConsumer(): React.JSX.Element {
  const [lista, setLista] = useState<ListaProjetadaConsumer<ProdutoConsumer> | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState('');
  useEffect(() => {
    void carregarProdutos(setLista, setErro);
  }, []);
  const produtos = useMemo(() => filtrarProdutos(lista?.registros ?? [], filtro), [lista, filtro]);
  return (
    <section className="w-full max-w-6xl space-y-5">
      <Cabecalho lista={lista} />
      {erro === null ? null : (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
      <label className="block max-w-md text-sm font-medium" htmlFor="busca-produto-consumer">
        Localizar produto
        <input
          className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2 font-normal"
          id="busca-produto-consumer"
          onChange={(evento) => {
            setFiltro(evento.target.value);
          }}
          placeholder="Produto ou categoria"
          type="search"
          value={filtro}
        />
      </label>
      <TabelaProdutos lista={lista} produtos={produtos} />
    </section>
  );
}

function Cabecalho({
  lista,
}: Readonly<{ lista: ListaProjetadaConsumer<ProdutoConsumer> | null }>): React.JSX.Element {
  const texto =
    lista === null
      ? 'Consultando a projeção local...'
      : lista.snapshot === null
        ? 'Nenhum snapshot Consumer foi importado nesta loja.'
        : `${String(lista.registros.length)} produtos · backup de ${lista.snapshot.backupEm ? formatarData(lista.snapshot.backupEm) : 'data não informada'} · importado em ${formatarData(lista.snapshot.importadoEm)} · checksum ${lista.snapshot.checksumAbreviado}…`;
  return (
    <div className="cabecalho-operacional">
      <h2 className="text-xl font-semibold">Produtos e estoque</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Preço e estoque do último backup importado; não são consultas ao vivo. O código de cadastro
        abaixo precisa ser conferido com o externalCode da exportação do cardápio antes de publicar
        pedidos. No Consumer: APPS → Pedidos Online → Exportar Cardápio.
      </p>
      <p className="mt-3 text-xs text-muted-foreground">{texto}</p>
    </div>
  );
}

function TabelaProdutos({
  lista,
  produtos,
}: Readonly<{
  lista: ListaProjetadaConsumer<ProdutoConsumer> | null;
  produtos: readonly ProdutoConsumer[];
}>): React.JSX.Element {
  if (lista === null)
    return (
      <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
        Carregando produtos projetados...
      </p>
    );
  if (produtos.length === 0)
    return (
      <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
        Nenhum produto no snapshot atual.
      </p>
    );
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="tabela-operacional w-full text-left text-sm">
        <thead className="border-b border-border">
          <tr>
            <th className="p-3">Produto</th>
            <th className="p-3">Categoria</th>
            <th className="p-3">Preço no backup</th>
            <th className="p-3">Estoque no backup</th>
            <th className="p-3">Situação</th>
          </tr>
        </thead>
        <tbody>
          {produtos.map((produto) => (
            <tr className="border-b border-border last:border-0" key={produto.id}>
              <td className="p-3 font-medium">
                {produto.nome}
                <span className="ml-2 text-xs">Código de cadastro #{produto.id}</span>
              </td>
              <td className="p-3">{produto.categoria ?? 'Sem categoria'}</td>
              <td className="p-3">{formatarMoeda(produto.precoVenda)}</td>
              <td className="p-3">{produto.estoqueAtual ?? 'Não informado'}</td>
              <td className="p-3">{produto.ativo ? 'Ativo' : 'Descontinuado'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function carregarProdutos(
  definir: (lista: ListaProjetadaConsumer<ProdutoConsumer>) => void,
  definirErro: (erro: string | null) => void,
): Promise<void> {
  try {
    const resultado = await window.painel.consumer.listarProdutos();
    if (resultado.ok) definir(resultado.valor);
    else definirErro(resultado.erro.mensagem);
  } catch {
    definirErro('Não foi possível ler os produtos projetados.');
  }
}
function filtrarProdutos(
  produtos: readonly ProdutoConsumer[],
  filtro: string,
): readonly ProdutoConsumer[] {
  const busca = filtro.trim().toLocaleLowerCase('pt-BR');
  return busca === ''
    ? produtos
    : produtos.filter((produto) =>
        `${produto.nome} ${produto.categoria ?? ''}`.toLocaleLowerCase('pt-BR').includes(busca),
      );
}
function formatarMoeda(valor: number | null): string {
  return valor === null
    ? 'Não informado'
    : new Intl.NumberFormat('pt-BR', { currency: 'BRL', style: 'currency' }).format(valor);
}
function formatarData(valor: string): string {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
    new Date(valor),
  );
}
