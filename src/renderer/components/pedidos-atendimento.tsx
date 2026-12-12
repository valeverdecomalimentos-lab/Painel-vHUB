import { useState } from 'react';
import {
  pedidoTemConteudo,
  type PedidoAtendimentoOperacional,
} from '@contracts/pedidos-atendimento';
import { rotuloContatoAtendimento } from '@contracts/identidade-contato-atendimento';
import {
  APRESENTACAO_GRUPOS_PEDIDOS,
  useListaPedidosAtendimento,
} from './lista-pedidos-atendimento';
import { EditorPedidoHumano } from './editor-pedido-humano';
import { PreviaComanda } from './previa-comanda';
import { EncerramentoPedido } from './encerramento-pedido';
import { JanelaDetalhes } from './janela-detalhes';
import { ResumoCozinha } from './resumo-cozinha';

export function PedidosAtendimento(): React.JSX.Element {
  const lista = useListaPedidosAtendimento();
  return (
    <section
      className="painel-operacional min-w-0 rounded-xl border border-border p-4 sm:p-6"
      aria-labelledby="pedidos-atendimento-titulo"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="pedidos-atendimento-titulo" className="text-xl font-semibold">
          Pedidos e cozinha
        </h2>
        <button
          className="botao-secundario"
          type="button"
          disabled={lista.ocupado}
          onClick={() => {
            void lista.atualizar();
          }}
        >
          Atualizar pedidos
        </button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        {APRESENTACAO_GRUPOS_PEDIDOS[lista.grupo].descricao}
      </p>
      <GruposPedidos lista={lista} />
      {lista.mensagem ? (
        <p role="status" className="mt-3 text-sm">
          {lista.mensagem}
        </p>
      ) : null}
      {!lista.itens.length ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {APRESENTACAO_GRUPOS_PEDIDOS[lista.grupo].vazio}
        </p>
      ) : null}
      <div className="mt-5 grid min-w-0 gap-6">
        {lista.itens.map((item) => (
          <RevisaoPedido
            key={item.pedido.id}
            item={item}
            atualizar={lista.atualizar}
            emConferencia={lista.grupo === 'conferencia'}
          />
        ))}
      </div>
      <PaginacaoPedidos lista={lista} />
    </section>
  );
}
function GruposPedidos({
  lista,
}: Readonly<{ lista: ReturnType<typeof useListaPedidosAtendimento> }>): React.JSX.Element {
  return (
    <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Situação dos pedidos">
      {(['cozinha', 'conferencia', 'rascunhos', 'concluidos'] as const).map((grupo) => (
        <button
          className="filtro-pedidos"
          type="button"
          key={grupo}
          aria-pressed={lista.grupo === grupo}
          disabled={lista.ocupado}
          onClick={() => {
            lista.definirGrupo(grupo);
          }}
        >
          {APRESENTACAO_GRUPOS_PEDIDOS[grupo].nome}
        </button>
      ))}
    </div>
  );
}
function PaginacaoPedidos({
  lista,
}: Readonly<{ lista: ReturnType<typeof useListaPedidosAtendimento> }>): React.JSX.Element {
  return (
    <>
      {lista.temMais ? (
        <button
          className="botao-secundario mt-4"
          type="button"
          disabled={lista.ocupado}
          onClick={() => {
            void lista.carregarMais();
          }}
        >
          Carregar mais pedidos
        </button>
      ) : null}
      {lista.paginada ? (
        <p className="mt-2 text-xs">
          Atualização automática pausada nesta paginação. Atualizar pedidos volta à primeira página.
        </p>
      ) : null}
    </>
  );
}
function RevisaoPedido({
  item,
  atualizar,
  emConferencia,
}: Readonly<{
  item: PedidoAtendimentoOperacional;
  atualizar: () => Promise<void>;
  emConferencia: boolean;
}>): React.JSX.Element {
  const [editando, editar] = useState(false);
  const encerrado = item.concluidoEmMs !== undefined || item.pedido.estado === 'cancelado';
  const operacao = useOperacaoPedido(item, atualizar);
  return (
    <article
      className="cartao-pedido"
      data-situacao={item.concluidoEmMs !== undefined ? 'concluido' : item.pedido.estado}
    >
      <ResumoPedido item={item} emConferencia={emConferencia} />
      {!encerrado ? (
        <div className="acoes-pedido-cozinha">
          <AcoesRevisaoPedido item={item} operacao={operacao} emConferencia={emConferencia} />
          <MaisAcoesPedido
            item={item}
            operacao={operacao}
            editar={() => {
              editar(true);
            }}
          />
        </div>
      ) : null}
      {editando && !encerrado ? (
        <JanelaDetalhes
          titulo="Editar pedido"
          aoFechar={() => {
            editar(false);
          }}
        >
          <EditorPedidoHumano
            item={item}
            aoCancelar={() => {
              editar(false);
            }}
            aoSalvar={async () => {
              editar(false);
              await atualizar();
            }}
          />
        </JanelaDetalhes>
      ) : null}
      {operacao.mensagem ? (
        <p className="mt-2 text-sm" role="status">
          {operacao.mensagem}
        </p>
      ) : null}
    </article>
  );
}
function MaisAcoesPedido({
  item,
  operacao,
  editar,
}: Readonly<{
  item: PedidoAtendimentoOperacional;
  operacao: ReturnType<typeof useOperacaoPedido>;
  editar: () => void;
}>): React.JSX.Element {
  return (
    <details className="mais-acoes-pedido">
      <summary>Mais ações</summary>
      <div className="conteudo-acoes-pedido">
        <button
          className="botao-secundario"
          type="button"
          disabled={operacao.ocupado}
          onClick={editar}
        >
          Editar pedido
        </button>
        <AcoesComandaPedido item={item} operacao={operacao} />
        {['rascunho', 'aguardando_revisao'].includes(item.pedido.estado) ? (
          <EncerramentoPedido
            key={`${String(item.pedido.revisao)}:${String(item.conversaSuspensa?.ultimaInteracaoEmMs)}`}
            item={item}
            acao="cancelar"
            ocupado={operacao.ocupado}
            aoConfirmar={() => operacao.executar('cancelar')}
          />
        ) : null}
      </div>
    </details>
  );
}
function AcoesComandaPedido({
  item,
  operacao,
}: Readonly<{
  item: PedidoAtendimentoOperacional;
  operacao: ReturnType<typeof useOperacaoPedido>;
}>): React.JSX.Element | null {
  return (['rascunho', 'aprovado'].includes(item.pedido.estado) || item.pedido.recebidoNaPrevia) &&
    pedidoTemConteudo(item.pedido) ? (
    <>
      <PreviaComanda
        key={`previa-${String(item.pedido.revisao)}`}
        id={item.pedido.id}
        revisao={item.pedido.revisao}
      />
      {item.pedido.estado === 'aprovado' ? (
        <EncerramentoPedido
          key={`${String(item.pedido.revisao)}:${String(item.conversaSuspensa?.ultimaInteracaoEmMs)}`}
          item={item}
          acao="concluir"
          ocupado={operacao.ocupado}
          aoConfirmar={() => operacao.executar('concluir')}
        />
      ) : null}
    </>
  ) : null;
}
function ResumoPedido({
  item,
  emConferencia,
}: Readonly<{ item: PedidoAtendimentoOperacional; emConferencia: boolean }>): React.JSX.Element {
  return (
    <>
      <div className="cabecalho-pedido">
        <h3 className="min-w-0 break-words text-lg font-bold">
          Cliente: {rotuloContatoAtendimento(item.contatoId, item.identidade)}
        </h3>
        <span className="selo-operacional selo-pedido">
          {item.concluidoEmMs !== undefined
            ? 'Concluído'
            : emConferencia || item.pedido.requerAtendente
              ? 'Conferência obrigatória'
              : item.pedido.producaoEmMs !== undefined
                ? 'Em produção · comanda na fila da impressora local'
                : item.pedido.recebidoNaPrevia
                  ? 'Recebido · pronto para imprimir'
                  : ROTULOS[item.pedido.estado]}
        </span>
      </div>
      {item.identidade?.nome && item.identidade.telefone ? (
        <p className="mt-1 text-sm">WhatsApp: {item.identidade.telefone}</p>
      ) : null}
      <p className="mt-2 text-sm text-amber-800 dark:text-amber-300">
        Consumer: pedido não enviado. A API local cadastrada apenas testa a conexão; a publicação de
        pedidos ainda não está habilitada.
      </p>
      <ResumoCozinha pedido={item.pedido} />
      {item.pedido.estado === 'rascunho' ? (
        <p className="mt-2 text-sm text-muted-foreground">
          Em montagem. Campos pendentes continuam identificados na impressão do rascunho.
        </p>
      ) : null}
    </>
  );
}
function useOperacaoPedido(item: PedidoAtendimentoOperacional, atualizar: () => Promise<void>) {
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  async function executar(
    acao:
      | 'aprovar'
      | 'cancelar'
      | 'imprimirRascunho'
      | 'imprimirAprovado'
      | 'imprimirRecebido'
      | 'concluir',
  ): Promise<void> {
    setOcupado(true);
    setMensagem(null);
    try {
      if (
        acao === 'imprimirRascunho' ||
        acao === 'imprimirAprovado' ||
        acao === 'imprimirRecebido'
      ) {
        const r = await window.painel.pedidos.imprimir({
          id: item.pedido.id,
          revisao: item.pedido.revisao,
          acao:
            acao === 'imprimirRascunho'
              ? 'rascunho'
              : acao === 'imprimirRecebido'
                ? 'recebido'
                : 'aprovado',
        });
        setMensagem(
          r.ok
            ? r.valor.estado === 'cancelada'
              ? 'Impressão cancelada.'
              : 'Solicitação aceita pela fila da impressora local; não enviada ao Consumer. Confira o papel antes de repetir.'
            : r.erro.mensagem,
        );
        if (r.ok && r.valor.estado !== 'cancelada') await atualizar();
      } else {
        const r = await window.painel.pedidos.revisar({
          id: item.pedido.id,
          revisao: item.pedido.revisao,
          acao,
        });
        if (r.ok) await atualizar();
        else setMensagem(r.erro.mensagem);
      }
    } catch {
      setMensagem('Operação não confirmada. Atualize o pedido e confira a fila antes de repetir.');
    } finally {
      setOcupado(false);
    }
  }
  return { ocupado, mensagem, executar };
}
function AcoesRevisaoPedido({
  item,
  operacao,
  emConferencia,
}: Readonly<{
  item: PedidoAtendimentoOperacional;
  operacao: ReturnType<typeof useOperacaoPedido>;
  emConferencia: boolean;
}>): React.JSX.Element {
  const { ocupado, executar } = operacao;
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {(emConferencia ||
        item.pedido.estado === 'aguardando_revisao' ||
        item.pedido.requerAtendente) &&
      (emConferencia || !item.pedido.recebidoNaPrevia || item.pedido.requerAtendente) &&
      pedidoTemConteudo(item.pedido) ? (
        <button
          className="botao-primario"
          disabled={ocupado}
          type="button"
          onClick={() => {
            void executar('aprovar');
          }}
        >
          Aprovar pedido para cozinha
        </button>
      ) : null}
      {!emConferencia ? <BotaoImprimirPedido item={item} operacao={operacao} /> : null}
    </div>
  );
}
function BotaoImprimirPedido({
  item,
  operacao,
}: Readonly<{
  item: PedidoAtendimentoOperacional;
  operacao: ReturnType<typeof useOperacaoPedido>;
}>): React.JSX.Element | null {
  const rascunho = item.pedido.estado === 'rascunho' && pedidoTemConteudo(item.pedido);
  const aprovado = item.pedido.estado === 'aprovado';
  const recebido = item.pedido.recebidoNaPrevia && item.pedido.estado === 'aguardando_revisao';
  if (item.pedido.requerAtendente) return null;
  if (!rascunho && !aprovado && !recebido) return null;
  const acao = rascunho ? 'imprimirRascunho' : recebido ? 'imprimirRecebido' : 'imprimirAprovado';
  return (
    <button
      className={rascunho ? 'botao-secundario' : 'botao-primario'}
      disabled={operacao.ocupado}
      type="button"
      onClick={() => {
        void operacao.executar(acao);
      }}
    >
      {rascunho
        ? 'Imprimir rascunho para cozinha'
        : item.pedido.producaoEmMs !== undefined
          ? 'Reimprimir comanda'
          : 'Imprimir comanda'}
    </button>
  );
}
const ROTULOS = {
  rascunho: 'Em montagem',
  aguardando_revisao: 'Aguardando revisão da loja',
  aprovado: 'Aprovado pela loja',
  cancelado: 'Cancelado',
};
