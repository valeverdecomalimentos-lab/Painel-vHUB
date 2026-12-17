import type { PratoCardapio } from './pratos-cardapio';
import type { RecebimentoPedido } from './recebimento-pedido';

export type EtapaPedido =
  | 'setor'
  | 'lista_hortifruti'
  | 'prato'
  | 'quantidade'
  | 'formato'
  | 'guarnicao'
  | 'salada'
  | 'observacao_item'
  | 'mais_itens'
  | 'modalidade'
  | 'endereco'
  | 'pagamento'
  | 'troco'
  | 'observacao_pedido'
  | 'confirmacao';
export type ModalidadePedido = 'entrega' | 'retirada' | 'local';
export type FormaPagamentoPedido = 'pix' | 'debito' | 'credito' | 'dinheiro' | 'maquininha';
export type ItemPedidoAssistido = Readonly<{
  prato: PratoCardapio;
  quantidade: number | null;
  formato: string | null;
  guarnicao: string | null;
  salada: string | null;
  observacoes: string;
}>;
export type PedidoAssistido = RecebimentoPedido &
  Readonly<{
    id: string;
    revisao: number;
    dataCardapio: string;
    etapa: EtapaPedido;
    estado: 'rascunho' | 'aguardando_revisao' | 'aprovado' | 'cancelado';
    itens: readonly ItemPedidoAssistido[];
    modalidade: ModalidadePedido | null;
    endereco: string;
    formaPagamento?: FormaPagamentoPedido | null;
    liberadoManualmente?: true;
    somenteQuentinhas?: true;
    pagamentoNaRetirada?: true;
    quantidadePendente?: number;
    itemEmMontagem?: number;
    tentativasSemAvanco?: number;
    esclarecimentoPendente?: true;
    enderecoPendente?: string;
    troco?: string;
    enderecoCadastrado?: Readonly<{ validaAteEmMs: number; sessaoCanalId: string }>;
    observacoes: string;
    atualizadoEmMs: number;
    setor?: 'a_definir' | 'restaurante' | 'hortifruti';
    listaHortifruti?: string;
    listaHortifrutiOrganizada?: string;
    solicitacaoInicial?: string;
  }>;
export type AvancoPedido = Readonly<{
  pedido: PedidoAssistido;
  texto: string;
  exigeHumano: boolean;
  esclarecimentoNecessario?: true;
}>;
