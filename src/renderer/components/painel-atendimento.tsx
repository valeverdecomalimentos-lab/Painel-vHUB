import { useEffect, useState } from 'react';
import type { StatusWhatsapp } from '@contracts/operacoes-integracoes';

const STATUS_INICIAL: StatusWhatsapp = {
  estado: 'desconectado',
  qrDataUrl: null,
  numeroConectado: null,
  ultimoErro: null,
  mensagensRecebidas: 0,
  ultimaMensagemRecebidaEm: null,
  atualizadoEm: new Date(0).toISOString(),
};

type OperacaoAtendimento = ReturnType<typeof useOperacaoAtendimento>;

export function PainelAtendimento(): React.JSX.Element {
  const operacao = useOperacaoAtendimento();
  return (
    <section className="grid w-full max-w-5xl gap-5 lg:grid-cols-2" aria-label="Operação WhatsApp">
      <ConexaoWhatsapp operacao={operacao} />
      <FormularioEnvio operacao={operacao} />
    </section>
  );
}

// eslint-disable-next-line max-lines-per-function -- Estado e comandos pertencem à mesma sessão IPC.
function useOperacaoAtendimento() {
  const [status, setStatus] = useState(STATUS_INICIAL);
  const [telefone, setTelefone] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [confirmado, setConfirmado] = useState(false);
  const [retornoConexao, setRetornoConexao] = useState<string | null>(null);
  const [retornoEnvio, setRetornoEnvio] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    void window.painel.whatsapp
      .status()
      .then(setStatus)
      .catch(() => {
        setRetornoConexao(
          'Não foi possível consultar a conexão. Reabra o painel para tentar novamente.',
        );
      });
    return window.painel.whatsapp.aoMudarStatus(setStatus);
  }, []);

  function iniciar(): void {
    void executar(async () => {
      const resultado = await window.painel.whatsapp.iniciar();
      if (resultado.ok) setStatus(resultado.valor);
      else setRetornoConexao(resultado.erro.mensagem);
    }, 'conexao');
  }

  function desconectar(): void {
    void executar(async () => {
      const resultado = await window.painel.whatsapp.desconectar();
      if (resultado.ok) setStatus(resultado.valor);
      else setRetornoConexao(resultado.erro.mensagem);
    }, 'conexao');
  }

  async function executar(
    operacao: () => Promise<void>,
    destino: 'conexao' | 'envio' = 'envio',
  ): Promise<void> {
    const registrarResultado = destino === 'conexao' ? setRetornoConexao : setRetornoEnvio;
    setOcupado(true);
    registrarResultado(null);
    try {
      await operacao();
    } catch {
      registrarResultado(
        destino === 'conexao'
          ? 'A conexão não foi confirmada. Confira o estado abaixo antes de tentar novamente.'
          : 'A operação não foi confirmada. Confira o WhatsApp antes de repetir um envio.',
      );
    } finally {
      setOcupado(false);
    }
  }

  function enviar(evento: React.SyntheticEvent<HTMLFormElement>): void {
    evento.preventDefault();
    void executar(async () => {
      if (!confirmado) {
        setRetornoEnvio('Confirme o contato e revise a mensagem antes de enviar.');
        return;
      }
      const resultado = await window.painel.whatsapp.enviarTeste({
        telefone,
        mensagem,
        confirmado,
      });
      setRetornoEnvio(
        resultado.ok
          ? `Envio aceito para ${resultado.valor.telefoneMascarado}. Confira o recebimento no celular de destino.`
          : resultado.erro.mensagem,
      );
      if (resultado.ok) setConfirmado(false);
    });
  }

  return {
    confirmado,
    desconectar,
    enviar,
    iniciar,
    mensagem,
    ocupado,
    retornoConexao,
    retornoEnvio,
    setConfirmado,
    setMensagem,
    setTelefone,
    status,
    telefone,
  };
}

function ConexaoWhatsapp({
  operacao,
}: Readonly<{ operacao: OperacaoAtendimento }>): React.JSX.Element {
  const pronto = operacao.status.estado === 'pronto';
  const podeGerarQr =
    operacao.status.estado === 'desconectado' || operacao.status.estado === 'falhou';
  return (
    <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
      <h2 className="text-lg font-semibold">Conectar WhatsApp por QR Code</h2>
      <p className="text-sm text-muted-foreground">
        Clique no botão abaixo. O QR Code será gerado nesta tela para leitura pelo celular.
      </p>
      <p className="mt-3 text-xs text-muted-foreground">
        Esta instalação mantém uma sessão operacional. Ao reabrir, clique novamente para restaurar o
        pareamento se o WhatsApp ainda o reconhecer.
      </p>
      <div className="mt-4 flex gap-2">
        <BotaoConexao
          disabled={operacao.ocupado || !podeGerarQr}
          onClick={operacao.iniciar}
          texto="Gerar QR Code e conectar"
        />
        <BotaoConexao
          disabled={operacao.ocupado || operacao.status.estado === 'desconectado'}
          onClick={operacao.desconectar}
          texto="Desconectar"
          secundario
        />
      </div>
      <StatusConexao status={operacao.status} />
      <QrWhatsapp status={operacao.status} />
      <p className="mt-4 text-xs text-muted-foreground">
        Entradas observadas nesta sessão: {operacao.status.mensagensRecebidas}
      </p>
      {operacao.status.ultimoErro === null ? null : (
        <p className="mt-3 text-sm text-destructive" role="alert">
          {operacao.status.ultimoErro}
        </p>
      )}
      {operacao.retornoConexao === null ||
      operacao.retornoConexao === operacao.status.ultimoErro ? null : (
        <p className="mt-3 text-sm text-destructive" role="alert">
          {operacao.retornoConexao}
        </p>
      )}
      <span className="sr-only">{pronto ? 'Canal pronto' : 'Canal indisponível'}</span>
    </div>
  );
}

