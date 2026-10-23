import {
  rotuloPagamentoDoPedido,
  enderecoParaConferencia,
  type PedidoAtendimentoOperacional,
} from '@contracts/pedidos-atendimento';

type Pedido = PedidoAtendimentoOperacional['pedido'];

export function ResumoCozinha({ pedido }: Readonly<{ pedido: Pedido }>): React.JSX.Element {
  return (
    <div className="resumo-cozinha">
      {pedido.setor === 'hortifruti' ? (
        <p className="whitespace-pre-wrap break-words text-sm">
          {pedido.listaHortifrutiOrganizada ?? pedido.listaHortifruti}
        </p>
      ) : (
        <>
          <p className="text-xs font-medium text-muted-foreground">
            {pedido.itens.every((i) => i.quantidade !== null)
              ? `${String(pedido.itens.reduce((total, i) => total + (i.quantidade ?? 0), 0))} ${pedido.somenteQuentinhas ? 'quentinhas' : 'unidades'} · ${String(pedido.itens.length)} itens`
              : 'Quentinhas em montagem'}
          </p>
          <ol className="itens-cozinha" aria-label="Quentinhas do pedido">
            {pedido.itens.map((item, indice) => (
              <ItemCozinha key={indice} item={item} />
            ))}
          </ol>
        </>
      )}
      <DadosEntrega pedido={pedido} />
      {pedido.liberadoManualmente ? (
        <NotaPedido
          titulo="Liberação manual da loja"
          texto="Confira os dados pendentes antes do preparo e da entrega."
        />
      ) : null}
      {pedido.solicitacaoInicial ? (
        <NotaPedido texto={pedido.solicitacaoInicial} titulo="Solicitação inicial" />
      ) : null}
      {pedido.observacoes ? (
        <NotaPedido texto={pedido.observacoes} titulo="Observações do pedido" />
      ) : null}
      {(pedido.solicitacoesCliente ?? []).map((s, indice) => (
        <NotaPedido
          key={indice}
          texto={s.texto}
          titulo={
            s.aposImpressao
              ? 'Acréscimo após impressão · conferir'
              : 'Solicitação do cliente · conferir'
          }
        />
      ))}
    </div>
  );
}

function ItemCozinha({ item }: Readonly<{ item: Pedido['itens'][number] }>): React.JSX.Element {
  return (
    <li className="item-cozinha">
      <span
        className="quantidade-cozinha"
        aria-label={`${String(item.quantidade ?? '?')} unidades`}
      >
        {item.quantidade ?? '?'}×
      </span>
      <div className="min-w-0 flex-1">
        <p className="break-words font-semibold">
          {item.prato.nome}
          {item.formato && item.formato !== 'QT' ? ` · ${item.formato}` : ''}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {item.prato.acompanhamentos.join(' · ')}
        </p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {item.prato.incluiGuarnicao ? (
            <span>Guarnição: {item.guarnicao ?? 'a escolher'}</span>
          ) : null}
          <span>Salada: {item.salada ?? 'a escolher'}</span>
        </div>
        {item.observacoes ? (
          <NotaPedido texto={item.observacoes} titulo="Observação desta quentinha" />
        ) : null}
      </div>
    </li>
  );
}

function DadosEntrega({ pedido }: Readonly<{ pedido: Pedido }>): React.JSX.Element {
  const modalidade =
    pedido.modalidade === 'retirada'
      ? 'Retirada na loja'
      : pedido.modalidade === 'entrega'
        ? 'Entrega'
        : pedido.modalidade === 'local'
          ? 'No local'
          : 'Recebimento a informar';
  const pagamento = pedido.formaPagamento
    ? {
        pix: 'PIX',
        debito: 'Débito',
        credito: 'Crédito',
        dinheiro: 'Dinheiro',
        maquininha: 'Cartão ou PIX',
      }[pedido.formaPagamento]
    : rotuloPagamentoDoPedido(pedido);
  return (
    <div className="dados-entrega-cozinha">
      <span className="font-medium">{modalidade}</span>
      <span>{pagamento} · a conferir</span>
      {pedido.modalidade === 'entrega' || pedido.enderecoPendente ? (
        <p className="basis-full break-words">
          {enderecoParaConferencia(pedido) || 'Endereço a informar'}
        </p>
      ) : null}
      {pedido.formaPagamento === 'dinheiro' ? (
        <p className="basis-full font-semibold">
          Troco: {pedido.troco?.trim() ? pedido.troco : 'a informar'}
        </p>
      ) : null}
    </div>
  );
}

function NotaPedido({
  texto,
  titulo,
}: Readonly<{ texto: string; titulo: string }>): React.JSX.Element {
  return (
    <div className="observacao-destacada nota-cozinha">
      <p className="text-xs font-semibold">{titulo}</p>
      <p className="mt-1 break-words text-sm">{texto}</p>
    </div>
  );
}
