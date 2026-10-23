import { useEffect, useState } from 'react';
import type { PedidoAtendimentoOperacional } from '@contracts/pedidos-atendimento';
import {
  validarEntradaEdicaoPedido,
  type EntradaEdicaoPedido,
} from '@contracts/gestao-pedidos-atendimento';
import type { PratoCardapio } from '@contracts/pratos-cardapio';
import { CamposEntregaPedido } from './campos-entrega-pedido';

type Alteracoes = EntradaEdicaoPedido['alteracoes'];
type Item = Alteracoes['itens'][number];
type EntradaEditor = Readonly<{
  item: PedidoAtendimentoOperacional;
  aoSalvar: () => Promise<void>;
  aoCancelar: () => void;
}>;
export function EditorPedidoHumano({
  item,
  aoSalvar,
  aoCancelar,
}: EntradaEditor): React.JSX.Element {
  const editor = useEditorPedidoHumano(item, aoSalvar);
  return (
    <section
      className="mt-4 rounded border border-border bg-background p-4"
      aria-label="Edição humana do pedido"
    >
      <h4 className="font-semibold">Editar pedido com o cliente</h4>
      <p className="mt-2 text-sm">
        Salvar suspende o bot nesta conversa e exige nova aprovação. Não altera preços, recebimentos
        ou Consumer. Se uma via já foi impressa, avise a cozinha e confira antes de imprimir uma
        correção.
      </p>
      {item.pedido.revisao !== editor.base.revisao ? (
        <p role="alert" className="mt-2">
          O pedido mudou. Seu rascunho foi preservado; feche e reabra a edição para conferir a
          versão atual.
        </p>
      ) : null}
      <CamposEditorPedido editor={editor} item={item} aoCancelar={aoCancelar} />
      {editor.mensagem ? (
        <p className="mt-2 text-sm" role="status">
          {editor.mensagem}
        </p>
      ) : null}
    </section>
  );
}
type EstadoEditor = ReturnType<typeof useEditorPedidoHumano>;
function CamposEditorPedido({
  editor,
  item,
  aoCancelar,
}: Readonly<{
  editor: EstadoEditor;
  item: PedidoAtendimentoOperacional;
  aoCancelar: () => void;
}>): React.JSX.Element {
  return (
    <fieldset disabled={editor.ocupado} className="mt-3 space-y-4">
      <ItensEditorPedido editor={editor} />
      <CamposEntregaPedido editor={editor} enderecoParcial={item.pedido.enderecoPendente} />
      <ConfirmacaoEditorPedido editor={editor} />
      <div className="flex flex-wrap gap-2">
        <button
          className="botao-primario"
          type="button"
          disabled={
            !editor.confirmado ||
            editor.motivo.trim().length < 3 ||
            item.pedido.revisao !== editor.base.revisao
          }
          onClick={() => {
            void editor.salvar();
          }}
        >
          Salvar alterações e revisar
        </button>
        <button className="botao-secundario" type="button" onClick={aoCancelar}>
          Descartar edição
        </button>
      </div>
    </fieldset>
  );
}
function ItensEditorPedido({ editor }: Readonly<{ editor: EstadoEditor }>): React.JSX.Element {
  if (editor.base.setor === 'hortifruti')
    return (
      <label className="campo">
        Lista de produtos do hortifruti
        <textarea
          className="entrada min-h-32"
          maxLength={2000}
          value={editor.alteracoes.listaHortifruti ?? ''}
          onChange={(e) => {
            editor.alterar('listaHortifruti', e.target.value);
          }}
        />
        <span className="text-xs">
          Texto original do cliente. Confira produtos, quantidades, unidades, preço e estoque antes
          de aprovar.
        </span>
      </label>
    );
  return (
    <>
      {editor.alteracoes.itens.map((i, indice) => (
        <EditorItemPedido
          key={indice}
          item={i}
          indice={indice}
          pratos={editor.pratos}
          alterar={(novo) => {
            editor.alterar(
              'itens',
              editor.alteracoes.itens.map((anterior, n) => (n === indice ? novo : anterior)),
            );
          }}
          remover={() => {
            editor.alterar(
              'itens',
              editor.alteracoes.itens.filter((_i, n) => n !== indice),
            );
          }}
        />
      ))}
      <button
        className="botao-secundario"
        type="button"
        disabled={editor.alteracoes.itens.length >= 8 || !editor.pratos.length}
        onClick={editor.adicionar}
      >
        Adicionar refeição
      </button>
    </>
  );
}
function ConfirmacaoEditorPedido({
  editor,
}: Readonly<{ editor: EstadoEditor }>): React.JSX.Element {
  return (
    <>
      <label className="campo">
        Motivo da alteração
        <input
          className="entrada"
          value={editor.motivo}
          maxLength={240}
          onChange={(e) => {
            editor.definirMotivo(e.target.value);
          }}
        />
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={editor.confirmado}
          onChange={(e) => {
            editor.confirmar(e.target.checked);
          }}
        />
        Conferi estas alterações com o cliente e assumo o atendimento humano.
      </label>
    </>
  );
}
function useEditorPedidoHumano(item: PedidoAtendimentoOperacional, aoSalvar: () => Promise<void>) {
  const [base] = useState(item.pedido);
  const [alteracoes, definirAlteracoes] = useState<Alteracoes>(() => alteracoesIniciais(base));
  const [motivo, definirMotivo] = useState('');
  const [confirmado, confirmar] = useState(false);
  const [ocupado, definirOcupado] = useState(false);
  const [mensagem, definirMensagem] = useState('');
  const pratos = usePratosEdicao(base.itens.map((i) => i.prato));
  function alterar<K extends keyof Alteracoes>(campo: K, valor: Alteracoes[K]): void {
    definirAlteracoes((anterior) => ({ ...anterior, [campo]: valor }));
    confirmar(false);
  }
  function adicionar(): void {
    const prato = pratos[0];
    if (prato) alterar('itens', [...alteracoes.itens, criarItem(prato)]);
  }
  async function salvar(): Promise<void> {
    definirOcupado(true);
    try {
      const entrada = validarEntradaEdicaoPedido({
        id: base.id,
        revisao: base.revisao,
        alteracoes,
        motivo,
        confirmado,
      });
      const r = await window.painel.pedidos.editar(entrada);
      if (r.ok) await aoSalvar();
      else definirMensagem(r.erro.mensagem);
    } catch {
      definirMensagem(
        'Edição não confirmada. Confira itens, opções, modalidade, endereço, forma de pagamento e revisão; não repita sem atualizar.',
      );
    } finally {
      definirOcupado(false);
    }
  }
  return {
    base,
    alteracoes,
    alterar,
    pratos,
    motivo,
    definirMotivo,
    confirmado,
    confirmar,
    ocupado,
    mensagem,
    adicionar,
    salvar,
  };
}
function usePratosEdicao(iniciais: readonly PratoCardapio[]) {
  const [pratosBase] = useState(iniciais);
  const [pratos, definirPratos] = useState(iniciais);
  useEffect(() => {
    let ativo = true;
    void window.painel.atendimento
      .configuracao()
      .then((r) => {
        if (ativo && r.ok) {
          const publicados = r.valor.publicacaoCardapio?.pratos?.filter((p) => p.publicado) ?? [];
          definirPratos((anteriores) =>
            Array.from(
              new Map([...publicados, ...anteriores].map((p) => [JSON.stringify(p), p])).values(),
            ),
          );
        }
      })
      .catch(() => {
        if (ativo) definirPratos(pratosBase);
      });
    return () => {
      ativo = false;
    };
  }, [pratosBase]);
  return pratos;
}
function EditorItemPedido({
  item,
  indice,
  pratos,
  alterar,
  remover,
}: Readonly<{
  item: Item;
  indice: number;
  pratos: readonly PratoCardapio[];
  alterar: (item: Item) => void;
  remover: () => void;
}>): React.JSX.Element {
  return (
    <fieldset className="rounded border border-border p-3">
      <legend className="px-2 font-medium">Refeição {indice + 1}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <PratoItemPedido item={item} indice={indice} pratos={pratos} alterar={alterar} />
        <label className="campo">
          Quantidade da refeição {indice + 1}
          <input
            className="entrada"
            type="number"
            min={1}
            max={50}
            value={item.quantidade ?? ''}
            onChange={(e) => {
              alterar({
                ...item,
                quantidade: e.target.value === '' ? null : Number(e.target.value),
              });
            }}
          />
        </label>
        <label className="campo">
          Formato da refeição {indice + 1}
          <input
            className="entrada"
            value={item.formato ?? ''}
            maxLength={80}
            placeholder="QT, EX ou RF"
            onChange={(e) => {
              alterar({ ...item, formato: e.target.value });
            }}
          />
        </label>
        <EscolhasItemPedido item={item} indice={indice} alterar={alterar} />
      </div>
      <ObservacoesItemPedido item={item} indice={indice} alterar={alterar} />
      <button className="botao-secundario mt-3" type="button" onClick={remover}>
        Remover refeição {indice + 1}
      </button>
    </fieldset>
  );
}
function EscolhasItemPedido({
  item,
  indice,
  alterar,
}: Readonly<{ item: Item; indice: number; alterar: (item: Item) => void }>): React.JSX.Element {
  return (
    <>
      {(['guarnicao', 'salada'] as const).map((campo) =>
        campo === 'guarnicao' && !item.prato.incluiGuarnicao ? null : (
          <label className="campo" key={campo}>
            {campo === 'guarnicao' ? 'Guarnição' : 'Salada'} da refeição {indice + 1}
            <select
              className="entrada"
              value={item[campo] ?? ''}
              onChange={(e) => {
                alterar({ ...item, [campo]: e.target.value || null });
              }}
            >
              <option value="">Escolha com o cliente</option>
              {(campo === 'guarnicao' ? item.prato.opcoesGuarnicao : item.prato.opcoesSalada).map(
                (opcao) => (
                  <option key={opcao} value={opcao}>
                    {opcao}
                  </option>
                ),
              )}
            </select>
          </label>
        ),
      )}
    </>
  );
}
function criarItem(prato: PratoCardapio): Item {
  return { prato, quantidade: 1, formato: 'QT', guarnicao: null, salada: null, observacoes: '' };
}
function PratoItemPedido({
  item,
  indice,
  pratos,
  alterar,
}: Readonly<{
  item: Item;
  indice: number;
  pratos: readonly PratoCardapio[];
  alterar: (item: Item) => void;
}>): React.JSX.Element {
  return (
    <label className="campo">
      Prato da refeição {indice + 1}
      <select
        className="entrada"
        value={JSON.stringify(item.prato)}
        onChange={(e) => {
          const prato = pratos.find((p) => JSON.stringify(p) === e.target.value);
          if (prato) alterar({ ...item, prato, guarnicao: null, salada: null });
        }}
      >
        {pratos.map((p, n) => (
          <option key={JSON.stringify(p)} value={JSON.stringify(p)}>
            {p.nome}
            {pratos.some((anterior, posicao) => posicao < n && anterior.id === p.id)
              ? ' — versão anterior do pedido'
              : ''}
          </option>
        ))}
      </select>
    </label>
  );
}
function ObservacoesItemPedido({
  item,
  indice,
  alterar,
}: Readonly<{ item: Item; indice: number; alterar: (item: Item) => void }>): React.JSX.Element {
  return (
    <label className="campo mt-3">
      Observações da refeição {indice + 1}
      <input
        className="entrada"
        value={item.observacoes}
        maxLength={240}
        onChange={(e) => {
          alterar({ ...item, observacoes: e.target.value });
        }}
      />
    </label>
  );
}

function alteracoesIniciais(base: PedidoAtendimentoOperacional['pedido']): Alteracoes {
  return {
    itens: base.itens,
    modalidade: base.modalidade,
    endereco: base.endereco,
    formaPagamento: base.formaPagamento ?? null,
    observacoes: base.observacoes,
    ...(base.troco === undefined ? {} : { troco: base.troco }),
    ...(base.setor === undefined ? {} : { setor: base.setor }),
    ...(base.listaHortifruti === undefined ? {} : { listaHortifruti: base.listaHortifruti }),
  };
}
