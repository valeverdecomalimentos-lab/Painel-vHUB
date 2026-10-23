import type { PedidoAtendimentoOperacional } from '../../src/contracts/pedidos-atendimento';

export const snapshotVisual = {
  checksumAbreviado: 'a'.repeat(12),
  extraidoEm: '2026-10-15T09:00:00.000Z',
  id: 1,
  importadoEm: '2026-10-15T10:00:00.000Z',
};
export const clientesVisuais = [
  'Ana Sintética',
  'Bruna Sintética',
  `Carlos ${'NomeExtenso'.repeat(9)}`,
].map((nome, indice) => ({
  ativo: true,
  celular: `551199999000${String(indice)}`,
  id: indice + 1,
  nome,
  saldoAtualContaCorrente: 10,
  whatsappId: null,
}));
export const produtosVisuais = ['Banana', 'Abacaxi', 'Tomate'].map((nome, indice) => ({
  ativo: true,
  categoria: 'Hortifruti',
  categoriaId: 1,
  estoqueAtual: 10,
  id: indice + 1,
  nome,
  precoVenda: 8.5,
}));
export const pedidosVisuais: readonly PedidoAtendimentoOperacional[] = [
  'rascunho',
  'aguardando_revisao',
  'aprovado',
  'concluido',
  'cancelado',
].map((estado, indice) => ({
  contatoId: `551199999000${String(indice)}`,
  identidade: {
    nome: `Cliente sintético ${String(indice + 1)}`,
    telefone: `551199999000${String(indice)}`,
  },
  ...(estado === 'concluido' ? { concluidoEmMs: 10 } : {}),
  pedido: {
    id: `pedido-visual-${String(indice)}`,
    revisao: 0,
    dataCardapio: '2026-10-15',
    etapa: 'confirmacao',
    estado:
      estado === 'concluido'
        ? 'aprovado'
        : (estado as PedidoAtendimentoOperacional['pedido']['estado']),
    modalidade: 'entrega',
    endereco: 'Rua de teste, 123',
    formaPagamento: 'pix',
    observacoes: 'Sem talheres. Conferir antes de preparar.',
    atualizadoEmMs: 1,
    itens: [
      {
        prato: {
          id: 'b',
          nome: 'Bisteca suína',
          publicado: true,
          acompanhamentos: ['Arroz', 'Feijão'],
          incluiGuarnicao: true,
          opcoesGuarnicao: ['Aipim frito'],
          opcoesSalada: ['Verde'],
        },
        quantidade: 2,
        formato: 'QT',
        guarnicao: 'Aipim frito',
        salada: 'Verde',
        observacoes: 'Feijão separado e sem cebola.',
      },
    ],
  },
}));
