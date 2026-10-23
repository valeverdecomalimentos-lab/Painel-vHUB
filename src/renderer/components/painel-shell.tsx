import { useEffect, useRef, useState } from 'react';
import { criarPerfilLoja, type EstadoPerfilLoja } from '@contracts/perfil-loja';
import { obterPaletaDestaque, type PaletaDestaque } from './previsualizacao-identidade';
import { ResumoOperacional } from './resumo-operacional';
import { PainelAtendimento } from './painel-atendimento';
import { ConfiguracaoAtendimento } from './configuracao-atendimento';
import { PainelClientesConsumer } from './painel-clientes-consumer';
import { PainelConfiguracoes } from './painel-configuracoes';
import { PainelProdutosConsumer } from './painel-produtos-consumer';
import { AvisoValidadeConsumer } from './monitoramento-consumer';
import { ControleConversasAtendimento } from './controle-conversas-atendimento';
import { NavegacaoPainel } from './navegacao-painel';
import { PedidosAtendimento } from './pedidos-atendimento';
import { PainelCampanhas } from './painel-campanhas';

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
    description: 'Publique os pratos do dia e suas opções para o atendimento.',
    nextStep: 'Edite pratos, acompanhamentos, guarnições e saladas antes de publicar.',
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

export function PainelShell({ version }: PainelShellProps): React.JSX.Element {
  const {
    erroConfiguracaoAtendimento,
    nomeLoja,
    setNomeLoja,
    loja,
    receberPerfil,
    carregada,
    receberNomeSalvo,
  } = useIdentidadeAtendimento();
  const paletaDestaque = loja.perfil.paleta;
  const { activeSection, selecionarSecao, tituloSecao } = useSecaoAtiva();
  const activeScreen = obterTelaAtiva(activeSection);
  const { classeDestaque, nomeLojaExibido } = obterContextoVisual(nomeLoja, paletaDestaque);

  return (
    <div className="min-h-screen bg-background text-foreground" data-paleta={paletaDestaque}>
      <AtalhoConteudo />
      <div className="mx-auto grid min-h-screen max-w-[100rem] grid-cols-1 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <NavegacaoPainel
          sections={sections}
          activeSection={activeSection}
          classeDestaque={classeDestaque}
          nomeLoja={nomeLojaExibido}
          logo={loja.logoPreviewDataUrl}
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
            setNomeLoja={setNomeLoja}
            loja={loja}
            receberPerfil={receberPerfil}
            carregada={carregada}
            receberNomeSalvo={receberNomeSalvo}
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
  setNomeLoja: (nome: string) => void;
  loja: EstadoPerfilLoja;
  receberPerfil: (estado: EstadoPerfilLoja) => void;
  carregada: boolean;
  receberNomeSalvo: (nome: string) => void;
  version: string | null;
}>;

function ConteudoSecao(props: ConteudoSecaoProps): React.JSX.Element {
  return (
    <div className="flex flex-1 items-start justify-center p-4 sm:p-6 lg:p-8">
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
  if (screen.id === 'campanhas') return <PainelCampanhas />;
  if (screen.id === 'produtos') return <PainelProdutosConsumer />;
  if (screen.id === 'cardapio')
    return props.carregada ? (
      <ConfiguracaoAtendimento
        area="cardapio"
        nomeLoja={props.nomeLoja}
        onChangeNomeLoja={props.setNomeLoja}
        loja={props.loja}
        onSalvo={props.receberNomeSalvo}
      />
    ) : (
      <p role="status">
        {props.erroConfiguracaoAtendimento ??
          'Carregando perfil da loja. Reabra o programa se a consulta falhar.'}
      </p>
    );
  if (screen.id === 'configuracoes')
    return props.carregada ? (
      <PainelConfiguracoes loja={props.loja} onSalvo={props.receberPerfil} />
    ) : (
      <p role="status">
        {props.erroConfiguracaoAtendimento ??
          'Carregando perfil da loja. Reabra o programa se a consulta falhar.'}
      </p>
    );
  return <PreparationCard classeDestaque={props.classeDestaque} screen={screen} />;
}

function SecoesAtendimento({ props }: Readonly<{ props: ConteudoSecaoProps }>): React.JSX.Element {
  const [secao, setSecao] = useState<'conexao' | 'menu' | 'conversas' | 'pedidos'>('conexao');
  return (
    <div className="w-full space-y-4">
      <nav aria-label="Seções do atendimento" className="flex flex-wrap gap-2">
        {(
          [
            ['conexao', 'Conexão e teste'],
            ['menu', 'Menu e cardápio'],
            ['pedidos', 'Pedidos e cozinha'],
            ['conversas', 'Conversas e retomada'],
          ] as const
        ).map(([id, titulo]) => (
          <button
            key={id}
            aria-pressed={secao === id}
            className="rounded-md border border-input px-4 py-2 text-sm"
            type="button"
            onClick={() => {
              setSecao(id);
            }}
          >
            {titulo}
          </button>
        ))}
      </nav>
      {secao === 'pedidos' ? <PedidosAtendimento /> : null}
      <div hidden={secao !== 'conexao'}>
        <PainelAtendimento />
      </div>
      <div hidden={secao !== 'menu'}>
        {props.carregada ? (
          <ConfiguracaoAtendimento
            nomeLoja={props.nomeLoja}
            onChangeNomeLoja={props.setNomeLoja}
            erroCarregamento={props.erroConfiguracaoAtendimento}
            onSalvo={props.receberNomeSalvo}
          />
        ) : (
          <p role="status">{props.erroConfiguracaoAtendimento ?? 'Carregando perfil da loja.'}</p>
        )}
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
  const [loja, setLoja] = useState<EstadoPerfilLoja>({
    perfil: criarPerfilLoja(),
    logoPreviewDataUrl: null,
  });
  const [carregada, setCarregada] = useState(false);
  const [erroConfiguracaoAtendimento, setErroConfiguracaoAtendimento] = useState<string | null>(
    null,
  );

  useEffect(() => {
    let ativa = true;
    void window.painel.loja
      .perfil()
      .then((resultado) => {
        if (!ativa) return;
        if (resultado.ok) {
          setLoja(resultado.valor);
          setNomeLoja(resultado.valor.perfil.nomeLoja);
          setCarregada(true);
        } else {
          setErroConfiguracaoAtendimento(resultado.erro.mensagem);
        }
      })
      .catch(() => {
        if (ativa) setErroConfiguracaoAtendimento('Não foi possível consultar o perfil da loja.');
      });
    return () => {
      ativa = false;
    };
  }, []);

  const receberPerfil = (estado: EstadoPerfilLoja): void => {
    setLoja(estado);
    setNomeLoja(estado.perfil.nomeLoja);
  };
  const receberNomeSalvo = (nome: string): void => {
    setNomeLoja(nome);
    setLoja((atual) => ({ ...atual, perfil: { ...atual.perfil, nomeLoja: nome } }));
  };
  return {
    erroConfiguracaoAtendimento,
    nomeLoja,
    setNomeLoja,
    loja,
    receberPerfil,
    carregada,
    receberNomeSalvo,
  };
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
