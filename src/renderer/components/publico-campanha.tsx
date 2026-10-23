import { useMemo, useState } from 'react';
import type { PublicoCampanha } from '@contracts/campanhas';
export function PublicoDaCampanha({
  contatos,
  selecionados,
  alterar,
}: Readonly<{
  contatos: readonly PublicoCampanha[];
  selecionados: readonly number[];
  alterar: (ids: number[]) => void;
}>): React.JSX.Element {
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(0);
  const filtrados = useMemo(
    () =>
      contatos.filter((c) =>
        `${c.nome} ${String(c.clienteId)} ${c.telefoneMascarado}`
          .toLocaleLowerCase('pt-BR')
          .includes(busca.toLocaleLowerCase('pt-BR')),
      ),
    [busca, contatos],
  );
  const disponiveis = filtrados.filter((c) => c.bloqueio === null).map((c) => c.clienteId);
  return (
    <section className="bloco-perfil space-y-3" aria-label="Destinatários da campanha">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">2. Escolha quem vai receber</h3>
        <span className="selo-operacional">{selecionados.length} selecionados</span>
      </div>
      <FiltroPublico
        busca={busca}
        setBusca={(valor) => {
          setBusca(valor);
          setPagina(0);
        }}
        disponiveis={disponiveis}
        selecionados={selecionados}
        alterar={alterar}
      />
      <p className="text-xs text-muted-foreground">
        Pedidos de saída, cadastros duplicados e atendimentos humanos ficam fora da seleção.
      </p>
      <ul
        className="max-h-80 overflow-y-auto divide-y rounded-lg border"
        aria-label="Clientes da campanha"
      >
        {filtrados.slice(pagina * 50, (pagina + 1) * 50).map((c) => (
          <DestinatarioCampanha
            key={c.clienteId}
            contato={c}
            selecionados={selecionados}
            alterar={alterar}
          />
        ))}
      </ul>
      <PaginacaoPublico pagina={pagina} total={filtrados.length} setPagina={setPagina} />
    </section>
  );
}

function DestinatarioCampanha({
  contato: c,
  selecionados,
  alterar,
}: Readonly<{
  contato: PublicoCampanha;
  selecionados: readonly number[];
  alterar: (ids: number[]) => void;
}>): React.JSX.Element {
  return (
    <li className="p-3">
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          disabled={c.bloqueio !== null && !selecionados.includes(c.clienteId)}
          checked={selecionados.includes(c.clienteId)}
          onChange={(e) => {
            alterar(
              e.target.checked
                ? [...selecionados, c.clienteId]
                : selecionados.filter((id) => id !== c.clienteId),
            );
          }}
        />
        <span className="min-w-0 break-words">
          <strong>{c.nome}</strong> · #{c.clienteId} · {c.telefoneMascarado}
          {c.bloqueio ? (
            <span className="block text-xs text-muted-foreground">{c.bloqueio}</span>
          ) : null}
        </span>
      </label>
    </li>
  );
}

function PaginacaoPublico({
  pagina,
  total,
  setPagina,
}: Readonly<{ pagina: number; total: number; setPagina: (v: number) => void }>): React.JSX.Element {
  return (
    <div className="flex items-center gap-3 text-sm">
      <button
        type="button"
        className="botao-secundario"
        disabled={pagina === 0}
        onClick={() => {
          setPagina(pagina - 1);
        }}
      >
        Anterior
      </button>
      <span>
        {total} clientes · página {pagina + 1}
      </span>
      <button
        type="button"
        className="botao-secundario"
        disabled={(pagina + 1) * 50 >= total}
        onClick={() => {
          setPagina(pagina + 1);
        }}
      >
        Próxima
      </button>
    </div>
  );
}

function FiltroPublico({
  busca,
  setBusca,
  disponiveis,
  selecionados,
  alterar,
}: Readonly<{
  busca: string;
  setBusca: (v: string) => void;
  disponiveis: readonly number[];
  selecionados: readonly number[];
  alterar: (v: number[]) => void;
}>): React.JSX.Element {
  return (
    <>
      <label className="block text-sm">
        Buscar nome, cadastro ou final do celular
        <input
          className="mt-1 w-full rounded-md border bg-background p-2"
          type="search"
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value);
          }}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="botao-secundario"
          onClick={() => {
            alterar([...new Set([...selecionados, ...disponiveis])]);
          }}
        >
          Selecionar disponíveis{busca ? ' da busca' : ''} ({disponiveis.length})
        </button>
        <button
          type="button"
          className="botao-secundario"
          onClick={() => {
            alterar([]);
          }}
        >
          Limpar seleção
        </button>
      </div>
    </>
  );
}
