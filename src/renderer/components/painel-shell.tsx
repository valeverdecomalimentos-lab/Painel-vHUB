import { useEffect, useRef, useState } from 'react';
import { obterPaletaDestaque, type PaletaDestaque } from './previsualizacao-identidade';
import { ResumoOperacional } from './resumo-operacional';
import { PainelAtendimento } from './painel-atendimento';
import { ConfiguracaoAtendimento } from './configuracao-atendimento';
import { PainelConsumer } from './painel-consumer';
import { PainelClientesConsumer } from './painel-clientes-consumer';
import { PainelConfiguracoes } from './painel-configuracoes';
import { PainelProdutosConsumer } from './painel-produtos-consumer';
import { AvisoValidadeConsumer } from './monitoramento-consumer';
import { ControleConversasAtendimento } from './controle-conversas-atendimento';

const sections = [
  {
    id: 'visao-geral',
    label: 'Visão geral',
    description: 'Acompanhe a preparação da operação da loja em um único lugar.',
    nextStep: 'A base visual, os testes e os quality gates já estão ativos.',
  },
  {
    id: 'atendimento',
    label: 'Atendimento',
    description: 'Atendimento personalizado e respostas rápidas serão habilitados por etapas.',
    nextStep: 'O fluxo só será conectado após a política de consentimento ser validada.',
  },
  {
    id: 'campanhas',
    label: 'Campanhas',
    description: 'Campanhas serão organizadas por objetivo, com controle antes de cada envio.',
    nextStep: 'Frequência, finalidades e comandos de saída ainda precisam de definição.',
  },
  {
    id: 'clientes',
    label: 'Clientes',
    description: 'Clientes e histórico do snapshot Consumer conciliado.',
    nextStep: 'Abra um perfil para conferir compras, itens e conta-corrente projetados.',
  },
  {
    id: 'produtos',
    label: 'Produtos',
    description: 'Catálogo, preço e estoque do snapshot Consumer conciliado.',
    nextStep: 'Os produtos projetados alimentarão atendimento, cardápio e campanhas.',
  },
  {
    id: 'cardapio',
    label: 'Cardápio',
    description: 'Produtos e cardápio serão consultados quando a fonte de dados estiver pronta.',
    nextStep: 'A integração seguirá snapshots autorizados do Consumer.',
  },
  {
    id: 'cobrancas',
    label: 'Cobranças',
    description: 'Informações de cobrança serão apresentadas para apoio à administração.',
    nextStep: 'Regras financeiras e automação permanecem bloqueadas até caracterização.',
  },
  {
    id: 'configuracoes',
    label: 'Configurações',
    description: 'A identidade visual e as preferências serão configuráveis pela loja.',
    nextStep: 'As chaves Gemini e OpenAI são protegidas localmente pelo perfil do Windows.',
  },
] as const;

type SectionId = (typeof sections)[number]['id'];
type PainelShellProps = Readonly<{ version: string | null }>;
type NavigationProps = Readonly<{
  activeSection: SectionId;
  classeDestaque: string;
  nomeLoja: string;
  onSelect: (section: SectionId) => void;
}>;

export function PainelShell({ version }: PainelShellProps): React.JSX.Element {
  const { erroConfiguracaoAtendimento, nomeLoja, setNomeLoja } = useIdentidadeAtendimento();
  const [paletaDestaque, setPaletaDestaque] = useState<PaletaDestaque>('padrao');
  const { activeSection, selecionarSecao, tituloSecao } = useSecaoAtiva();
  const activeScreen = obterTelaAtiva(activeSection);
  const { classeDestaque, nomeLojaExibido } = obterContextoVisual(nomeLoja, paletaDestaque);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AtalhoConteudo />
      <div className="mx-auto grid min-h-screen max-w-7xl lg:grid-cols-[15rem_1fr]">
        <Navigation
          activeSection={activeSection}
          classeDestaque={classeDestaque}
          nomeLoja={nomeLojaExibido}
          onSelect={selecionarSecao}
        />
        <main className="flex min-w-0 flex-col" id="conteudo-principal" tabIndex={-1}>
          <header
            aria-label="Cabeçalho do painel"
            className="flex items-center justify-between border-b border-border px-6 py-5"
          >
            <div>
              <p className="text-sm text-muted-foreground">{nomeLojaExibido}</p>
              <h1 className="text-2xl font-semibold tracking-tight" ref={tituloSecao} tabIndex={-1}>
                {activeScreen.label}
              </h1>
            </div>
            <span className="text-xs text-muted-foreground">Versão {version ?? 'carregando'}</span>
          </header>
          <AvisoValidadeConsumer />
          <ConteudoSecao
            activeScreen={activeScreen}
            classeDestaque={classeDestaque}
            erroConfiguracaoAtendimento={erroConfiguracaoAtendimento}
            nomeLoja={nomeLoja}
            nomeLojaExibido={nomeLojaExibido}
            paletaDestaque={paletaDestaque}
            setNomeLoja={setNomeLoja}
            setPaletaDestaque={setPaletaDestaque}
            version={version}
          />
          <Rodape />
        </main>
      </div>
    </div>
  );
}

