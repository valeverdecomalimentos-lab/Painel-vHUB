import {
  criarConsultaConsumer,
  type ConsultaConsumer,
  type CampoConsultaConsumer,
} from './leitor-saida-isql';
import type { GrupoConsumer } from './contrato-schema-consumer';

export type ConsultaGrupoConsumer = Readonly<{
  grupo: GrupoConsumer;
  consulta: ConsultaConsumer;
}>;

const campos = (
  ...itens: readonly Readonly<[string, string, CampoConsultaConsumer['tipo']]>[]
): readonly CampoConsultaConsumer[] =>
  itens.map(([coluna, nome, tipo], indice) => ({
    alias: `F${String(indice + 1).padStart(3, '0')}`,
    coluna,
    nome,
    tipo,
  }));

export const CONSULTAS_GRUPOS_CONSUMER: readonly ConsultaGrupoConsumer[] = [
  {
    grupo: 'contatos',
    consulta: {
      tabela: 'CONTATOS',
      chave: 'id',
      campos: campos(
        ['CODIGO', 'id', 'inteiro'],
        ['NOME', 'nome', 'texto'],
        ['FONECELULAR', 'celular', 'texto'],
      ),
    },
  },
  {
    grupo: 'categorias',
    consulta: {
      tabela: 'ETIQUETAS',
      chave: 'id',
      campos: campos(['CODIGO', 'id', 'inteiro'], ['DESCRICAO', 'descricao', 'texto']),
    },
  },
  {
    grupo: 'produtos',
    consulta: {
      tabela: 'PRODUTOS',
      chave: 'id',
      campos: campos(
        ['CODIGO', 'id', 'inteiro'],
        ['NOME', 'nome', 'texto'],
        ['PRECOVENDA', 'precoVenda', 'numero'],
        ['ESTOQUEATUAL', 'estoqueAtual', 'numero'],
      ),
    },
  },
  {
    grupo: 'produtoDetalhes',
    consulta: {
      tabela: 'PRODUTODETALHE',
      chave: 'id',
      campos: campos(['CODIGO', 'id', 'inteiro'], ['CODIGOPRODUTO', 'produtoId', 'inteiro']),
    },
  },
  {
    grupo: 'origensPedido',
    consulta: {
      tabela: 'PEDIDOORIGEM',
      chave: 'id',
      campos: campos(['CODIGO', 'id', 'inteiro'], ['DESCRICAO', 'descricao', 'texto']),
    },
  },
  {
    grupo: 'pedidos',
    consulta: {
      tabela: 'PEDIDOS',
      chave: 'id',
      campos: campos(
        ['CODIGO', 'id', 'inteiro'],
        ['DATAFECHAMENTO', 'fechadoEm', 'data'],
        ['VALORTOTAL', 'valorTotal', 'numero'],
      ),
    },
  },
  {
    grupo: 'itensPedido',
    consulta: {
      tabela: 'ITENSPEDIDO',
      chave: 'id',
      campos: campos(
        ['CODIGO', 'id', 'inteiro'],
        ['CODIGOPEDIDO', 'pedidoId', 'inteiro'],
        ['QUANTIDADE', 'quantidade', 'numero'],
      ),
    },
  },
  {
    grupo: 'pagamentos',
    consulta: {
      tabela: 'PAGAMENTOS',
      chave: 'id',
      campos: campos(
        ['CODIGO', 'id', 'inteiro'],
        ['CODIGOPEDIDO', 'pedidoId', 'inteiro'],
        ['VALOR', 'valor', 'numero'],
      ),
    },
  },
  {
    grupo: 'formasPagamento',
    consulta: {
      tabela: 'FORMASPAGAMENTO',
      chave: 'id',
      campos: campos(['CODIGO', 'id', 'inteiro'], ['DESCRICAO', 'descricao', 'texto']),
    },
  },
  {
    grupo: 'contaCorrente',
    consulta: {
      tabela: 'CONTACORRENTE',
      chave: 'id',
      campos: campos(['CODIGO', 'id', 'inteiro'], ['CODIGOCLIENTE', 'clienteId', 'inteiro']),
    },
  },
  {
    grupo: 'entregas',
    consulta: {
      tabela: 'DELIVERY',
      chave: 'pedidoId',
      campos: campos(['CODIGOPEDIDO', 'pedidoId', 'inteiro']),
    },
  },
  {
    grupo: 'tiposEntrega',
    consulta: {
      tabela: 'TIPOENTREGA',
      chave: 'id',
      campos: campos(['CODIGO', 'id', 'inteiro'], ['DESCRICAO', 'descricao', 'texto']),
    },
  },
];

export function criarConsultasGruposConsumer(): Readonly<Record<GrupoConsumer, string>> {
  return Object.fromEntries(
    CONSULTAS_GRUPOS_CONSUMER.map(({ grupo, consulta }) => [
      grupo,
      criarConsultaConsumer(consulta),
    ]),
  ) as Record<GrupoConsumer, string>;
}
