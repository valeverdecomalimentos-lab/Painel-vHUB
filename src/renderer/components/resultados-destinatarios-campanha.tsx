import { useState } from 'react';
import type { ResumoCampanha } from '@contracts/campanhas';
export function ResultadosDestinatariosCampanha({
  resultados,
}: Readonly<{ resultados: ResumoCampanha['resultados'] }>): React.JSX.Element {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState('');
  const filtrados = aberto
    ? resultados.filter((i) =>
        `${i.nome} ${String(i.clienteId)} ${i.estado}`
          .toLocaleLowerCase('pt-BR')
          .includes(busca.toLocaleLowerCase('pt-BR')),
      )
    : [];
  return (
    <details
      className="rounded-lg border p-3 text-sm"
      onToggle={(e) => {
        setAberto(e.currentTarget.open);
      }}
    >
      <summary className="cursor-pointer font-medium">Ver destinatários e resultados</summary>
      {aberto ? (
        <div className="mt-3 space-y-2">
          <label className="block">
            Buscar cliente ou situação
            <input
              className="mt-1 w-full rounded-md border bg-background p-2"
              type="search"
              value={busca}
              onChange={(e) => {
                setBusca(e.target.value);
              }}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            {filtrados.length} encontrados. Exibindo até 100; refine a busca para conferir outros.
          </p>
          <ul className="max-h-64 divide-y overflow-y-auto">
            {filtrados.slice(0, 100).map((i) => (
              <li key={i.clienteId} className="py-2">
                <strong>{i.nome}</strong> · #{i.clienteId} · {i.telefoneMascarado}
                <span className="block">
                  {rotuloResultado(i.estado)}
                  {i.motivo ? ` · ${i.motivo}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </details>
  );
}
function rotuloResultado(estado: string): string {
  const rotulos: Readonly<Record<string, string>> = {
    pendente: 'Pendente',
    enviando: 'Em envio',
    aceito: 'Aceito pelo WhatsApp',
    falha: 'Falha',
    indeterminado: 'Conferir resultado indeterminado',
    bloqueado: 'Bloqueado',
    cancelado: 'Cancelado',
  };
  return rotulos[estado] ?? estado;
}
