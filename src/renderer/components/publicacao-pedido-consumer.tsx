import { useEffect, useState } from 'react';
import type { PedidoAtendimentoOperacional } from '@contracts/pedidos-atendimento';
import type { EstadoCatalogoConsumer } from '@contracts/catalogo-exportado-consumer';
import type {
  EntradaPublicacaoAtendimentoConsumer,
  EstadoPublicacaoAtendimentoConsumer,
  ResumoPublicacaoAtendimentoConsumer,
} from '@contracts/publicacao-atendimento-consumer';

type Formulario = Readonly<{ taxa: string; previsao: string; metodo: string }>;
const VAZIO: Formulario = { taxa: '', previsao: '', metodo: '' };

export function PublicacaoPedidoConsumer({
  item,
}: Readonly<{ item: PedidoAtendimentoOperacional }>): React.JSX.Element {
  const {
    catalogo,
    publicacao,
    carregado,
    definirCarregado,
    definirPublicacao,
    definirMensagem,
    mensagem,
  } = useEstadoInicial(item.pedido.id);
  const [formulario, definirFormulario] = useState<Formulario>(VAZIO);
  const { previa, definirPrevia, ocupado, executar } = useExecucaoPublicacao({
    item,
    catalogo,
    formulario,
    definirPublicacao,
    definirMensagem,
  });
  return (
    <ConteudoPublicacaoConsumer
      carregado={carregado}
      publicacao={publicacao}
      mensagem={mensagem}
      motivoBloqueio={motivoBloqueioPedido(item)}
      catalogo={catalogo}
      formulario={formulario}
      ocupado={ocupado}
      previa={
        previa?.revisao === item.pedido.revisao && previa.catalogoSha256 === catalogo?.sha256
          ? previa
          : null
      }
      mudar={(novo) => {
        definirFormulario(novo);
        definirPrevia(null);
      }}
      executar={executar}
      atualizar={() => {
        void consultarPublicacao(
          item.pedido.id,
          definirPublicacao,
          definirMensagem,
          definirCarregado,
        );
      }}
    />
  );
}

function useExecucaoPublicacao({
  item,
  catalogo,
  formulario,
  definirPublicacao,
  definirMensagem,
}: Readonly<{
  item: PedidoAtendimentoOperacional;
  catalogo: EstadoCatalogoConsumer | null;
  formulario: Formulario;
  definirPublicacao: (valor: EstadoPublicacaoAtendimentoConsumer | null) => void;
  definirMensagem: (valor: string | null) => void;
}>) {
  const [previa, definirPrevia] = useState<ResumoPublicacaoAtendimentoConsumer | null>(null);
  const [ocupado, definirOcupado] = useState(false);
  async function executar(acao: 'preparar' | 'publicar'): Promise<void> {
    definirOcupado(true);
    definirMensagem(null);
    try {
      const entrada = montarEntrada(item, catalogo, formulario);
      if (acao === 'preparar') {
        const resultado = await window.painel.consumer.prepararPedido(entrada);
        if (resultado.ok) definirPrevia(resultado.valor);
        else definirMensagem(resultado.erro.mensagem);
      } else {
        const resultado = await window.painel.consumer.publicarPedido(entrada);
        if (resultado.ok) {
          definirPublicacao({
            pedidoExternoId: resultado.valor.pedidoExternoId,
            oferecidoEmMs: resultado.valor.oferecidoEmMs,
            consultadoEmMs: null,
          });
          definirMensagem('Pedido disponibilizado à API. Confirme a leitura no Consumer.');
        } else definirMensagem(resultado.erro.mensagem);
      }
    } catch {
      definirMensagem(
        'Confira taxa, previsão de entrega, pagamento e cardápio antes de continuar.',
      );
    } finally {
      definirOcupado(false);
    }
  }
  return { previa, definirPrevia, ocupado, executar };
}

function useEstadoInicial(id: string) {
  const [catalogo, definirCatalogo] = useState<EstadoCatalogoConsumer | null>(null);
  const [publicacao, definirPublicacao] = useState<EstadoPublicacaoAtendimentoConsumer | null>(
    null,
  );
  const [carregado, definirCarregado] = useState(false);
  const [mensagem, definirMensagem] = useState<string | null>(null);
  useEffect(() => {
    let ativo = true;
    void Promise.all([
      window.painel.consumer.estadoPedido(id),
      window.painel.consumer.estadoCatalogo(),
    ])
      .then(([pedido, cardapio]) => {
        if (!ativo) return;
        if (pedido.ok) definirPublicacao(pedido.valor);
        else definirMensagem(pedido.erro.mensagem);
        if (cardapio.ok) definirCatalogo(cardapio.valor);
        else definirMensagem(cardapio.erro.mensagem);
        definirCarregado(pedido.ok);
      })
      .catch(() => {
        if (ativo) definirMensagem('Não foi possível consultar a publicação Consumer.');
      });
    return () => {
      ativo = false;
    };
  }, [id]);
  return {
    catalogo,
    publicacao,
    carregado,
    definirCarregado,
    definirPublicacao,
    definirMensagem,
    mensagem,
  };
}

