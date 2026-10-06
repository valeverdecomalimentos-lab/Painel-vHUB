import { describe, expect, it } from 'vitest';
import { criarConsultaConsumer, lerSaidaIsql, type ConsultaConsumer } from './leitor-saida-isql';

const consulta: ConsultaConsumer = {
  chave: 'id',
  tabela: 'CONTATOS',
  campos: [
    { alias: 'F001', coluna: 'CODIGO', nome: 'id', tipo: 'inteiro' },
    { alias: 'F002', coluna: 'NOME', nome: 'nome', tipo: 'texto' },
    { alias: 'F003', coluna: 'DATAINSERT', nome: 'criadoEm', tipo: 'data' },
    { alias: 'F004', coluna: 'ATIVO', nome: 'ativo', tipo: 'booleano' },
  ],
};

describe('leitor de saída isql', () => {
  it('cria uma consulta determinística e sem interpolar dados externos', () => {
    expect(criarConsultaConsumer(consulta)).toContain('ORDER BY CODIGO;');
    expect(criarConsultaConsumer(consulta)).toContain('SET BAIL ON;');
  });

  it('interpreta registros, valores nulos e datas no formato do Firebird', () => {
    const registros = lerSaidaIsql(
      'F001  7\nF002  Maria\nF003  2026-10-03 12:30:45.1234\nF004  1\n\nF001  8\nF002  <null>\nF003  <null>\nF004  0\n',
      consulta.campos,
    );

    expect(registros).toEqual([
      { id: 7, nome: 'Maria', criadoEm: '2026-10-03T12:30:45.123', ativo: true },
      { id: 8, nome: null, criadoEm: null, ativo: false },
    ]);
  });

  it('ignora o cabeçalho normal de conexão do isql', () => {
    expect(
      lerSaidaIsql(
        'Database: localhost:C:\\temporario.fdb, User: SYSDBA\nF001  7\n',
        consulta.campos,
      ),
    ).toEqual([{ id: 7 }]);
  });

  it('recusa erro do isql em vez de incorporá-lo ao último campo textual', () => {
    expect(() =>
      lerSaidaIsql('F001  7\nF002  Maria\nStatement failed, SQLSTATE = 42000\n', consulta.campos),
    ).toThrow('isql reportou uma falha');
  });
});
