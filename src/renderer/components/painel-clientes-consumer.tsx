import { useEffect, useMemo, useState } from 'react';
import type {
  ClienteConsumer,
  ListaProjetadaConsumer,
  PerfilClienteConsumer,
} from '@contracts/operacoes-integracoes';

export function PainelClientesConsumer(): React.JSX.Element {
  const dados = useClientesConsumer();
  const [filtro, setFiltro] = useState('');
  const clientes = useMemo(
    () => filtrarClientes(dados.lista?.registros ?? [], filtro),
    [dados.lista, filtro],
  );
  return (
    <section className="w-full max-w-6xl space-y-5">
      <CabecalhoClientes lista={dados.lista} />
      {dados.erro === null ? null : (
        <p role="alert" className="text-sm text-destructive">
          {dados.erro}
        </p>
      )}
      <label className="block max-w-md text-sm font-medium" htmlFor="busca-cliente-consumer">
        Localizar cliente
        <input
          className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2 font-normal"
          id="busca-cliente-consumer"
          onChange={(evento) => {
            setFiltro(evento.target.value);
          }}
          placeholder="Nome ou celular"
          type="search"
          value={filtro}
        />
      </label>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <ListaClientes
          clientes={clientes}
          carregando={dados.carregando}
          onSelecionar={dados.selecionar}
        />
        <PerfilCliente carregando={dados.carregandoPerfil} perfil={dados.perfil} />
      </div>
    </section>
  );
}

function CabecalhoClientes({
  lista,
}: Readonly<{ lista: ListaProjetadaConsumer<ClienteConsumer> | null }>): React.JSX.Element {
  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <h2 className="text-xl font-semibold">Clientes projetados</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Perfil, histórico de compras e conta-corrente do último snapshot Consumer.
      </p>
      <p className="mt-3 text-xs text-muted-foreground">{textoSnapshot(lista)}</p>
    </div>
  );
}

function ListaClientes({
  clientes,
  carregando,
  onSelecionar,
}: Readonly<{
  carregando: boolean;
  clientes: readonly ClienteConsumer[];
  onSelecionar: (id: number) => void;
}>): React.JSX.Element {
  if (carregando)
    return (
      <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
        Carregando clientes projetados...
      </p>
    );
  if (clientes.length === 0)
    return (
      <p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
        Nenhum cliente no snapshot atual. Importe um snapshot Consumer para visualizar os dados.
      </p>
    );
  return (
    <ul className="divide-y divide-border rounded-xl border border-border bg-card">
      {clientes.map((cliente) => (
        <ItemCliente cliente={cliente} key={cliente.id} onSelecionar={onSelecionar} />
      ))}
    </ul>
  );
}

function ItemCliente({
  cliente,
  onSelecionar,
}: Readonly<{ cliente: ClienteConsumer; onSelecionar: (id: number) => void }>): React.JSX.Element {
  return (
    <li className="flex items-center justify-between gap-4 p-4">
      <div className="min-w-0">
        <p className="truncate font-medium">{cliente.nome}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {cliente.celular ?? cliente.telefonePrincipal ?? 'Sem telefone principal/celular'} ·{' '}
          {cliente.ativo ? 'Ativo' : 'Excluído no Consumer'}
        </p>
      </div>
      <button
        className="shrink-0 rounded-md border border-border px-3 py-2 text-sm hover:bg-accent"
        onClick={() => {
          onSelecionar(cliente.id);
        }}
        type="button"
      >
        Ver perfil
      </button>
    </li>
  );
}

function PerfilCliente({
  carregando,
  perfil,
}: Readonly<{ carregando: boolean; perfil: PerfilClienteConsumer | null }>): React.JSX.Element {
  if (carregando)
    return (
      <aside className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
        Carregando perfil...
      </aside>
    );
  if (perfil === null)
    return (
      <aside className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
        Selecione um cliente para ver compras, produtos consumidos e conta-corrente.
      </aside>
    );
  return (
    <aside className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div>
        <h2 className="text-lg font-semibold">{perfil.cliente.nome}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Saldo: {formatarMoeda(perfil.cliente.saldoAtualContaCorrente)}
        </p>
        <p className="mt-1 text-sm">Celular: {perfil.cliente.celular ?? 'Não informado'}</p>
        <p className="mt-1 text-sm">
          Telefone principal: {perfil.cliente.telefonePrincipal ?? 'Não informado'}
        </p>
        <p className="mt-1 text-sm">
          Recados: {perfil.cliente.telefoneRecados ?? 'Não informado'} (não autoriza consulta
          financeira)
        </p>
      </div>
      <Compras compras={perfil.compras} />
      <Movimentacoes movimentacoes={perfil.movimentacoesConta} />
    </aside>
  );
}

