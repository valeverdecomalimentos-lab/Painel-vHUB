/* eslint-disable max-lines-per-function -- Estado da fonte Consumer permanece em um único fluxo de tela. */
import { useEffect, useState } from 'react';
import type {
  BackupDrive,
  DiagnosticoFirebird,
  RestauracaoConsumer,
  ResultadoOperacao,
  SnapshotConsumerDrive,
  SnapshotConsumerImportado,
  ValidacaoDownloadDrive,
} from '@contracts/operacoes-integracoes';
import { ConfiguracaoCredencialConsumer } from './configuracao-credencial-consumer';
import { ConfiguracaoParceiroConsumer } from './configuracao-parceiro-consumer';
import { MonitoramentoConsumer } from './monitoramento-consumer';

export function PainelConsumer(): React.JSX.Element {
  const operacao = useFonteConsumer();
  const [versaoFonte, definirVersaoFonte] = useState(0);
  return (
    <section className="w-full max-w-4xl rounded-xl border border-border bg-card p-6 shadow-sm">
      <h2 className="text-xl font-semibold">Fonte Consumer</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Produtos e cardápio serão consultados quando a fonte de dados estiver pronta.
      </p>
      <DiagnosticoFirebirdCard diagnostico={operacao.diagnostico} />
      <MonitoramentoConsumer key={versaoFonte} />
      <ConfiguracaoCredencialConsumer
        onSalvar={() => {
          definirVersaoFonte((versao) => versao + 1);
        }}
      />
      <ConfiguracaoParceiroConsumer />
      <details className="mt-6 rounded-lg border border-border p-4">
        <summary className="cursor-pointer font-medium">
          Ferramentas técnicas de diagnóstico
        </summary>
        <form className="mt-6" onSubmit={operacao.consultar}>
          <label className="block text-sm font-medium" htmlFor="link-drive-consumer">
            Link compartilhado do backup no Google Drive
          </label>
          <input
            className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            disabled={operacao.consultando}
            id="link-drive-consumer"
            maxLength={2_048}
            onChange={(evento) => {
              operacao.atualizarLink(evento.target.value);
            }}
            placeholder="https://drive.google.com/drive/folders/..."
            type="url"
            value={operacao.link}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            O link não é salvo nesta etapa. A consulta lê somente metadados e não baixa o backup.
          </p>
          <button
            className="mt-4 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50"
            disabled={operacao.consultando || operacao.link.trim() === ''}
            type="submit"
          >
            {operacao.consultando ? 'Consultando...' : 'Testar fonte real'}
          </button>
        </form>
        {operacao.mensagem === null ? null : (
          <p className="mt-4 text-sm text-destructive" role="alert">
            {operacao.mensagem}
          </p>
        )}
        <ResultadoBackup backup={operacao.backup} />
        <ValidacaoDownload operacao={operacao} />
        <SnapshotPreparado operacao={operacao} />
        <RestauracaoIsolada operacao={operacao} />
      </details>
    </section>
  );
}

function RestauracaoIsolada({
  operacao,
}: Readonly<{ operacao: ReturnType<typeof useFonteConsumer> }>): React.JSX.Element | null {
  if (operacao.snapshot === null) return null;
  return (
    <div className="mt-4 rounded-lg border border-border p-4">
      <p className="text-sm font-medium">Validar restauração isolada</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Usa o snapshot preparado e cria uma cópia temporária somente leitura. A cópia é removida ao
        terminar e ainda não importa tabelas para o painel.
      </p>
      <button
        className="mt-3 rounded-md border border-border px-4 py-2 text-sm disabled:opacity-50"
        disabled={operacao.consultando}
        onClick={operacao.validarRestauracao}
        type="button"
      >
        {operacao.consultando ? 'Validando...' : 'Validar restauração isolada'}
      </button>
      {operacao.restauracao === null ? null : (
        <p className="mt-3 text-sm text-muted-foreground">
          Restauração isolada validada em {formatarData(operacao.restauracao.restauradoEm)}.
        </p>
      )}
      <button
        className="mt-3 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50"
        disabled={operacao.consultando}
        onClick={operacao.importarSnapshot}
        type="button"
      >
        {operacao.consultando ? 'Importando...' : 'Importar snapshot no vHUB'}
      </button>
      {operacao.importacao === null ? null : (
        <p className="mt-3 text-sm text-muted-foreground">
          {operacao.importacao.idempotente ? 'Snapshot já projetado' : 'Snapshot importado'} em{' '}
          {formatarData(operacao.importacao.importadoEm)}.
          {(operacao.importacao.contatosComplementados ?? 0) > 0
            ? ` Telefones complementados em ${String(operacao.importacao.contatosComplementados)} contatos, sem renovar a data do backup.`
            : ''}
        </p>
      )}
    </div>
  );
}

