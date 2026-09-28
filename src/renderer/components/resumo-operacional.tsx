type ResumoOperacionalProps = Readonly<{
  classeDestaque: string;
  nomeLoja: string;
  version: string | null;
}>;

const regrasOperacionais = [
  'Somente uma loja pode operar por vez nesta instalação.',
  'A loja ativa permanece visível durante toda a operação.',
  'Dados, filas e sessões não podem continuar no contexto de outra loja.',
] as const;

export function ResumoOperacional({
  classeDestaque,
  nomeLoja,
  version,
}: ResumoOperacionalProps): React.JSX.Element {
  return (
    <section
      aria-labelledby="titulo-resumo-operacional"
      className="w-full max-w-3xl rounded-xl border border-border bg-card p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className={`inline-flex rounded-md px-2 py-1 text-sm font-medium ${classeDestaque}`}>
            Operação local
          </p>
          <h2 className="mt-3 text-xl font-semibold tracking-tight" id="titulo-resumo-operacional">
            Preparação operacional
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            O contexto real da loja ainda será conectado aos dados e às automações.
          </p>
        </div>
        <div className="rounded-lg border border-border bg-background px-4 py-3 text-right">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Pré-visualização local
          </p>
          <p className="mt-1 font-semibold">{nomeLoja}</p>
        </div>
      </div>

      <dl className="mt-6 grid gap-3 sm:grid-cols-3">
        <EstadoOperacional label="Shell" value="Disponível" />
        <EstadoOperacional label="Versão" value={version ?? 'Carregando'} />
        <EstadoOperacional label="Contexto da loja" value="Não conectado" />
      </dl>

      <div className="mt-6 rounded-lg bg-muted p-4">
        <h3 className="font-medium">Regras aprovadas para a operação</h3>
        <ul className="mt-3 grid gap-2 text-sm leading-6 text-foreground">
          {regrasOperacionais.map((regra) => (
            <li className="flex gap-2" key={regra}>
              <span aria-hidden="true">•</span>
              <span>{regra}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

type EstadoOperacionalProps = Readonly<{ label: string; value: string }>;

function EstadoOperacional({ label, value }: EstadoOperacionalProps): React.JSX.Element {
  return (
    <div className="rounded-lg border border-border bg-background p-4">
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-sm font-semibold">{value}</dd>
    </div>
  );
}
