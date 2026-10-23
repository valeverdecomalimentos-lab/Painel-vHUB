import {
  dataOperacionalAtendimento,
  type PublicacaoCardapio,
} from '@contracts/configuracao-atendimento';

type Props = Readonly<{
  valor: PublicacaoCardapio;
  onChange: (valor: PublicacaoCardapio) => void;
  ocupado: boolean;
}>;

export function EditorPublicacaoCardapio({ valor, onChange, ocupado }: Props): React.JSX.Element {
  const hoje = dataOperacionalAtendimento(Date.now());
  return (
    <fieldset className="mt-4 rounded border border-border p-3" disabled={ocupado}>
      <legend className="px-2 text-sm font-medium">Publicação diária do cardápio</legend>
      <label className="block text-sm" htmlFor="data-cardapio">
        Data do cardápio
      </label>
      <input
        className="mt-2 rounded border border-input bg-background p-2"
        id="data-cardapio"
        type="date"
        value={valor.data}
        onChange={(e) => {
          onChange({ ...valor, data: e.target.value });
        }}
      />
      <p className="mt-2 text-xs text-muted-foreground">
        Horário da loja: São Paulo. Hoje: {hoje}. Só a publicação de hoje é enviada; salvar o menu
        não renova uma data antiga.
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        Os pratos e opções publicados orientam o delivery. A orientação da IA fica em Configurações
        → Inteligência artificial. O pedido, o preço final e a disponibilidade dependem de
        confirmação humana. Sem data, o cardápio não é publicado.
      </p>
      {valor.data === '' || valor.data === hoje ? null : (
        <p className="mt-2 text-sm" role="status">
          Esta publicação não é de hoje e não será enviada aos clientes agora.
        </p>
      )}
    </fieldset>
  );
}
export function EditorContinuacaoPedido({ valor, onChange, ocupado }: Props): React.JSX.Element {
  return (
    <fieldset className="mt-5 rounded-xl border border-border p-4" disabled={ocupado}>
      <legend className="px-2 text-sm font-semibold">Depois da prévia do pedido</legend>
      <label className="campo-formulario" htmlFor="mensagem-apos-confirmacao">
        Continuação após a confirmação do pedido
      </label>
      <textarea
        className="entrada-formulario min-h-24"
        id="mensagem-apos-confirmacao"
        maxLength={800}
        onChange={(e) => {
          onChange({ ...valor, mensagemAposConfirmacao: e.target.value });
        }}
        placeholder="Ex.: Também temos suco natural e refrigerante. Quer acrescentar algum?"
        value={valor.mensagemAposConfirmacao ?? ''}
      />
      <p className="mt-2 text-xs text-muted-foreground">
        Esta mensagem vai junto da notinha, quando o pedido é recebido automaticamente. Exemplo:
        “Também temos suco natural e refrigerante. Quer acrescentar algum?”. Esse texto não adiciona
        itens, não confirma preço ou disponibilidade e o pedido continua para conferência da equipe.
      </p>
    </fieldset>
  );
}