function ValidacaoDownload({
  operacao,
}: Readonly<{ operacao: ReturnType<typeof useFonteConsumer> }>): React.JSX.Element | null {
  if (operacao.backup === null) return null;
  return (
    <div className="mt-4">
      <button
        className="rounded-md border border-border px-4 py-2 text-sm disabled:opacity-50"
        disabled={operacao.consultando}
        onClick={operacao.validarDownload}
        type="button"
      >
        Validar download sem importar
      </button>
      {operacao.validacao === null ? null : (
        <p className="mt-2 text-sm text-muted-foreground">
          Download validado: {formatarTamanho(operacao.validacao.tamanhoBytes)} · SHA-256{' '}
          {operacao.validacao.sha256.slice(0, 12)}…
        </p>
      )}
    </div>
  );
}

function SnapshotPreparado({
  operacao,
}: Readonly<{ operacao: ReturnType<typeof useFonteConsumer> }>): React.JSX.Element | null {
  if (operacao.backup === null) return null;
  return (
    <div className="mt-4 rounded-lg border border-border p-4">
      <p className="text-sm font-medium">Preparar snapshot local</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Baixa a cópia selecionada para o staging isolado da loja, com hash e retenção local. Ainda
        não extrai tabelas nem altera o Consumer.
      </p>
      <button
        className="mt-3 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50"
        disabled={operacao.consultando}
        onClick={operacao.sincronizarSnapshot}
        type="button"
      >
        {operacao.consultando ? 'Preparando...' : 'Baixar snapshot real'}
      </button>
      {operacao.snapshot === null ? null : (
        <p className="mt-3 text-sm text-muted-foreground">
          {operacao.snapshot.situacao === 'novo' ? 'Snapshot preparado' : 'Snapshot já preparado'}:{' '}
          {operacao.snapshot.nomeArquivo} · SHA-256 {operacao.snapshot.sha256.slice(0, 12)}…
        </p>
      )}
    </div>
  );
}

function useFonteConsumer() {
  const diagnostico = useDiagnosticoFirebird();
  const [link, setLink] = useState('');
  const [backup, setBackup] = useState<BackupDrive | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [validacao, setValidacao] = useState<ValidacaoDownloadDrive | null>(null);
  const [snapshot, setSnapshot] = useState<SnapshotConsumerDrive | null>(null);
  const [restauracao, setRestauracao] = useState<RestauracaoConsumer | null>(null);
  const [importacao, setImportacao] = useState<SnapshotConsumerImportado | null>(null);
  const [consultando, setConsultando] = useState(false);

  function consultar(evento: React.SyntheticEvent<HTMLFormElement>): void {
    evento.preventDefault();
    setBackup(null);
    void executarOperacao({
      executar: () => window.painel.consumer.consultarDrive(link),
      receber: setBackup,
      controles: {
        definirConsultando: setConsultando,
        definirMensagem: setMensagem,
        limparValidacao: setValidacao,
      },
    });
  }

  function atualizarLink(valor: string): void {
    setLink(valor);
    setBackup(null);
    setValidacao(null);
    setMensagem(null);
    setSnapshot(null);
    setRestauracao(null);
    setImportacao(null);
  }

  function validarDownload(): void {
    if (backup === null) return;
    void executarOperacao({
      executar: () => window.painel.consumer.validarDownload(backup.urlArquivo),
      receber: setValidacao,
      controles: {
        definirConsultando: setConsultando,
        definirMensagem: setMensagem,
        limparValidacao: setValidacao,
      },
    });
  }

  function sincronizarSnapshot(): void {
    if (backup === null) return;
    setRestauracao(null);
    setImportacao(null);
    void executarOperacao({
      executar: () => window.painel.consumer.sincronizarDrive(backup.urlArquivo),
      receber: setSnapshot,
      controles: {
        definirConsultando: setConsultando,
        definirMensagem: setMensagem,
        limparValidacao: setValidacao,
      },
    });
  }

  function validarRestauracao(): void {
    void executarOperacao({
      executar: () => window.painel.consumer.validarRestauracao(),
      receber: setRestauracao,
      controles: {
        definirConsultando: setConsultando,
        definirMensagem: setMensagem,
        limparValidacao: setValidacao,
      },
    });
  }
  function importarSnapshot(): void {
    void executarOperacao({
      executar: () => window.painel.consumer.importarSnapshot(),
      receber: setImportacao,
      controles: {
        definirConsultando: setConsultando,
        definirMensagem: setMensagem,
        limparValidacao: setValidacao,
      },
    });
  }
  return {
    backup,
    consultando,
    consultar,
    diagnostico,
    importacao,
    importarSnapshot,
    link,
    mensagem,
    restauracao,
    atualizarLink,
    sincronizarSnapshot,
    snapshot,
    validarRestauracao,
    validarDownload,
    validacao,
  };
}

