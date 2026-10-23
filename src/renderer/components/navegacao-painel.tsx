type Props<Id extends string> = Readonly<{
  activeSection: Id;
  classeDestaque: string;
  nomeLoja: string;
  logo: string | null;
  sections: readonly Readonly<{ id: Id; label: string }>[];
  onSelect: (section: Id) => void;
}>;
export function NavegacaoPainel<Id extends string>({
  activeSection,
  classeDestaque,
  nomeLoja,
  logo,
  sections,
  onSelect,
}: Props<Id>): React.JSX.Element {
  return (
    <aside
      aria-label="Identidade da loja"
      className="min-w-0 border-b border-border bg-card lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-r lg:border-b-0"
    >
      <div className="flex items-center gap-3 px-5 py-6">
        {logo ? (
          <img
            src={logo}
            alt="Logo da loja"
            className="size-11 rounded-xl border bg-white object-contain p-1"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-lg font-bold text-primary-foreground"
          >
            v
          </span>
        )}
        <div className="min-w-0">
          <p className="break-words font-semibold tracking-tight">{nomeLoja}</p>
          <p className="mt-1 text-xs text-muted-foreground">Seu painel de operação</p>
        </div>
      </div>
      <nav
        aria-label="Navegação principal"
        className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col"
      >
        {sections.map((section) => (
          <button
            key={section.id}
            aria-current={section.id === activeSection ? 'page' : undefined}
            className={
              section.id === activeSection
                ? `rounded-xl px-4 py-3 text-left text-sm font-medium shadow-sm ${classeDestaque}`
                : 'rounded-xl px-4 py-3 text-left text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground'
            }
            type="button"
            onClick={() => {
              onSelect(section.id);
            }}
          >
            {section.label}
          </button>
        ))}
      </nav>
      <NotaInstalacao />
    </aside>
  );
}
function NotaInstalacao(): React.JSX.Element {
  return (
    <div className="mx-5 mt-6 hidden border-t pt-4 text-xs leading-5 text-muted-foreground lg:block">
      Uma loja por instalação.
      <br />
      Configurações e catálogo sob seu controle.
    </div>
  );
}
