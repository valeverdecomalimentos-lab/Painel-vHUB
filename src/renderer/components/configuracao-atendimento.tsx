import { useState } from 'react';

type ConfiguracaoAtendimentoProps = Readonly<{
  erroCarregamento?: string | null;
  nomeLoja: string;
  onChangeNomeLoja: (nome: string) => void;
}>;

export function ConfiguracaoAtendimento({
  erroCarregamento = null,
  nomeLoja,
  onChangeNomeLoja,
}: ConfiguracaoAtendimentoProps): React.JSX.Element {
  const operacao = useConfiguracaoAtendimento(nomeLoja);
  const mensagem = operacao.mensagem ?? erroCarregamento;

  return (
    <section
      aria-labelledby="configuracao-atendimento"
      className="rounded-xl border border-border bg-card p-6 shadow-sm"
    >
      <p className="text-sm font-medium text-primary">Atendimento automático</p>
      <h2 className="mt-2 text-xl font-semibold tracking-tight" id="configuracao-atendimento">
        Identidade da conversa
      </h2>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        Este nome aparece na saudação enviada quando o cliente inicia uma conversa.
      </p>
      <label className="mt-4 block text-sm font-medium" htmlFor="nome-loja-atendimento">
        Nome operacional da loja
      </label>
      <input
        className="mt-2 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        id="nome-loja-atendimento"
        maxLength={80}
        onChange={(evento) => {
          onChangeNomeLoja(evento.target.value);
        }}
        value={nomeLoja}
      />
      <button
        className="mt-4 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50"
        disabled={operacao.ocupado || nomeLoja.trim().length === 0}
        onClick={() => {
          void operacao.salvar();
        }}
        type="button"
      >
        Salvar e habilitar menu
      </button>
      {mensagem === null ? null : (
        <p className="mt-3 text-sm" role="status">
          {mensagem}
        </p>
      )}
    </section>
  );
}

function useConfiguracaoAtendimento(nomeLoja: string) {
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);

  async function salvar(): Promise<void> {
    setOcupado(true);
    setMensagem(null);
    try {
      const resultado = await window.painel.atendimento.salvarConfiguracao({ nomeLoja });
      setMensagem(
        resultado.ok
          ? 'Atendimento automático configurado para esta loja.'
          : resultado.erro.mensagem,
      );
    } catch {
      setMensagem('Não foi possível salvar a configuração do atendimento.');
    } finally {
      setOcupado(false);
    }
  }

  return { mensagem, ocupado, salvar };
}