type ConteudoSecaoProps = Readonly<{
  activeScreen: (typeof sections)[number];
  classeDestaque: string;
  erroConfiguracaoAtendimento: string | null;
  nomeLoja: string;
  nomeLojaExibido: string;
  paletaDestaque: PaletaDestaque;
  setNomeLoja: (nome: string) => void;
  setPaletaDestaque: (paleta: PaletaDestaque) => void;
  version: string | null;
}>;

function ConteudoSecao(props: ConteudoSecaoProps): React.JSX.Element {
  return (
    <div className="flex flex-1 items-start justify-center p-6">
      {renderizarSecao(props.activeScreen, props)}
    </div>
  );
}

function renderizarSecao(
  screen: (typeof sections)[number],
  props: ConteudoSecaoProps,
): React.JSX.Element {
  if (screen.id === 'visao-geral')
    return (
      <ResumoOperacional
        classeDestaque={props.classeDestaque}
        nomeLoja={props.nomeLojaExibido}
        version={props.version}
      />
    );
  if (screen.id === 'atendimento') return <SecoesAtendimento props={props} />;
  if (screen.id === 'clientes') return <PainelClientesConsumer />;
  if (screen.id === 'produtos') return <PainelProdutosConsumer />;
  if (screen.id === 'cardapio') return <PainelConsumer />;
  if (screen.id === 'configuracoes')
    return (
      <PainelConfiguracoes
        erroConfiguracaoAtendimento={props.erroConfiguracaoAtendimento}
        nomeLoja={props.nomeLoja}
        nomeLojaExibido={props.nomeLojaExibido}
        paletaDestaque={props.paletaDestaque}
        onChangeNomeLoja={props.setNomeLoja}
        onChangePaletaDestaque={props.setPaletaDestaque}
      />
    );
  return <PreparationCard classeDestaque={props.classeDestaque} screen={screen} />;
}

function SecoesAtendimento({ props }: Readonly<{ props: ConteudoSecaoProps }>): React.JSX.Element {
  const [secao, setSecao] = useState<'conexao' | 'menu' | 'conversas'>('conexao');
  return (
    <div className="w-full space-y-4">
      <nav aria-label="Seções do atendimento" className="flex flex-wrap gap-2">
        <button
          aria-pressed={secao === 'conexao'}
          className="rounded-md border border-input px-4 py-2 text-sm"
          onClick={() => {
            setSecao('conexao');
          }}
          type="button"
        >
          Conexão e teste
        </button>
        <button
          aria-pressed={secao === 'menu'}
          className="rounded-md border border-input px-4 py-2 text-sm"
          onClick={() => {
            setSecao('menu');
          }}
          type="button"
        >
          Menu e cardápio
        </button>
        <button
          aria-pressed={secao === 'conversas'}
          className="rounded-md border border-input px-4 py-2 text-sm"
          onClick={() => {
            setSecao('conversas');
          }}
          type="button"
        >
          Conversas e retomada
        </button>
      </nav>
      <div hidden={secao !== 'conexao'}>
        <PainelAtendimento />
      </div>
      <div hidden={secao !== 'menu'}>
        <ConfiguracaoAtendimento
          nomeLoja={props.nomeLoja}
          onChangeNomeLoja={props.setNomeLoja}
          erroCarregamento={props.erroConfiguracaoAtendimento}
        />
      </div>
      <div hidden={secao !== 'conversas'}>
        <ControleConversasAtendimento />
      </div>
    </div>
  );
}

function Rodape(): React.JSX.Element {
  return (
    <footer className="border-t border-border px-6 py-3 text-xs text-muted-foreground">
      vHUB · Plataforma operacional
    </footer>
  );
}

