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
      <legend className="px-2 text-sm font-medium">Publicação diária e pedidos</legend>
      <label className="block text-sm" htmlFor="data-cardapio">
        Data do cardápio e das opções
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
      <label className="mt-3 block text-sm" htmlFor="opcoes-pedidos-dia">
        Opções e regras de pedidos do dia
      </label>
      <textarea
        className="mt-2 min-h-40 w-full rounded border border-input bg-background p-2 text-sm"
        id="opcoes-pedidos-dia"
        maxLength={3000}
        value={valor.opcoesPedidos}
        onChange={(e) => {
          onChange({ ...valor, opcoesPedidos: e.target.value });
        }}
        placeholder="Cadastre QT, EX e RF, os pratos e preços de hoje, quais incluem fritas ou aipim e as opções de salada. Informe unidades/kg, tamanhos e sabores. Especifique quais bebidas são para entrega ou consumo local."
      />
      <p className="mt-2 text-xs text-muted-foreground">
        Estas opções orientam a resposta de delivery. O pedido, o preço final e a disponibilidade
        dependem de confirmação humana. Sem data, o cardápio não é publicado.
      </p>
      {valor.data === '' || valor.data === hoje ? null : (
        <p className="mt-2 text-sm" role="status">
          Esta publicação não é de hoje e não será enviada aos clientes agora.
        </p>
      )}
    </fieldset>
  );
}