type PropriedadesConteudo = Readonly<{
  carregado: boolean;
  publicacao: EstadoPublicacaoAtendimentoConsumer | null;
  mensagem: string | null;
  motivoBloqueio: string | null;
  catalogo: EstadoCatalogoConsumer | null;
  formulario: Formulario;
  ocupado: boolean;
  previa: ResumoPublicacaoAtendimentoConsumer | null;
  mudar: (novo: Formulario) => void;
  executar: (acao: 'preparar' | 'publicar') => Promise<void>;
  atualizar: () => void;
}>;

function ConteudoPublicacaoConsumer(props: PropriedadesConteudo): React.JSX.Element {
  return (
    <div className="mt-3 rounded-md border border-border p-3 text-sm">
      <EstadoPublicacaoConsumer
        carregado={props.carregado}
        publicacao={props.publicacao}
        mensagem={props.mensagem}
      />
      <button className="botao-secundario mt-2" onClick={props.atualizar} type="button">
        Atualizar estado da publicação
      </button>
      {!props.publicacao && props.motivoBloqueio ? (
        <p className="mt-2 text-amber-700" role="status">
          {props.motivoBloqueio}
        </p>
      ) : null}
      {!props.publicacao && props.motivoBloqueio === null ? (
        <FormularioPublicacaoConsumer
          catalogo={props.catalogo}
          formulario={props.formulario}
          ocupado={props.ocupado}
          previa={props.previa}
          mudar={props.mudar}
          executar={props.executar}
        />
      ) : null}
    </div>
  );
}

async function consultarPublicacao(
  id: string,
  definirPublicacao: (valor: EstadoPublicacaoAtendimentoConsumer | null) => void,
  definirMensagem: (valor: string | null) => void,
  definirCarregado: (valor: boolean) => void,
): Promise<void> {
  try {
    const resultado = await window.painel.consumer.estadoPedido(id);
    if (resultado.ok) {
      definirPublicacao(resultado.valor);
      definirMensagem(null);
      definirCarregado(true);
    } else {
      definirMensagem(resultado.erro.mensagem);
      definirCarregado(false);
    }
  } catch {
    definirMensagem('Não foi possível consultar a publicação Consumer.');
    definirCarregado(false);
  }
}

function motivoBloqueioPedido(item: PedidoAtendimentoOperacional): string | null {
  const pedido = item.pedido;
  if (pedido.modalidade === 'retirada')
    return 'Retirada na loja ainda não pode ser publicada no Consumer. Para testar a integração atual, faça um novo pedido de restaurante com entrega.';
  if (pedido.setor !== 'restaurante')
    return 'Pedidos deste setor ainda exigem lançamento manual no Consumer.';
  if (item.concluidoEmMs !== undefined || pedido.estado === 'cancelado')
    return 'Pedido encerrado não pode ser publicado no Consumer.';
  if (pedido.modalidade !== 'entrega')
    return 'Confirme a modalidade de entrega antes de publicar no Consumer.';
  if (precisaRevisaoHumana(pedido))
    return 'Este pedido exige revisão humana e não pode ser publicado por este fluxo.';
  if (
    (pedido.estado === 'aguardando_revisao' && pedido.recebidoNaPrevia === true) ||
    pedido.estado === 'aprovado'
  )
    return null;
  return 'O pedido ainda não está pronto para publicação no Consumer.';
}

function precisaRevisaoHumana(pedido: PedidoAtendimentoOperacional['pedido']): boolean {
  return (
    pedido.requerAtendente === true ||
    pedido.liberadoManualmente === true ||
    (pedido.solicitacoesCliente?.length ?? 0) > 0
  );
}

function montarEntrada(
  item: PedidoAtendimentoOperacional,
  catalogo: EstadoCatalogoConsumer | null,
  formulario: Formulario,
): EntradaPublicacaoAtendimentoConsumer {
  const taxa = Number(formulario.taxa);
  const centavos = Math.round(taxa * 100);
  const data = new Date(formulario.previsao);
  if (
    !catalogo ||
    formulario.taxa.trim() === '' ||
    !Number.isFinite(taxa) ||
    taxa < 0 ||
    !Number.isSafeInteger(centavos) ||
    Math.abs(taxa * 100 - centavos) > 0.000001 ||
    Number.isNaN(data.getTime()) ||
    !['PIX', 'DEBIT', 'CREDIT', 'CASH'].includes(formulario.metodo)
  )
    throw new Error('Conferência incompleta.');
  return {
    id: item.pedido.id,
    revisao: item.pedido.revisao,
    catalogoSha256: catalogo.sha256,
    taxaEntregaCentavos: centavos,
    previsaoEntregaEm: data.toISOString(),
    metodoPagamento: formulario.metodo as EntradaPublicacaoAtendimentoConsumer['metodoPagamento'],
  };
}

