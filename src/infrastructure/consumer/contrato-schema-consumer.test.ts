import { describe, expect, it } from 'vitest';
import {
  criarConsultaInventarioSchemaConsumer,
  lerInventarioSchemaConsumer,
  validarCompatibilidadeSchemaConsumer,
} from './contrato-schema-consumer';
import { CONSULTAS_GRUPOS_CONSUMER } from './consultas-consumer';

describe('contrato de schema Consumer', () => {
  it('gera inventário somente de metadados Firebird', () => {
    const consulta = criarConsultaInventarioSchemaConsumer();

    expect(consulta).toContain('FROM RDB$RELATION_FIELDS RF');
    expect(consulta).not.toContain('FROM CONTATOS');
  });

  it('normaliza metadados e aprova os doze grupos do legado', () => {
    const tabelas = lerInventarioSchemaConsumer(
      CONSULTAS_GRUPOS_CONSUMER.flatMap(({ consulta }) =>
        consulta.campos.flatMap((campo) => [`TABELA ${consulta.tabela}`, `COLUNA ${campo.coluna}`]),
      ).join('\n'),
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

  it('exige os vínculos que permitem reconciliar cliente, pedido e produto', () => {
    const requisitosSemVinculo = CONSULTAS_GRUPOS_CONSUMER.flatMap(({ consulta }) =>
      consulta.campos
        .filter((campo) => campo.coluna !== 'CODIGOCONTATOCLIENTE')
        .flatMap((campo) => [`TABELA ${consulta.tabela}`, `COLUNA ${campo.coluna}`]),
    ).join('\n');

    expect(
      validarCompatibilidadeSchemaConsumer(lerInventarioSchemaConsumer(requisitosSemVinculo)),
    ).toMatchObject({ faltas: expect.arrayContaining(['pedidos:CODIGOCONTATOCLIENTE']) });
  });
});
