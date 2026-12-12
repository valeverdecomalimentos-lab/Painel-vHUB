import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ClienteConsumer,
  ListaProjetadaConsumer,
  PerfilClienteConsumer,
} from '@contracts/operacoes-integracoes';
import { JanelaDetalhes } from './janela-detalhes';
import { ComportamentoCliente } from './comportamento-cliente';

export function PainelClientesConsumer(): React.JSX.Element {
  const dados = useClientesConsumer();
  const [filtro, setFiltro] = useState('');
  const [aberto, abrir] = useState(false);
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
      <p className="text-xs text-muted-foreground">
        Clientes com celular válido aparecem primeiro. Abra um perfil para ver os dados completos.
      </p>
      <div className="min-w-0">
        <ListaClientes
          clientes={clientes}
          carregando={dados.carregando}
          onSelecionar={(id) => {
            abrir(true);
            dados.selecionar(id);
          }}
          selecionadoId={dados.carregandoPerfil ? undefined : dados.perfil?.cliente.id}
        />
      </div>
      {aberto ? (
        <JanelaDetalhes
          titulo="Perfil completo do cliente"
          aoFechar={() => {
            abrir(false);
            dados.fechar();
          }}
        >
          {dados.erro ? <p role="alert">{dados.erro}</p> : null}
          <PerfilCliente carregando={dados.carregandoPerfil} perfil={dados.perfil} />
        </JanelaDetalhes>
      ) : null}
    </section>
  );
}

function CabecalhoClientes({
  lista,
}: Readonly<{ lista: ListaProjetadaConsumer<ClienteConsumer> | null }>): React.JSX.Element {
  return (
    <div className="cabecalho-operacional">
      <h2 className="text-xl font-semibold">Clientes projetados</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Perfil, histórico de compras e conta-corrente do último backup importado; não são consultas
        ao vivo ao Consumer.
      </p>
      <p className="mt-3 text-xs text-muted-foreground">{textoSnapshot(lista)}</p>
    </div>
  );
}

function ListaClientes({
  clientes,
  carregando,
  onSelecionar,
  selecionadoId,
}: Readonly<{
  carregando: boolean;
  clientes: readonly ClienteConsumer[];
  onSelecionar: (id: number) => void;
  selecionadoId: number | undefined;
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
    <ul className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="Lista de clientes">
      {clientes.map((cliente) => (
        <ItemCliente
          cliente={cliente}
          key={cliente.id}
          onSelecionar={onSelecionar}
          selecionado={cliente.id === selecionadoId}
        />
      ))}
    </ul>
  );
}

function ItemCliente({
  cliente,
  onSelecionar,
  selecionado,
}: Readonly<{
  cliente: ClienteConsumer;
  onSelecionar: (id: number) => void;
  selecionado: boolean;
}>): React.JSX.Element {
  return (
    <li className="cartao-cliente" data-selecionado={selecionado}>
      <div className="min-w-0">
        <p className="break-words text-base font-semibold">{cliente.nome}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {cliente.celular ?? cliente.telefonePrincipal ?? 'Sem telefone principal/celular'} ·{' '}
          {cliente.ativo ? 'Ativo' : 'Excluído no Consumer'}
        </p>
        <span className="mt-2 block text-xs font-medium">
          {celularValido(cliente) ? 'Celular válido' : 'Conferir contato'}
        </span>
        {selecionado ? <span className="selo-operacional mt-2">Perfil aberto</span> : null}
      </div>
      <button
        className="botao-secundario shrink-0"
        aria-pressed={selecionado}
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
      <aside className="cabecalho-operacional text-sm text-muted-foreground">
        Carregando perfil...
      </aside>
    );
  if (perfil === null)
    return (
      <aside className="cabecalho-operacional text-sm text-muted-foreground">
        Selecione um cliente para ver compras, produtos consumidos e conta-corrente.
      </aside>
    );
  return (
    <aside className="perfil-cliente" aria-label="Perfil do cliente">
      <div className="cabecalho-operacional min-w-0">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide">
          Identificação do cliente
        </p>
        <h2 className="break-words text-xl font-bold">{perfil.cliente.nome}</h2>
      </div>
      <div className="bloco-perfil">
        <h3 className="text-sm font-semibold">Contato e saldo registrado</h3>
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
        <p className="mt-2 text-sm">
          Endereço: {perfil.cliente.endereco ?? 'Não informado no cadastro'}
        </p>
        <p className="mt-1 text-sm">
          Cadastro #{perfil.cliente.id} · {perfil.cliente.ativo ? 'Ativo' : 'Excluído'} · Criado em{' '}
          {formatarData(perfil.cliente.criadoEm ?? null)}
        </p>
      </div>
      <ComportamentoCliente perfil={perfil.comportamento} snapshot={perfil.snapshot} />
      <Compras compras={perfil.compras} />
      <Movimentacoes movimentacoes={perfil.movimentacoesConta} />
    </aside>
  );
}

