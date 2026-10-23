import { useState } from 'react';
import type { PedidoAtendimentoOperacional } from '@contracts/pedidos-atendimento';

type Entrada = Readonly<{
  item: PedidoAtendimentoOperacional;
  acao: 'concluir' | 'cancelar';
  ocupado: boolean;
  aoConfirmar: () => Promise<void>;
}>;

export function EncerramentoPedido(entrada: Entrada): React.JSX.Element {
  const [aberta, abrir] = useState(false);
  return (
    <div className="mt-3">
      <button
        className="botao-secundario"
        type="button"
        disabled={entrada.ocupado}
        onClick={() => {
          abrir(!aberta);
        }}
      >
        {entrada.acao === 'concluir' ? 'Concluir pedido' : 'Cancelar rascunho'}
      </button>
      {aberta ? (
        <ConfirmacaoEncerramento
          {...entrada}
          fechar={() => {
            abrir(false);
          }}
        />
      ) : null}
    </div>
  );
}

function ConfirmacaoEncerramento({
  acao,
  ocupado,
  aoConfirmar,
  fechar,
}: Entrada & Readonly<{ fechar: () => void }>): React.JSX.Element {
  const conclusao = acao === 'concluir';
  async function executar(): Promise<void> {
    await aoConfirmar();
    fechar();
  }
  return (
    <div
      className="mt-3 rounded border border-border p-3"
      role="group"
      aria-label={conclusao ? 'Confirmar conclusão' : 'Confirmar cancelamento'}
    >
      <p className="text-sm">
        {conclusao
          ? 'O pedido irá para Concluídos'
          : 'O pedido será cancelado e irá para Concluídos'}
        , preservando o histórico. Não envia mensagem, cobra ou imprime.
      </p>
      <button
        className="botao-primario mt-3"
        type="button"
        disabled={ocupado}
        onClick={() => {
          void executar();
        }}
      >
        {`Confirmar ${conclusao ? 'conclusão' : 'cancelamento'} do pedido`}
      </button>
    </div>
  );
}
