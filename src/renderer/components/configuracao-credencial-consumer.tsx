import { useEffect, useState } from 'react';
import type { EstadoConfiguracaoConsumer } from '@contracts/configuracao-consumer';

const ESTADO_INICIAL: EstadoConfiguracaoConsumer = {
  fallbackConfigurado: false,
  principalConfigurada: false,
  protecaoDisponivel: false,
};

export function ConfiguracaoCredencialConsumer({
  onSalvar,
}: Readonly<{ onSalvar?: () => void }>): React.JSX.Element {
  const operacao = useCredencialConsumer(onSalvar);

  return (
    <section className="mt-6 rounded-lg border border-border p-4">
      <p className="text-sm font-medium">Credencial Firebird personalizada</p>
      <DescricaoCofre />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <CampoCredencial
          senha={operacao.senhaPrincipal}
          titulo="Credencial principal"
          usuario={operacao.usuarioPrincipal}
          onSenha={operacao.setSenhaPrincipal}
          onUsuario={operacao.setUsuarioPrincipal}
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            checked={operacao.usarFallback}
            onChange={(evento) => {
              operacao.setUsarFallback(evento.target.checked);
            }}
            type="checkbox"
          />
          Usar credencial de fallback
        </label>
        {operacao.usarFallback ? (
          <CampoCredencial
            senha={operacao.senhaFallback}
            titulo="Credencial de fallback"
            usuario={operacao.usuarioFallback}
            onSenha={operacao.setSenhaFallback}
            onUsuario={operacao.setUsuarioFallback}
          />
        ) : null}
      </div>
      <button
        className="mt-4 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50"
        disabled={
          operacao.ocupado ||
          !operacao.estado.protecaoDisponivel ||
          operacao.senhaPrincipal.trim() === '' ||
          (operacao.usarFallback && operacao.senhaFallback.trim() === '')
        }
        onClick={() => {
          void operacao.salvar();
        }}
        type="button"
      >
        Salvar credenciais Consumer
      </button>
      <EstadoCofre estado={operacao.estado} />
      {operacao.mensagem === null ? null : (
        <p className="mt-2 text-sm" role="status">
          {operacao.mensagem}
        </p>
      )}
    </section>
  );
}

function DescricaoCofre(): React.JSX.Element {
  return (
    <p className="mt-1 text-sm text-muted-foreground">
      Sem credencial personalizada, o vHUB tenta o padrão público do Firebird apenas na cópia
      temporária do backup. Se a loja alterou a senha, informe-a aqui. A senha personalizada fica
      cifrada pelo Windows.
    </p>
  );
}

function EstadoCofre({
  estado,
}: Readonly<{ estado: EstadoConfiguracaoConsumer }>): React.JSX.Element {
  return (
    <p className="mt-3 text-xs text-muted-foreground">
      Personalizada principal: {estado.principalConfigurada ? 'configurada' : 'não configurada'} ·
      Fallback: {estado.fallbackConfigurado ? 'configurado' : 'não configurado'}
    </p>
  );
}

function useCredencialConsumer(onSalvar?: () => void) {
  const [estado, setEstado] = useState(ESTADO_INICIAL);
  const [usuarioPrincipal, setUsuarioPrincipal] = useState('SYSDBA');
  const [senhaPrincipal, setSenhaPrincipal] = useState('');
  const [usuarioFallback, setUsuarioFallback] = useState('SYSDBA');
  const [senhaFallback, setSenhaFallback] = useState('');
  const [usarFallback, setUsarFallback] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  useEffect(() => {
    void window.painel.consumer.credencial().then((resultado) => {
      if (resultado.ok) setEstado(resultado.valor);
      else setMensagem(resultado.erro.mensagem);
    });
  }, []);
  async function salvar(): Promise<void> {
    setOcupado(true);
    setMensagem(null);
    try {
      const resultado = await window.painel.consumer.salvarCredencial({
        principal: { senha: senhaPrincipal, usuario: usuarioPrincipal },
        fallback: usarFallback ? { senha: senhaFallback, usuario: usuarioFallback } : null,
      });
      if (resultado.ok) {
        setEstado(resultado.valor);
        setSenhaPrincipal('');
        setSenhaFallback('');
        onSalvar?.();
        setMensagem(
          'Credencial protegida. Se a pasta já estiver salva, a importação foi concluída.',
        );
      } else setMensagem(resultado.erro.mensagem);
    } catch {
      setMensagem('Não foi possível salvar a credencial Consumer.');
    } finally {
      setOcupado(false);
    }
  }
  return {
    estado,
    mensagem,
    ocupado,
    salvar,
    senhaFallback,
    senhaPrincipal,
    setSenhaFallback,
    setSenhaPrincipal,
    setUsarFallback,
    setUsuarioFallback,
    setUsuarioPrincipal,
    usarFallback,
    usuarioFallback,
    usuarioPrincipal,
  };
}

function CampoCredencial({
  senha,
  titulo,
  usuario,
  onSenha,
  onUsuario,
}: Readonly<{
  senha: string;
  titulo: string;
  usuario: string;
  onSenha: (valor: string) => void;
  onUsuario: (valor: string) => void;
}>): React.JSX.Element {
  const identificador = titulo.toLowerCase().replaceAll(' ', '-');
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium">{titulo}</legend>
      <input
        aria-label={`Usuário ${titulo}`}
        className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        maxLength={64}
        onChange={(evento) => {
          onUsuario(evento.target.value);
        }}
        value={usuario}
      />
      <input
        aria-label={`Senha ${titulo}`}
        autoComplete="new-password"
        className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        id={`senha-${identificador}`}
        maxLength={512}
        onChange={(evento) => {
          onSenha(evento.target.value);
        }}
        type="password"
        value={senha}
      />
    </fieldset>
  );
}