function EstadoPublicacaoConsumer({
  carregado,
  publicacao,
  mensagem,
}: Readonly<{
  carregado: boolean;
  publicacao: EstadoPublicacaoAtendimentoConsumer | null;
  mensagem: string | null;
}>): React.JSX.Element {
  return (
    <>
      <p className="font-medium">
        {publicacao
          ? publicacao.consultadoEmMs
            ? 'Consumer consultou os detalhes deste pedido'
            : 'Pedido disponibilizado à API do Consumer; leitura pendente'
          : carregado
            ? 'Consumer: pedido ainda não publicado'
            : mensagem
              ? 'Estado da publicação Consumer não confirmado'
              : 'Consultando publicação Consumer...'}
      </p>
      {publicacao ? (
        <p className="mt-1 text-xs text-muted-foreground">
          ID externo: {publicacao.pedidoExternoId} · oferecido em{' '}
          {new Date(publicacao.oferecidoEmMs).toLocaleString('pt-BR')}
        </p>
      ) : null}
      {mensagem ? (
        <p className="mt-2" role="status">
          {mensagem}
        </p>
      ) : null}
    </>
  );
}

function FormularioPublicacaoConsumer({
  catalogo,
  formulario,
  ocupado,
  previa,
  mudar,
  executar,
}: Readonly<{
  catalogo: EstadoCatalogoConsumer | null;
  formulario: Formulario;
  ocupado: boolean;
  previa: ResumoPublicacaoAtendimentoConsumer | null;
  mudar: (valor: Formulario) => void;
  executar: (acao: 'preparar' | 'publicar') => Promise<void>;
}>): React.JSX.Element {
  if (!catalogo)
    return (
      <p className="mt-2">Importe o cardápio exportado em Fonte Consumer antes de publicar.</p>
    );
  return (
    <div className="mt-3 grid gap-3">
      <p>
        Conferência manual para teste: restaurante com entrega. A publicação usa os preços da
        planilha.
      </p>
      <CamposPublicacaoConsumer formulario={formulario} mudar={mudar} />
      <button
        className="botao-secundario"
        disabled={ocupado}
        onClick={() => void executar('preparar')}
        type="button"
      >
        Conferir códigos e valores
      </button>
      {previa ? (
        <PreviaPublicacaoConsumer previa={previa} ocupado={ocupado} executar={executar} />
      ) : null}
    </div>
  );
}

function CamposPublicacaoConsumer({
  formulario,
  mudar,
}: Readonly<{
  formulario: Formulario;
  mudar: (valor: Formulario) => void;
}>): React.JSX.Element {
  return (
    <>
      <label>
        Taxa de entrega confirmada (R$)
        <input
          className="mt-1 block rounded-md border border-input bg-background p-2"
          min="0"
          onChange={(evento) => {
            mudar({ ...formulario, taxa: evento.target.value });
          }}
          step="0.01"
          type="number"
          value={formulario.taxa}
        />
      </label>
      <label>
        Previsão de entrega confirmada
        <input
          className="mt-1 block rounded-md border border-input bg-background p-2"
          onChange={(evento) => {
            mudar({ ...formulario, previsao: evento.target.value });
          }}
          type="datetime-local"
          value={formulario.previsao}
        />
      </label>
      <label>
        Forma de pagamento confirmada
        <select
          className="mt-1 block rounded-md border border-input bg-background p-2"
          onChange={(evento) => {
            mudar({ ...formulario, metodo: evento.target.value });
          }}
          value={formulario.metodo}
        >
          <option value="">Selecione</option>
          <option value="PIX">PIX</option>
          <option value="DEBIT">Débito</option>
          <option value="CREDIT">Crédito</option>
          <option value="CASH">Dinheiro</option>
        </select>
      </label>
    </>
  );
}

function PreviaPublicacaoConsumer({
  previa,
  ocupado,
  executar,
}: Readonly<{
  previa: ResumoPublicacaoAtendimentoConsumer;
  ocupado: boolean;
  executar: (acao: 'preparar' | 'publicar') => Promise<void>;
}>): React.JSX.Element {
  const dinheiro = (centavos: number) =>
    (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return (
    <div className="rounded-md border border-amber-500/50 p-3">
      <p className="font-medium">Confira antes de disponibilizar ao Consumer</p>
      <p className="mt-1">Cliente: {previa.cliente}</p>
      <p>Endereço: {previa.endereco}</p>
      <ul className="mt-2 list-inside list-disc">
        {previa.produtos.map((produto, indice) => (
          <li key={indice}>
            {produto.quantidade}× {produto.nome} · código {produto.codigo} ·{' '}
            {dinheiro(produto.precoUnitarioCentavos)} cada
          </li>
        ))}
      </ul>
      <p className="mt-2">
        Produtos {dinheiro(previa.subtotalCentavos)} + entrega{' '}
        {dinheiro(previa.taxaEntregaCentavos)} = <strong>{dinheiro(previa.totalCentavos)}</strong>
      </p>
      <p>Pagamento: {previa.metodoPagamento} · a receber</p>
      <button
        className="botao-primario mt-3"
        disabled={ocupado}
        onClick={() => void executar('publicar')}
        type="button"
      >
        Confirmar envio para o Consumer
      </button>
    </div>
  );
}