function StatusConexao({ status }: Readonly<{ status: StatusWhatsapp }>): React.JSX.Element {
  return (
    <div className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-muted p-3">
      <div>
        <p className="text-sm font-medium">WhatsApp Web</p>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          Estado: {rotuloEstado(status.estado)}
        </p>
      </div>
      <span
        className={
          status.estado === 'pronto' ? 'text-sm text-emerald-700' : 'text-sm text-muted-foreground'
        }
      >
        {status.numeroConectado ?? 'Sem número conectado'}
      </span>
    </div>
  );
}

function BotaoConexao({
  disabled,
  onClick,
  secundario = false,
  texto,
}: Readonly<{
  disabled: boolean;
  onClick: () => void;
  secundario?: boolean;
  texto: string;
}>): React.JSX.Element {
  const classe = secundario
    ? 'rounded-md border border-border px-4 py-2 text-sm disabled:opacity-50'
    : 'rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50';
  return (
    <button className={classe} disabled={disabled} onClick={onClick} type="button">
      {texto}
    </button>
  );
}

function QrWhatsapp({ status }: Readonly<{ status: StatusWhatsapp }>): React.JSX.Element {
  if (status.qrDataUrl === null) {
    const mensagem =
      status.estado === 'pronto'
        ? 'Sessão conectada. Um novo QR só será solicitado se o WhatsApp exigir reconexão.'
        : 'O QR Code aparecerá aqui após clicar em “Gerar QR Code e conectar”.';
    return (
      <div
        aria-label="Área do QR Code"
        className="mt-5 flex min-h-64 items-center justify-center rounded-lg border border-dashed border-border bg-muted p-6 text-center"
      >
        <p className="max-w-xs text-sm text-muted-foreground">{mensagem}</p>
      </div>
    );
  }
  return (
    <div
      aria-label="Área do QR Code"
      className="mt-5 rounded-lg border border-border p-4 text-center"
    >
      <img
        alt="QR Code para conectar o WhatsApp"
        className="mx-auto size-64 max-w-full"
        src={status.qrDataUrl}
      />
      <p className="mt-2 text-xs text-muted-foreground">
        Leia o QR Code no WhatsApp do aparelho autorizado para esta loja.
      </p>
    </div>
  );
}

function FormularioEnvio({
  operacao,
}: Readonly<{ operacao: OperacaoAtendimento }>): React.JSX.Element {
  const bloqueado =
    operacao.status.estado !== 'pronto' ||
    !operacao.confirmado ||
    operacao.telefone.trim() === '' ||
    operacao.mensagem.trim() === '' ||
    operacao.ocupado;
  return (
    <form
      className="rounded-xl border border-border bg-card p-6 shadow-sm"
      onSubmit={operacao.enviar}
    >
      <h2 className="text-lg font-semibold">Envio unitário de teste</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        Use somente um contato que autorizou o teste. Este formulário não cria campanha nem fila.
      </p>
      <CampoTexto
        id="telefone-teste"
        label="Telefone com DDD e país"
        maxLength={24}
        onChange={operacao.setTelefone}
        placeholder="Ex.: 5511999999999"
        value={operacao.telefone}
      />
      <label className="mt-4 block text-sm font-medium" htmlFor="mensagem-teste">
        Mensagem
      </label>
      <textarea
        className="mt-2 min-h-28 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        id="mensagem-teste"
        maxLength={2_000}
        onChange={(evento) => {
          operacao.setMensagem(evento.target.value);
        }}
        value={operacao.mensagem}
      />
      <ConfirmacaoEnvio operacao={operacao} />
      <button
        className="mt-5 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50"
        disabled={bloqueado}
        type="submit"
      >
        Enviar teste agora
      </button>
      {operacao.retornoEnvio === null ? null : (
        <p className="mt-4 text-sm" role="status">
          {operacao.retornoEnvio}
        </p>
      )}
    </form>
  );
}

function ConfirmacaoEnvio({
  operacao,
}: Readonly<{ operacao: OperacaoAtendimento }>): React.JSX.Element {
  return (
    <label className="mt-4 flex items-start gap-2 text-sm">
      <input
        checked={operacao.confirmado}
        className="mt-1"
        onChange={(evento) => {
          operacao.setConfirmado(evento.target.checked);
        }}
        type="checkbox"
      />
      Confirmo que este contato autorizou o teste e revisei a mensagem.
    </label>
  );
}

function CampoTexto({
  id,
  label,
  maxLength,
  onChange,
  placeholder,
  value,
}: Readonly<{
  id: string;
  label: string;
  maxLength: number;
  onChange: (valor: string) => void;
  placeholder: string;
  value: string;
}>): React.JSX.Element {
  return (
    <div className="mt-5">
      <label className="block text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <input
        className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        id={id}
        maxLength={maxLength}
        onChange={(evento) => {
          onChange(evento.target.value);
        }}
        placeholder={placeholder}
        value={value}
      />
    </div>
  );
}

function rotuloEstado(estado: StatusWhatsapp['estado']): string {
  return {
    desconectado: 'desconectado',
    iniciando: 'iniciando navegador',
    aguardando_qr: 'aguardando leitura do QR Code',
    pronto: 'conectado',
    falhou: 'falha de conexão',
  }[estado];
}
