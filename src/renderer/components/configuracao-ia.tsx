import { useEffect, useState } from 'react';
import type { EstadoConfiguracaoIa, ProvedorIa } from '@contracts/configuracao-ia';

const ESTADO_INICIAL: EstadoConfiguracaoIa = {
  protecaoDisponivel: false,
  gemini: { configurada: false, atualizadaEm: null },
  openai: { configurada: false, atualizadaEm: null },
};

export function ConfiguracaoIa(): React.JSX.Element {
  const { carregando, estado, mensagem, setEstado, setMensagem } = useEstadoConfiguracaoIa();

  return (
    <section
      aria-labelledby="configuracao-ia"
      className="rounded-xl border border-border bg-card p-6 shadow-sm"
    >
      <p className="text-sm font-medium text-primary">Inteligência artificial</p>
      <h2 className="mt-2 text-xl font-semibold tracking-tight" id="configuracao-ia">
        Chaves Gemini e OpenAI
      </h2>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        Salve a chave fornecida pela sua empresa. Depois de protegida pelo Windows, ela não volta a
        aparecer na tela.
      </p>
      {carregando ? (
        <p className="mt-4 text-sm text-muted-foreground">Consultando cofre local...</p>
      ) : (
        <div className="mt-5 grid gap-4">
          <CredencialIa
            estado={estado}
            nome="Gemini"
            onEstado={setEstado}
            onMensagem={setMensagem}
            provedor="gemini"
          />
          <CredencialIa
            estado={estado}
            nome="OpenAI / GPT"
            onEstado={setEstado}
            onMensagem={setMensagem}
            provedor="openai"
          />
        </div>
      )}
      <p className="mt-4 text-xs leading-5 text-muted-foreground">
        Salvar a chave prepara o provedor. O atendimento por IA será habilitado quando o teste de
        conexão, limites e fallback estiver disponível.
      </p>
      {mensagem === null ? null : (
        <p className="mt-3 text-sm" role="status">
          {mensagem}
        </p>
      )}
    </section>
  );
}

function useEstadoConfiguracaoIa() {
  const [estado, setEstado] = useState(ESTADO_INICIAL);
  const [carregando, setCarregando] = useState(true);
  const [mensagem, setMensagem] = useState<string | null>(null);
  useEffect(() => {
    void window.painel.configuracaoIa
      .status()
      .then((resultado) => {
        if (resultado.ok) setEstado(resultado.valor);
        else setMensagem(resultado.erro.mensagem);
      })
      .catch(() => {
        setMensagem('Não foi possível consultar o cofre local.');
      })
      .finally(() => {
        setCarregando(false);
      });
  }, []);
  return { carregando, estado, mensagem, setEstado, setMensagem };
}

type CredencialIaProps = Readonly<{
  estado: EstadoConfiguracaoIa;
  nome: string;
  onEstado: (estado: EstadoConfiguracaoIa) => void;
  onMensagem: (mensagem: string | null) => void;
  provedor: ProvedorIa;
}>;

function CredencialIa({
  estado,
  nome,
  onEstado,
  onMensagem,
  provedor,
}: CredencialIaProps): React.JSX.Element {
  const operacao = useCredencialIa({ estado, nome, onEstado, onMensagem, provedor });
  const credencial = estado[provedor];
  return (
    <div className="rounded-lg border border-border p-4">
      <div className="flex items-center justify-between gap-3">
        <label className="text-sm font-medium" htmlFor={`chave-${provedor}`}>
          API key {nome}
        </label>
        <span
          className={
            credencial.configurada ? 'text-xs text-emerald-700' : 'text-xs text-muted-foreground'
          }
        >
          {credencial.configurada ? 'Configurada' : 'Não configurada'}
        </span>
      </div>
      <input
        autoComplete="new-password"
        className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        disabled={operacao.ocupado || !estado.protecaoDisponivel}
        id={`chave-${provedor}`}
        maxLength={512}
        onChange={(evento) => {
          operacao.setChave(evento.target.value);
        }}
        placeholder={
          credencial.configurada ? 'Digite uma nova chave para substituir' : 'Cole a chave aqui'
        }
        spellCheck={false}
        type="password"
        value={operacao.chave}
      />
      <AcoesCredencial
        credencialConfigurada={credencial.configurada}
        estado={estado}
        nome={nome}
        operacao={operacao}
      />
      {!estado.protecaoDisponivel ? (
        <p className="mt-2 text-xs text-destructive">
          A proteção de credenciais do Windows não está disponível neste perfil.
        </p>
      ) : null}
    </div>
  );
}

function useCredencialIa({
  estado: _estado,
  nome,
  onEstado,
  onMensagem,
  provedor,
}: CredencialIaProps) {
  const [chave, setChave] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function salvar(): Promise<void> {
    setOcupado(true);
    onMensagem(null);
    try {
      const resultado = await window.painel.configuracaoIa.salvar({ provedor, chave });
      if (resultado.ok) {
        onEstado(resultado.valor);
        setChave('');
        onMensagem(`Chave ${nome} protegida neste computador.`);
      } else onMensagem(resultado.erro.mensagem);
    } catch {
      onMensagem(`Não foi possível salvar a chave ${nome}.`);
    } finally {
      setOcupado(false);
    }
  }

  async function remover(): Promise<void> {
    setOcupado(true);
    onMensagem(null);
    try {
      const resultado = await window.painel.configuracaoIa.remover(provedor);
      if (resultado.ok) {
        onEstado(resultado.valor);
        setChave('');
        onMensagem(`Chave ${nome} removida deste computador.`);
      } else onMensagem(resultado.erro.mensagem);
    } catch {
      onMensagem(`Não foi possível remover a chave ${nome}.`);
    } finally {
      setOcupado(false);
    }
  }

  return { chave, ocupado, remover, salvar, setChave };
}

type OperacaoCredencial = ReturnType<typeof useCredencialIa>;

function AcoesCredencial({
  credencialConfigurada,
  estado,
  nome,
  operacao,
}: Readonly<{
  credencialConfigurada: boolean;
  estado: EstadoConfiguracaoIa;
  nome: string;
  operacao: OperacaoCredencial;
}>): React.JSX.Element {
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <button
        className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground disabled:opacity-50"
        disabled={
          operacao.ocupado || !estado.protecaoDisponivel || operacao.chave.trim().length < 8
        }
        onClick={() => {
          void operacao.salvar();
        }}
        type="button"
      >
        Salvar chave {nome}
      </button>
      <button
        className="rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50"
        disabled={operacao.ocupado || !credencialConfigurada}
        onClick={() => {
          void operacao.remover();
        }}
        type="button"
      >
        Remover chave {nome}
      </button>
    </div>
  );
}
