import {
  criarConsultaConsumer,
  type ConsultaConsumer,
  type CampoConsultaConsumer,
} from './leitor-saida-isql';
import type { GrupoConsumer } from './grupo-consumer';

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
        ['DATADELETE', 'excluidoEm', 'data'],
        ['DATADELETE', 'ativo', 'booleano'],
        ['SALDOATUALCONTACORRENTE', 'saldoAtualContaCorrente', 'numero'],
        ['NOME', 'nome', 'texto'],
        ['FONECELULAR', 'celular', 'texto'],
        ['WHATSAPPID', 'whatsappId', 'texto'],
        ['FONEPRINCIPAL', 'telefonePrincipal', 'texto'],
        ['FONERECADOS', 'telefoneRecados', 'texto'],
        ['ENDERECO', 'endereco', 'texto'],
        ['NUMERO', 'numero', 'texto'],
        ['BAIRRO', 'bairro', 'texto'],
        ['COMPLEMENTO', 'complemento', 'texto'],
        ['CIDADE', 'cidade', 'texto'],
        ['UF', 'uf', 'texto'],
        ['CEP', 'cep', 'texto'],
        ['REFERENCIA', 'referencia', 'texto'],
        ['DATAINSERT', 'criadoEm', 'data'],
      ),
    },
  },
  {
    grupo: 'categorias',
    consulta: {
      tabela: 'ETIQUETAS',
      chave: 'id',
      campos: campos(
        ['CODIGO', 'id', 'inteiro'],
        ['DATADELETE', 'excluidoEm', 'data'],
        ['DESCRICAO', 'descricao', 'texto'],
      ),
    },
  },
  {
    grupo: 'produtos',
    consulta: {
      tabela: 'PRODUTOS',
      chave: 'id',
      campos: campos(
        ['CODIGO', 'id', 'inteiro'],
        ['DESCONTINUADO', 'descontinuado', 'booleano'],
        ['CODIGOETIQUETA', 'categoriaId', 'inteiro'],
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
      campos: campos(
        ['CODIGO', 'id', 'inteiro'],
        ['CODIGOPRODUTO', 'produtoId', 'inteiro'],
        ['DATADELETE', 'excluidoEm', 'data'],
      ),
    },
  },
  {
    grupo: 'origensPedido',
    consulta: {
      tabela: 'PEDIDOORIGEM',
      chave: 'id',
      campos: campos(
        ['CODIGO', 'id', 'inteiro'],
        ['DATADELETE', 'excluidoEm', 'data'],
        ['DESCRICAO', 'descricao', 'texto'],
      ),
    },
  },
  {
    grupo: 'pedidos',
    consulta: {
      tabela: 'PEDIDOS',
      chave: 'id',
      campos: campos(
        ['CODIGO', 'id', 'inteiro'],
        ['CODIGOCONTATOCLIENTE', 'clienteId', 'inteiro'],
        ['CODIGOCONTATOFIADO', 'contatoFiadoId', 'inteiro'],
        ['DATAFECHAMENTO', 'fechadoEm', 'data'],
        ['VALORTOTAL', 'valorTotal', 'numero'],
        ['DATADELETE', 'excluidoEm', 'data'],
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
        ['CODIGOPRODUTO', 'produtoId', 'inteiro'],
        ['CODIGOPRODUTODETALHE', 'produtoDetalheId', 'inteiro'],
        ['QUANTIDADE', 'quantidade', 'numero'],
        ['VALORUNITARIO', 'valorUnitario', 'numero'],
        ['VALORTOTAL', 'valorTotal', 'numero'],
        ['NOMEPRODUTO', 'nomeProduto', 'texto'],
        ['DATADELETE', 'excluidoEm', 'data'],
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
        ['CODIGOCONTATO', 'contatoId', 'inteiro'],
        ['CODIGOFORMAPAGAMENTO', 'formaPagamentoId', 'inteiro'],
        ['VALOR', 'valor', 'numero'],
        ['DATADELETE', 'excluidoEm', 'data'],
      ),
    },
  },
  {
    grupo: 'formasPagamento',
    consulta: {
      tabela: 'FORMASPAGAMENTO',
      chave: 'id',
      campos: campos(
        ['CODIGO', 'id', 'inteiro'],
        ['ATIVO', 'ativo', 'booleano'],
        ['DATADELETE', 'excluidoEm', 'data'],
        ['DESCRICAO', 'descricao', 'texto'],
      ),
    },
  },
  {
    grupo: 'contaCorrente',
    consulta: {
      tabela: 'CONTACORRENTE',
      chave: 'id',
      campos: campos(
        ['CODIGO', 'id', 'inteiro'],
        ['CODIGOCLIENTE', 'clienteId', 'inteiro'],
        ['CODIGOPEDIDO', 'pedidoId', 'inteiro'],
        ['DATAHORA', 'ocorridoEm', 'data'],
        ['CREDITO', 'credito', 'numero'],
        ['DEBITO', 'debito', 'numero'],
        ['SALDOFINAL', 'saldoFinal', 'numero'],
      ),
    },
  },
  {
    grupo: 'entregas',
    consulta: {
      tabela: 'DELIVERY',
      chave: 'pedidoId',
      campos: campos(
        ['CODIGOPEDIDO', 'pedidoId', 'inteiro'],
        ['CODIGOCONTATO', 'contatoId', 'inteiro'],
        ['CODIGOTIPOENTREGA', 'tipoEntregaId', 'inteiro'],
        ['STATUS', 'status', 'texto'],
      ),
    },
  },
  {
    grupo: 'tiposEntrega',
    consulta: {
      tabela: 'TIPOENTREGA',
      chave: 'id',
      campos: campos(
        ['CODIGO', 'id', 'inteiro'],
        ['DATADELETE', 'excluidoEm', 'data'],
        ['DESCRICAO', 'descricao', 'texto'],
      ),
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
