import { useEffect, useState } from 'react';
import {
  avaliarValidadeBackupConsumer,
  type EstadoMonitorConsumer,
} from '@contracts/monitoramento-consumer';

function useFonteConsumer() {
  const [estado, definirEstado] = useState<EstadoMonitorConsumer | null>(null);
  const [link, definirLink] = useState('');
  const [habilitada, definirHabilitada] = useState(false);
  const [ocupado, definirOcupado] = useState(true);
  const [mensagem, definirMensagem] = useState<string | null>(null);
  useEffect(() => {
    let ativo = true;
    void window.painel.consumer
      .monitoramento()
      .then((r) => {
        if (!ativo) return;
        if (!r.ok) {
          definirMensagem(r.erro.mensagem);
          return;
        }
        definirEstado(r.valor);
        definirLink(r.valor.link ?? '');
        definirHabilitada(r.valor.consultaFinanceiraHabilitada);
        definirOcupado(false);
      })
      .catch(() => {
        if (ativo)
          definirMensagem(
            'Não foi possível carregar a fonte salva. Reabra a página antes de editar.',
          );
      });
    return () => {
      ativo = false;
    };
  }, []);
  return {
    estado,
    definirEstado,
    link,
    definirLink,
    habilitada,
    definirHabilitada,
    ocupado,
    definirOcupado,
    mensagem,
    definirMensagem,
  };
}

type EditorMonitor = ReturnType<typeof useFonteConsumer>;

async function executarMonitor(editor: EditorMonitor, verificar: boolean): Promise<void> {
  editor.definirOcupado(true);
  editor.definirMensagem(null);
  try {
    const r = verificar
      ? await window.painel.consumer.verificarAtualizacao()
      : await window.painel.consumer.salvarMonitoramento({
          link: editor.link.trim() || null,
          consultaFinanceiraHabilitada: editor.habilitada,
        });
    if (r.ok) {
      editor.definirEstado(r.valor);
      editor.definirMensagem(
        !r.valor.link
          ? 'Acompanhamento do Drive desativado para esta loja.'
          : r.valor.backupImportadoEmMs !== null
            ? 'Produtos e clientes importados do backup Consumer.'
            : 'Pasta salva, mas a importação ainda não foi concluída. Se a senha padrão não funcionar, informe a credencial personalizada abaixo.',
      );
    } else editor.definirMensagem(r.erro.mensagem);
  } catch {
    editor.definirMensagem(
      'Não foi possível concluir a operação. Consulte o estado antes de repetir.',
    );
  } finally {
    editor.definirOcupado(false);
  }
}

export function MonitoramentoConsumer(): React.JSX.Element {
  const editor = useFonteConsumer();
  return (
    <section
      className="mt-5 rounded-lg border border-border p-4"
      aria-label="Atualização diária Consumer"
    >
      <h3 className="font-semibold">Atualização diária e financeiro</h3>
      <p className="mt-2 text-sm">
        Salve a pasta do Drive para baixar e importar produtos e clientes. O vHUB tenta a credencial
        padrão do Firebird na cópia isolada; se ela não funcionar, informe abaixo a credencial
        personalizada. Depois, verifica novas cópias diariamente e atualiza ao iniciar.
      </p>
      <CamposMonitor editor={editor} />
      <p className="mt-2 text-sm text-muted-foreground">
        O cliente consulta somente o próprio saldo e as últimas 10 compras, pelo número desta
        conversa. Excluídos são ignorados; entre cadastros ativos com o mesmo número, vale o criado
        mais recentemente. Sem data válida ou em caso de empate, a consulta fica bloqueada. A
        resposta informa a data dos dados.
      </p>
      <p className="mt-2 text-sm text-muted-foreground">
        Dados de origem com mais de 48 horas, data desconhecida ou futura ficam bloqueados.
        Reimportar o mesmo arquivo não renova sua validade.
      </p>
      <AcoesMonitor editor={editor} />
      {editor.estado === null ? null : <ResumoMonitor estado={editor.estado} />}
      {editor.mensagem === null ? null : (
        <p className="mt-3 text-sm" role="status">
          {editor.mensagem}
        </p>
      )}
    </section>
  );
}

