import type { EntradaEdicaoPedido } from '@contracts/gestao-pedidos-atendimento';
type Alteracoes = EntradaEdicaoPedido['alteracoes'];
type CamposEdicao = Readonly<{
  alteracoes: Alteracoes;
  alterar: <K extends keyof Alteracoes>(campo: K, valor: Alteracoes[K]) => void;
}>;

export function CamposEntregaPedido({
  editor,
  enderecoParcial,
}: Readonly<{
  editor: CamposEdicao;
  enderecoParcial?: string | undefined;
}>): React.JSX.Element {
  const { alteracoes, alterar } = editor;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <AvisoEnderecoParcial endereco={enderecoParcial} />
      <label className="campo">
        Modalidade
        <select
          className="entrada"
          value={alteracoes.modalidade ?? ''}
          onChange={(e) => {
            const valor = e.target.value;
            alterar(
              'modalidade',
              valor === 'entrega' || valor === 'retirada' || valor === 'local' ? valor : null,
            );
          }}
        >
          <option value="">Escolha a modalidade</option>
          <option value="entrega">Entrega</option>
          <option value="retirada">Retirada</option>
          <option value="local">Consumo no local</option>
        </select>
      </label>
      <label className="campo">
        Endereço de entrega
        <input
          className="entrada"
          value={alteracoes.endereco}
          maxLength={240}
          onChange={(e) => {
            alterar('endereco', e.target.value);
          }}
        />
      </label>
      <CampoPagamentoPedido alteracoes={alteracoes} alterar={alterar} />
      <CampoTrocoPedido alteracoes={alteracoes} alterar={alterar} />
      <label className="campo sm:col-span-2">
        Observações gerais
        <input
          className="entrada"
          value={alteracoes.observacoes}
          maxLength={400}
          onChange={(e) => {
            alterar('observacoes', e.target.value);
          }}
        />
      </label>
    </div>
  );
}
function AvisoEnderecoParcial({
  endereco,
}: Readonly<{ endereco: string | undefined }>): React.JSX.Element | null {
  return endereco ? (
    <p className="text-sm sm:col-span-2">
      Endereço parcial recebido: {endereco}. Complete o endereço de entrega antes de salvar.
    </p>
  ) : null;
}
function CampoPagamentoPedido({ alteracoes, alterar }: CamposEdicao): React.JSX.Element {
  return (
    <label className="campo sm:col-span-2">
      Forma de pagamento escolhida (não confirma recebimento)
      <select
        className="entrada"
        value={alteracoes.formaPagamento ?? ''}
        onChange={(e) => {
          const valor = e.target.value;
          if (valor !== alteracoes.formaPagamento) alterar('troco', '');
          alterar(
            'formaPagamento',
            valor === 'pix' ||
              valor === 'debito' ||
              valor === 'credito' ||
              valor === 'dinheiro' ||
              valor === 'maquininha'
              ? valor
              : null,
          );
        }}
      >
        <option value="">Confira com o cliente</option>
        <option value="pix">PIX</option>
        <option value="debito">Débito</option>
        <option value="credito">Crédito</option>
        <option value="dinheiro">Dinheiro</option>
        <option value="maquininha">Maquininha · cartão ou PIX</option>
      </select>
    </label>
  );
}

function CampoTrocoPedido({ alteracoes, alterar }: CamposEdicao): React.JSX.Element | null {
  return alteracoes.formaPagamento === 'dinheiro' ? (
    <label className="campo sm:col-span-2">
      Troco informado pelo cliente (sem calcular valores)
      <input
        className="entrada"
        maxLength={80}
        value={alteracoes.troco ?? ''}
        placeholder="Não informado, sem troco ou troco para R$ 50,00"
        onChange={(e) => {
          alterar('troco', e.target.value);
        }}
      />
    </label>
  ) : null;
}