type OperacaoPainel<T> = Readonly<{
  executar: () => Promise<ResultadoOperacao<T>>;
  receber: (valor: T) => void;
  controles: Readonly<{
    definirConsultando: (valor: boolean) => void;
    definirMensagem: (valor: string | null) => void;
    limparValidacao: (valor: ValidacaoDownloadDrive | null) => void;
  }>;
}>;

async function executarOperacao<T>({
  executar,
  receber,
  controles,
}: OperacaoPainel<T>): Promise<void> {
  controles.definirConsultando(true);
  controles.definirMensagem(null);
  controles.limparValidacao(null);
  try {
    const resultado = await executar();
    if (resultado.ok) receber(resultado.valor);
    else controles.definirMensagem(resultado.erro.mensagem);
  } catch {
    controles.definirMensagem(
      'Não foi possível concluir a operação. Confira a conexão e tente novamente.',
    );
  } finally {
    controles.definirConsultando(false);
  }
}

function formatarData(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
    new Date(iso),
  );
}

function useDiagnosticoFirebird(): DiagnosticoFirebird | null {
  const [diagnostico, setDiagnostico] = useState<DiagnosticoFirebird | null>(null);
  useEffect(() => {
    void window.painel.consumer
      .diagnosticar()
      .then(setDiagnostico)
      .catch(() => {
        setDiagnostico({
          disponivel: false,
          versaoPrincipal: null,
          diretorioBinarios: null,
          detalhe:
            'Não foi possível verificar as ferramentas Firebird. Reabra a seção para tentar novamente.',
        });
      });
  }, []);
  return diagnostico;
}

function DiagnosticoFirebirdCard({
  diagnostico,
}: Readonly<{ diagnostico: DiagnosticoFirebird | null }>): React.JSX.Element {
  let descricao = 'Verificando gbak e isql...';
  if (diagnostico?.disponivel === true) {
    descricao = `Disponíveis${diagnostico.versaoPrincipal === null ? '' : ` · versão ${String(diagnostico.versaoPrincipal)}`}`;
  } else if (diagnostico !== null) {
    descricao = diagnostico.detalhe;
  }
  return (
    <div className="mt-5 rounded-lg bg-muted p-4">
      <p className="text-sm font-medium">Ferramentas Firebird</p>
      <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
        {descricao}
      </p>
      {diagnostico?.diretorioBinarios ? (
        <p className="mt-1 break-all text-xs text-muted-foreground">
          {diagnostico.diretorioBinarios}
        </p>
      ) : null}
    </div>
  );
}

function ResultadoBackup({
  backup,
}: Readonly<{ backup: BackupDrive | null }>): React.JSX.Element | null {
  if (backup === null) return null;
  return (
    <dl className="mt-5 grid gap-3 rounded-lg border border-border p-4 text-sm sm:grid-cols-2">
      <ItemResultado
        titulo="Origem"
        valor={backup.origem === 'pasta' ? 'Pasta pública' : 'Arquivo direto'}
      />
      <ItemResultado
        titulo="Backup selecionado"
        valor={backup.nomeArquivo ?? 'Nome disponível após download'}
      />
      <ItemResultado
        titulo="Horário do backup"
        valor={backup.horarioBackup ?? backup.alteradoEm ?? 'Não informado pelo Drive'}
      />
      <ItemResultado
        titulo="Tamanho"
        valor={
          backup.tamanhoBytes === null ? 'Não informado' : formatarTamanho(backup.tamanhoBytes)
        }
      />
    </dl>
  );
}

function ItemResultado({
  titulo,
  valor,
}: Readonly<{ titulo: string; valor: string }>): React.JSX.Element {
  return (
    <div>
      <dt className="text-muted-foreground">{titulo}</dt>
      <dd className="break-all font-medium">{valor}</dd>
    </div>
  );
}

function formatarTamanho(bytes: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'unit',
    unit: 'megabyte',
    maximumFractionDigits: 1,
  }).format(bytes / 1_048_576);
}