function Compras({
  compras,
}: Readonly<{ compras: PerfilClienteConsumer['compras'] }>): React.JSX.Element {
  return (
    <div>
      <h3 className="text-sm font-semibold">Últimas compras</h3>
      {compras.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Nenhuma compra encontrada.</p>
      ) : (
        <ul className="mt-2 space-y-3 text-sm">
          {compras.map((compra) => (
            <li key={compra.id}>
              <p>
                #{compra.id} · {formatarData(compra.fechadoEm)} · {formatarMoeda(compra.valorTotal)}
              </p>
              <p className="mt-1 text-muted-foreground">
                {compra.itens
                  .map(
                    (item) =>
                      `${String(item.quantidade ?? 0)}× ${item.nomeProduto ?? 'Produto removido'}`,
                  )
                  .join(', ') || 'Sem itens'}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Movimentacoes({
  movimentacoes,
}: Readonly<{ movimentacoes: PerfilClienteConsumer['movimentacoesConta'] }>): React.JSX.Element {
  return (
    <div>
      <h3 className="text-sm font-semibold">Conta-corrente</h3>
      {movimentacoes.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Sem movimentações no snapshot.</p>
      ) : (
        <ul className="mt-2 space-y-2 text-sm">
          {movimentacoes.map((movimento, indice) => (
            <li key={`${movimento.ocorridoEm ?? 'sem-data'}-${String(indice)}`}>
              {formatarData(movimento.ocorridoEm)} · saldo {formatarMoeda(movimento.saldoFinal)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function useClientesConsumer() {
  const [lista, setLista] = useState<ListaProjetadaConsumer<ClienteConsumer> | null>(null);
  const [perfil, setPerfil] = useState<PerfilClienteConsumer | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [carregandoPerfil, setCarregandoPerfil] = useState(false);
  useEffect(() => {
    void carregarLista(setLista, setErro, setCarregando);
  }, []);
  function selecionar(id: number): void {
    void carregarPerfil(id, setPerfil, setErro, setCarregandoPerfil);
  }
  return { carregando, carregandoPerfil, erro, lista, perfil, selecionar };
}

async function carregarLista(
  definir: (lista: ListaProjetadaConsumer<ClienteConsumer>) => void,
  definirErro: (erro: string | null) => void,
  definirCarregando: (valor: boolean) => void,
): Promise<void> {
  try {
    const resultado = await window.painel.consumer.listarClientes();
    if (resultado.ok) definir(resultado.valor);
    else definirErro(resultado.erro.mensagem);
  } catch {
    definirErro('Não foi possível ler os clientes projetados.');
  } finally {
    definirCarregando(false);
  }
}

async function carregarPerfil(
  id: number,
  definir: (perfil: PerfilClienteConsumer) => void,
  definirErro: (erro: string | null) => void,
  definirCarregando: (valor: boolean) => void,
): Promise<void> {
  definirCarregando(true);
  definirErro(null);
  try {
    const resultado = await window.painel.consumer.obterPerfilCliente(id);
    if (resultado.ok) definir(resultado.valor);
    else definirErro(resultado.erro.mensagem);
  } catch {
    definirErro('Não foi possível ler o perfil do cliente.');
  } finally {
    definirCarregando(false);
  }
}

function filtrarClientes(
  clientes: readonly ClienteConsumer[],
  filtro: string,
): readonly ClienteConsumer[] {
  const busca = filtro.trim().toLocaleLowerCase('pt-BR');
  return busca === ''
    ? clientes
    : clientes.filter((cliente) =>
        `${cliente.nome} ${cliente.celular ?? ''} ${cliente.telefonePrincipal ?? ''} ${cliente.telefoneRecados ?? ''}`
          .toLocaleLowerCase('pt-BR')
          .includes(busca),
      );
}

function textoSnapshot(lista: ListaProjetadaConsumer<ClienteConsumer> | null): string {
  if (lista === null) return 'Consultando a projeção local...';
  if (lista.snapshot === null) return 'Nenhum snapshot Consumer foi importado nesta loja.';
  return `${String(lista.registros.length)} clientes · importado em ${formatarData(lista.snapshot.importadoEm)} · checksum ${lista.snapshot.checksumAbreviado}…`;
}

function formatarMoeda(valor: number | null): string {
  return valor === null
    ? 'Não informado'
    : new Intl.NumberFormat('pt-BR', { currency: 'BRL', style: 'currency' }).format(valor);
}
function formatarData(valor: string | null): string {
  return valor === null
    ? 'Sem data'
    : new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
        new Date(valor),
      );
}
