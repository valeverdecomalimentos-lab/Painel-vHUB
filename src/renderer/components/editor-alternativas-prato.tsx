type Props = Readonly<{
  titulo: string;
  valor: readonly string[];
  alterar: (v: readonly string[]) => void;
}>;
export function EditorAlternativasPrato({ titulo, valor, alterar }: Props): React.JSX.Element {
  const agrupadas = valor.some((v) => /\s+(?:ou|e)\s+|[,;]/i.test(v));
  return (
    <fieldset className="space-y-2" aria-label={titulo}>
      <legend className="text-sm font-medium">{titulo}</legend>
      <p className="text-xs text-muted-foreground">
        Cada campo é uma alternativa numerada. Não junte batata e aipim no mesmo campo.
      </p>
      {valor.map((opcao, indice) => (
        <div key={indice} className="flex items-center gap-2">
          <label className="campo-formulario flex-1">
            Opção {indice + 1}
            <input
              aria-label={`${titulo} — opção ${String(indice + 1)}`}
              className="entrada-formulario"
              value={opcao}
              maxLength={80}
              onChange={(e) => {
                alterar(valor.map((v, n) => (n === indice ? e.target.value : v)));
              }}
            />
          </label>
          <button
            type="button"
            className="botao-secundario"
            aria-label={`Remover ${titulo} — opção ${String(indice + 1)}`}
            onClick={() => {
              alterar(valor.filter((_v, n) => n !== indice));
            }}
          >
            Remover
          </button>
        </div>
      ))}
      <button
        type="button"
        className="botao-secundario"
        disabled={valor.length >= 10}
        onClick={() => {
          alterar([...valor, '']);
        }}
      >
        Adicionar alternativa em {titulo}
      </button>
      {agrupadas ? <SeparacaoAlternativas titulo={titulo} valor={valor} alterar={alterar} /> : null}
    </fieldset>
  );
}
function SeparacaoAlternativas({ titulo, valor, alterar }: Props): React.JSX.Element {
  return (
    <div className="rounded border border-border p-2 text-xs">
      <p>
        Há nomes que podem conter alternativas juntas. Separe e confira os campos antes de publicar;
        pratos compostos podem manter o nome completo.
      </p>
      <button
        type="button"
        className="botao-secundario mt-2"
        onClick={() => {
          alterar(
            valor.flatMap((v) =>
              v
                .split(/\s+(?:ou|e)\s+|[,;]/i)
                .map((o) => o.trim())
                .filter(Boolean),
            ),
          );
        }}
      >
        Separar alternativas agrupadas em {titulo}
      </button>
    </div>
  );
}
