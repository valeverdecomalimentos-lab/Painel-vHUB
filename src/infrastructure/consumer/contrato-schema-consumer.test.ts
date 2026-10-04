import { describe, expect, it } from 'vitest';
import {
  criarConsultaInventarioSchemaConsumer,
  lerInventarioSchemaConsumer,
  validarCompatibilidadeSchemaConsumer,
} from './contrato-schema-consumer';

describe('contrato de schema Consumer', () => {
  it('gera inventário somente de metadados Firebird', () => {
    const consulta = criarConsultaInventarioSchemaConsumer();

    expect(consulta).toContain('FROM RDB$RELATION_FIELDS RF');
    expect(consulta).not.toContain('FROM CONTATOS');
  });

  it('normaliza metadados e aprova os doze grupos do legado', () => {
    const tabelas = lerInventarioSchemaConsumer(
      [
        'TABELA CONTATOS',
        'COLUNA CODIGO',
        'TABELA CONTATOS',
        'COLUNA NOME',
        'TABELA CONTATOS',
        'COLUNA FONECELULAR',
        'TABELA ETIQUETAS',
        'COLUNA CODIGO',
        'TABELA ETIQUETAS',
        'COLUNA DESCRICAO',
        'TABELA PRODUTOS',
        'COLUNA CODIGO',
        'TABELA PRODUTOS',
        'COLUNA NOME',
        'TABELA PRODUTOS',
        'COLUNA PRECOVENDA',
        'TABELA PRODUTOS',
        'COLUNA ESTOQUEATUAL',
        'TABELA PRODUTODETALHE',
        'COLUNA CODIGO',
        'TABELA PRODUTODETALHE',
        'COLUNA CODIGOPRODUTO',
        'TABELA PEDIDOORIGEM',
        'COLUNA CODIGO',
        'TABELA PEDIDOORIGEM',
        'COLUNA DESCRICAO',
        'TABELA PEDIDOS',
        'COLUNA CODIGO',
        'TABELA PEDIDOS',
        'COLUNA DATAFECHAMENTO',
        'TABELA PEDIDOS',
        'COLUNA VALORTOTAL',
        'TABELA ITENSPEDIDO',
        'COLUNA CODIGO',
        'TABELA ITENSPEDIDO',
        'COLUNA CODIGOPEDIDO',
        'TABELA ITENSPEDIDO',
        'COLUNA QUANTIDADE',
        'TABELA PAGAMENTOS',
        'COLUNA CODIGO',
        'TABELA PAGAMENTOS',
        'COLUNA CODIGOPEDIDO',
        'TABELA PAGAMENTOS',
        'COLUNA VALOR',
        'TABELA FORMASPAGAMENTO',
        'COLUNA CODIGO',
        'TABELA FORMASPAGAMENTO',
        'COLUNA DESCRICAO',
        'TABELA CONTACORRENTE',
        'COLUNA CODIGO',
        'TABELA CONTACORRENTE',
        'COLUNA CODIGOCLIENTE',
        'TABELA DELIVERY',
        'COLUNA CODIGOPEDIDO',
        'TABELA TIPOENTREGA',
        'COLUNA CODIGO',
        'TABELA TIPOENTREGA',
        'COLUNA DESCRICAO',
      ].join('\n'),
    );

    expect(validarCompatibilidadeSchemaConsumer(tabelas)).toEqual({ compativel: true, faltas: [] });
  });

  it('recusa campo ausente sem inferir compatibilidade', () => {
    expect(
      validarCompatibilidadeSchemaConsumer([{ nome: 'CONTATOS', colunas: ['CODIGO'] }]),
    ).toMatchObject({
      compativel: false,
      faltas: expect.arrayContaining(['contatos:NOME', 'produtos:tabela']),
    });
  });
});