function Compras({
  compras,
}: Readonly<{ compras: PerfilClienteConsumer['compras'] }>): React.JSX.Element {
  return (
    <div className="bloco-perfil">
      <h3 className="text-sm font-semibold">Últimas compras</h3>
      {compras.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Nenhuma compra encontrada.</p>
      ) : (
        <ul className="mt-2 space-y-3 text-sm">
          {compras.map((compra) => (
            <li className="registro-perfil" key={compra.id}>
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
    <div className="bloco-perfil">
      <h3 className="text-sm font-semibold">Conta-corrente</h3>
      {movimentacoes.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Sem movimentações no snapshot.</p>
      ) : (
        <ul className="mt-2 space-y-2 text-sm">
          {movimentacoes.map((movimento, indice) => (
            <li
              className="registro-perfil"
              key={`${movimento.ocorridoEm ?? 'sem-data'}-${String(indice)}`}
            >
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
  const solicitacaoPerfil = useRef(0);
  useEffect(() => {
    void carregarLista(setLista, setErro, setCarregando);
    return () => {
      solicitacaoPerfil.current += 1;
    };
  }, []);
  function selecionar(id: number): void {
    const solicitacao = ++solicitacaoPerfil.current;
    setPerfil(null);
    void carregarPerfil(
      id,
      (perfil) => {
        if (solicitacao === solicitacaoPerfil.current) setPerfil(perfil);
      },
      (erro) => {
        if (solicitacao === solicitacaoPerfil.current) setErro(erro);
      },
      (carregando) => {
        if (solicitacao === solicitacaoPerfil.current) setCarregandoPerfil(carregando);
      },
    );
  }
  function fechar(): void {
    solicitacaoPerfil.current += 1;
    setPerfil(null);
    setCarregandoPerfil(false);
  }
  return { carregando, carregandoPerfil, erro, lista, perfil, selecionar, fechar };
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
  return [...clientes]
    .filter((cliente) =>
      `${cliente.nome} ${cliente.celular ?? ''} ${cliente.telefonePrincipal ?? ''} ${cliente.telefoneRecados ?? ''}`
        .toLocaleLowerCase('pt-BR')
        .includes(busca),
    )
    .sort(
      (a, b) =>
        Number(celularValido(b)) - Number(celularValido(a)) ||
        Number(b.ativo) - Number(a.ativo) ||
        a.nome.localeCompare(b.nome, 'pt-BR'),
    );
}
function celularValido(cliente: ClienteConsumer): boolean {
  const valor = cliente.celular ?? cliente.telefonePrincipal ?? '';
  if (!/^\+?[\d\s().-]+$/u.test(valor)) return false;
  const numero = valor.replace(/\D/gu, '').replace(/^55(?=\d{11}$)/u, '');
  return /^[1-9]\d9\d{8}$/u.test(numero) && !/^(\d)\1+$/u.test(numero);
}

function textoSnapshot(lista: ListaProjetadaConsumer<ClienteConsumer> | null): string {
  if (lista === null) return 'Consultando a projeção local...';
  if (lista.snapshot === null) return 'Nenhum snapshot Consumer foi importado nesta loja.';
  return `${String(lista.registros.length)} clientes · backup de ${lista.snapshot.backupEm ? formatarData(lista.snapshot.backupEm) : 'data não informada'} · importado em ${formatarData(lista.snapshot.importadoEm)} · checksum ${lista.snapshot.checksumAbreviado}…`;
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