function CamposMonitor({ editor }: Readonly<{ editor: EditorMonitor }>): React.JSX.Element {
  return (
    <>
      <label className="mt-3 block text-sm" htmlFor="fonte-monitor-consumer">
        Pasta do backup para acompanhamento diário
      </label>
      <input
        className="mt-2 w-full rounded border border-input bg-background p-2"
        id="fonte-monitor-consumer"
        type="url"
        value={editor.link}
        maxLength={2048}
        disabled={editor.ocupado}
        onChange={(e) => {
          editor.definirLink(e.target.value);
        }}
      />
      <label className="mt-3 flex gap-2 text-sm">
        <input
          type="checkbox"
          checked={editor.habilitada}
          disabled={editor.ocupado}
          onChange={(e) => {
            editor.definirHabilitada(e.target.checked);
          }}
        />
        Permitir saldo e compras pelo telefone verificado do cliente
      </label>
    </>
  );
}

function AcoesMonitor({ editor }: Readonly<{ editor: EditorMonitor }>): React.JSX.Element {
  return (
    <div className="mt-3 flex gap-3">
      <button
        className="rounded bg-primary px-3 py-2 text-primary-foreground disabled:opacity-50"
        disabled={editor.ocupado}
        onClick={() => {
          void executarMonitor(editor, false);
        }}
        type="button"
      >
        Salvar pasta e importar
      </button>
      <button
        className="rounded border px-3 py-2 disabled:opacity-50"
        disabled={
          editor.ocupado ||
          !editor.estado?.link ||
          editor.link.trim() !== editor.estado.link ||
          editor.habilitada !== editor.estado.consultaFinanceiraHabilitada
        }
        onClick={() => {
          void executarMonitor(editor, true);
        }}
        type="button"
      >
        Atualizar dados agora
      </button>
    </div>
  );
}

function ResumoMonitor({ estado }: Readonly<{ estado: EstadoMonitorConsumer }>): React.JSX.Element {
  return (
    <div className="mt-3 text-sm" role="status">
      <p>{descreverMonitor(estado) ?? 'Backup importado dentro do limite de 48 horas.'}</p>
      <p>Última verificação: {formatar(estado.verificadoEmMs)}</p>
      <p>Backup no Drive: {formatar(estado.backupRemotoEmMs)}</p>
      <p>Backup importado: {formatar(estado.backupImportadoEmMs)}</p>
    </div>
  );
}

export function AvisoValidadeConsumer(): React.JSX.Element | null {
  const [estado, definirEstado] = useState<EstadoMonitorConsumer | null>(null);
  const [falhou, definirFalhou] = useState(false);
  useEffect(() => {
    let ativo = true;
    const carregar = (): void => {
      void window.painel.consumer
        .monitoramento()
        .then((r) => {
          if (!ativo) return;
          if (r.ok) {
            definirEstado(r.valor);
            definirFalhou(false);
          } else definirFalhou(true);
        })
        .catch(() => {
          if (ativo) definirFalhou(true);
        });
    };
    carregar();
    const intervalo = setInterval(carregar, 60_000);
    return () => {
      ativo = false;
      clearInterval(intervalo);
    };
  }, []);
  if (falhou)
    return (
      <p className="m-4 rounded border border-destructive p-3 text-sm" role="alert">
        Não foi possível verificar a validade dos dados Consumer. Consulte a seção Cardápio / Fonte
        Consumer.
      </p>
    );
  if (
    !estado ||
    (!estado.link && !estado.consultaFinanceiraHabilitada) ||
    descreverMonitor(estado) === null
  )
    return null;
  return (
    <p className="m-4 rounded border border-destructive p-3 text-sm" role="alert">
      {descreverMonitor(estado)} Veja Cardápio / Fonte Consumer para atualizar.
    </p>
  );
}

function descreverMonitor(estado: EstadoMonitorConsumer): string | null {
  if (estado.erro) return estado.erro;
  if (estado.validade !== 'vigente')
    return 'Consultas financeiras bloqueadas: aguarde a atualização automática ou importe um backup com data verificável e no máximo 48 horas.';
  if (
    estado.link &&
    estado.verificadoEmMs !== null &&
    estado.backupRemotoEmMs !== null &&
    avaliarValidadeBackupConsumer(estado.backupRemotoEmMs, Date.now()) !== 'vigente'
  )
    return 'Atualize o backup Consumer no Drive: a origem está vencida ou possui data futura. A cópia local não atualiza o arquivo publicado.';
  if ((estado.backupRemotoEmMs ?? 0) > (estado.backupImportadoEmMs ?? 0))
    return 'Há um backup mais recente no Drive. Use Atualizar dados agora para importar imediatamente.';
  return null;
}
function formatar(instante: number | null): string {
  return instante === null
    ? 'Não disponível'
    : new Intl.DateTimeFormat('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'America/Sao_Paulo',
      }).format(new Date(instante));
}
