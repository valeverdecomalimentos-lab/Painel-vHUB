import { useState } from 'react';

const sections = [
  { id: 'visao-geral', label: 'Visão geral' },
  { id: 'atendimento', label: 'Atendimento' },
  { id: 'campanhas', label: 'Campanhas' },
  { id: 'cardapio', label: 'Cardápio' },
  { id: 'cobrancas', label: 'Cobranças' },
  { id: 'configuracoes', label: 'Configurações' },
] as const;

type SectionId = (typeof sections)[number]['id'];
type PainelShellProps = Readonly<{ version: string | null }>;
type NavigationProps = Readonly<{
  activeSection: SectionId;
  onSelect: (section: SectionId) => void;
}>;

export function PainelShell({ version }: PainelShellProps): React.JSX.Element {
  const [activeSection, setActiveSection] = useState<SectionId>('visao-geral');
  const activeLabel =
    sections.find((section) => section.id === activeSection)?.label ?? 'Visão geral';

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto grid min-h-screen max-w-7xl lg:grid-cols-[15rem_1fr]">
        <Navigation activeSection={activeSection} onSelect={setActiveSection} />
        <section className="flex min-w-0 flex-col">
          <header className="flex items-center justify-between border-b border-border px-6 py-5">
            <div>
              <p className="text-sm text-muted-foreground">vHUB</p>
              <h1 className="text-2xl font-semibold tracking-tight">{activeLabel}</h1>
            </div>
            <span className="text-xs text-muted-foreground">Versão {version ?? 'carregando'}</span>
          </header>
          <div className="flex flex-1 items-center justify-center p-6">
            <PreparationCard />
          </div>
        </section>
      </div>
    </main>
  );
}

function Navigation({ activeSection, onSelect }: NavigationProps): React.JSX.Element {
  return (
    <aside className="border-b border-border bg-card lg:border-r lg:border-b-0">
      <div className="flex items-center gap-3 px-5 py-5">
        <span
          aria-hidden="true"
          className="flex size-9 items-center justify-center rounded-lg bg-primary text-lg font-bold text-primary-foreground"
        >
          v
        </span>
        <div>
          <p className="font-semibold tracking-tight">vHUB</p>
          <p className="text-xs text-muted-foreground">Painel operacional</p>
        </div>
      </div>
      <nav
        aria-label="Navegação principal"
        className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col"
      >
        {sections.map((section) => (
          <NavigationButton
            active={section.id === activeSection}
            key={section.id}
            label={section.label}
            onSelect={() => {
              onSelect(section.id);
            }}
          />
        ))}
      </nav>
    </aside>
  );
}

type NavigationButtonProps = Readonly<{ active: boolean; label: string; onSelect: () => void }>;

function NavigationButton({ active, label, onSelect }: NavigationButtonProps): React.JSX.Element {
  return (
    <button
      aria-current={active ? 'page' : undefined}
      className={
        active
          ? 'rounded-md bg-primary px-3 py-2 text-left text-sm font-medium text-primary-foreground'
          : 'rounded-md px-3 py-2 text-left text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground'
      }
      onClick={onSelect}
      type="button"
    >
      {label}
    </button>
  );
}

function PreparationCard(): React.JSX.Element {
  return (
    <section
      aria-labelledby="estado-preparacao"
      className="w-full max-w-xl rounded-xl border border-border bg-card p-6 shadow-sm"
    >
      <p className="text-sm font-medium text-primary">Em preparação</p>
      <h2 className="mt-2 text-xl font-semibold tracking-tight" id="estado-preparacao">
        Esta área será habilitada por etapas
      </h2>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        O painel já possui uma base segura. Dados, integrações e automações serão ativados somente
        após a validação de cada regra operacional.
      </p>
    </section>
  );
}
