const paletasDestaque = [
  {
    id: 'padrao',
    label: 'Padrão vHUB',
    classeDestaque: 'bg-primary text-primary-foreground',
    classeAmostra: 'bg-slate-800',
  },
  {
    id: 'verde',
    label: 'Verde',
    classeDestaque: 'bg-emerald-700 text-white',
    classeAmostra: 'bg-emerald-700',
  },
  {
    id: 'azul',
    label: 'Azul',
    classeDestaque: 'bg-sky-700 text-white',
    classeAmostra: 'bg-sky-700',
  },
] as const;

export type PaletaDestaque = (typeof paletasDestaque)[number]['id'];

export function obterPaletaDestaque(paleta: PaletaDestaque): (typeof paletasDestaque)[number] {
  return paletasDestaque.find((opcao) => opcao.id === paleta) ?? paletasDestaque[0];
}

type PrevisualizacaoIdentidadeProps = Readonly<{
  nomeLoja: string;
  nomeLojaExibido: string;
  paletaDestaque: PaletaDestaque;
  onChangeNomeLoja: (nomeLoja: string) => void;
  onChangePaletaDestaque: (paleta: PaletaDestaque) => void;
}>;

export function PrevisualizacaoIdentidade({
  nomeLoja,
  nomeLojaExibido,
  paletaDestaque,
  onChangeNomeLoja,
  onChangePaletaDestaque,
}: PrevisualizacaoIdentidadeProps): React.JSX.Element {
  return (
    <section
      aria-labelledby="previsualizacao-identidade"
      className="w-full max-w-xl rounded-xl border border-border bg-card p-6 shadow-sm"
    >
      <p className="text-sm font-medium text-primary">Identidade da loja</p>
      <h2 className="mt-2 text-xl font-semibold tracking-tight" id="previsualizacao-identidade">
        Pré-visualização local
      </h2>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        Experimente o nome exibido no painel. Esta alteração não salva configurações.
      </p>
      <label className="mt-5 grid gap-2 text-sm font-medium" htmlFor="nome-loja">
        Nome de exibição
        <input
          className="rounded-md border border-input bg-background px-3 py-2 text-foreground"
          id="nome-loja"
          onChange={(event) => {
            onChangeNomeLoja(event.target.value);
          }}
          type="text"
          value={nomeLoja}
        />
      </label>
      <SeletorPaleta
        paletaDestaque={paletaDestaque}
        onChangePaletaDestaque={onChangePaletaDestaque}
      />
      <div className="mt-5 rounded-lg bg-muted p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Painel da loja
        </p>
        <p className="mt-1 text-lg font-semibold">{nomeLojaExibido}</p>
        <span
          aria-label={`Destaque ${obterPaletaDestaque(paletaDestaque).label}`}
          className={`mt-3 inline-flex rounded-md px-3 py-2 text-sm font-medium ${obterPaletaDestaque(paletaDestaque).classeDestaque}`}
        >
          Destaque do painel
        </span>
      </div>
    </section>
  );
}

type SeletorPaletaProps = Readonly<{
  paletaDestaque: PaletaDestaque;
  onChangePaletaDestaque: (paleta: PaletaDestaque) => void;
}>;

function SeletorPaleta({
  paletaDestaque,
  onChangePaletaDestaque,
}: SeletorPaletaProps): React.JSX.Element {
  return (
    <fieldset aria-describedby="aviso-paleta" className="mt-5 grid gap-3">
      <legend className="text-sm font-medium">Cor de destaque</legend>
      <p className="text-sm leading-6 text-muted-foreground" id="aviso-paleta">
        Escolha uma paleta pré-validada para a pré-visualização. O ícone e o rodapé vHUB não são
        alterados.
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        {paletasDestaque.map((opcao) => (
          <label className="cursor-pointer" key={opcao.id}>
            <input
              checked={paletaDestaque === opcao.id}
              className="peer sr-only"
              name="paleta-destaque"
              onChange={() => {
                onChangePaletaDestaque(opcao.id);
              }}
              type="radio"
              value={opcao.id}
            />
            <span className="flex items-center gap-2 rounded-md border border-input px-3 py-2 text-sm peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-checked:border-foreground peer-checked:bg-muted">
              <span aria-hidden="true" className={`size-4 rounded-full ${opcao.classeAmostra}`} />
              {opcao.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