function useIdentidadeAtendimento() {
  const [nomeLoja, setNomeLoja] = useState('vHUB');
  const [erroConfiguracaoAtendimento, setErroConfiguracaoAtendimento] = useState<string | null>(
    null,
  );

  useEffect(() => {
    void window.painel.atendimento
      .configuracao()
      .then((resultado) => {
        if (resultado.ok && resultado.valor.nomeLoja !== null) {
          setNomeLoja(resultado.valor.nomeLoja);
        } else if (!resultado.ok) {
          setErroConfiguracaoAtendimento(resultado.erro.mensagem);
        }
      })
      .catch(() => {
        setErroConfiguracaoAtendimento('Não foi possível consultar a configuração do atendimento.');
      });
  }, []);

  return { erroConfiguracaoAtendimento, nomeLoja, setNomeLoja };
}

function useSecaoAtiva() {
  const [activeSection, setActiveSection] = useState<SectionId>('visao-geral');
  const deveFocarTitulo = useRef(false);
  const tituloSecao = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (!deveFocarTitulo.current) return;

    tituloSecao.current?.focus();
    deveFocarTitulo.current = false;
  }, [activeSection]);

  function selecionarSecao(section: SectionId): void {
    if (section === activeSection) return;

    deveFocarTitulo.current = true;
    setActiveSection(section);
  }

  return { activeSection, selecionarSecao, tituloSecao };
}

function obterTelaAtiva(section: SectionId): (typeof sections)[number] {
  return sections.find((item) => item.id === section) ?? sections[0];
}

function obterContextoVisual(nomeLoja: string, paletaDestaque: PaletaDestaque) {
  return {
    classeDestaque: obterPaletaDestaque(paletaDestaque).classeDestaque,
    nomeLojaExibido: nomeLoja.trim() || 'vHUB',
  };
}

function AtalhoConteudo(): React.JSX.Element {
  return (
    <a
      className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-10 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-lg focus:outline-none"
      href="#conteudo-principal"
    >
      Pular para o conteúdo principal
    </a>
  );
}

function Navigation({
  activeSection,
  classeDestaque,
  nomeLoja,
  onSelect,
}: NavigationProps): React.JSX.Element {
  return (
    <aside
      aria-label="Identidade da loja"
      className="border-b border-border bg-card lg:border-r lg:border-b-0"
    >
      <div className="flex items-center gap-3 px-5 py-5">
        <span
          aria-hidden="true"
          className="flex size-9 items-center justify-center rounded-lg bg-primary text-lg font-bold text-primary-foreground"
        >
          v
        </span>
        <div>
          <p className="font-semibold tracking-tight">{nomeLoja}</p>
          <p className="text-xs text-muted-foreground">Identidade configurável</p>
        </div>
      </div>
      <nav
        aria-label="Navegação principal"
        className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col"
      >
        {sections.map((section) => (
          <NavigationButton
            active={section.id === activeSection}
            classeDestaque={classeDestaque}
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

type NavigationButtonProps = Readonly<{
  active: boolean;
  classeDestaque: string;
  label: string;
  onSelect: () => void;
}>;

function NavigationButton({
  active,
  classeDestaque,
  label,
  onSelect,
}: NavigationButtonProps): React.JSX.Element {
  return (
    <button
      aria-current={active ? 'page' : undefined}
      className={
        active
          ? `rounded-md px-3 py-2 text-left text-sm font-medium ${classeDestaque}`
          : 'rounded-md px-3 py-2 text-left text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground'
      }
      onClick={onSelect}
      type="button"
    >
      {label}
    </button>
  );
}

type PreparationCardProps = Readonly<{
  classeDestaque: string;
  screen: (typeof sections)[number];
}>;

function PreparationCard({ classeDestaque, screen }: PreparationCardProps): React.JSX.Element {
  return (
    <section
      aria-labelledby="estado-preparacao"
      className="w-full max-w-xl rounded-xl border border-border bg-card p-6 shadow-sm"
    >
      <p className={`inline-flex w-fit rounded-md px-2 py-1 text-sm font-medium ${classeDestaque}`}>
        Em preparação
      </p>
      <h2 className="mt-2 text-xl font-semibold tracking-tight" id="estado-preparacao">
        Conteúdo em preparação
      </h2>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">{screen.description}</p>
      <p className="mt-4 rounded-md bg-muted px-3 py-2 text-sm text-foreground">
        {screen.nextStep}
      </p>
    </section>
  );
}
