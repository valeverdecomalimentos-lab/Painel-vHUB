import { describe, expect, it, vi } from 'vitest';
import { CONSULTAS_GRUPOS_CONSUMER } from './consultas-consumer';
import { ExtratorConsumerIsolado } from './extrator-consumer-isolado';

const schemaCompativelLegado = [
  ['CONTATOS', 'CODIGO', 'NOME', 'FONECELULAR'],
  ['ETIQUETAS', 'CODIGO', 'DESCRICAO'],
  ['PRODUTOS', 'CODIGO', 'NOME', 'PRECOVENDA', 'ESTOQUEATUAL'],
  ['PRODUTODETALHE', 'CODIGO', 'CODIGOPRODUTO'],
  ['PEDIDOORIGEM', 'CODIGO', 'DESCRICAO'],
  ['PEDIDOS', 'CODIGO', 'DATAFECHAMENTO', 'VALORTOTAL'],
  ['ITENSPEDIDO', 'CODIGO', 'CODIGOPEDIDO', 'QUANTIDADE'],
  ['PAGAMENTOS', 'CODIGO', 'CODIGOPEDIDO', 'VALOR'],
  ['FORMASPAGAMENTO', 'CODIGO', 'DESCRICAO'],
  ['CONTACORRENTE', 'CODIGO', 'CODIGOCLIENTE'],
  ['DELIVERY', 'CODIGOPEDIDO'],
  ['TIPOENTREGA', 'CODIGO', 'DESCRICAO'],
]
  .flatMap((linha) => {
    const tabela = linha[0];
    if (tabela === undefined) throw new Error('Fixture inválida.');
    return linha.slice(1).flatMap((coluna) => [`TABELA ${tabela}`, `COLUNA ${coluna}`]);
  })
  .join('\n');

const schemaCompativel = CONSULTAS_GRUPOS_CONSUMER.flatMap(({ consulta }) =>
  consulta.campos.flatMap((campo) => [`TABELA ${consulta.tabela}`, `COLUNA ${campo.coluna}`]),
).join('\n');

describe('ExtratorConsumerIsolado', () => {
  it('extrai criação sem deslocar os campos de telefone', async () => {
    const executar = vi.fn(({ consulta }: { consulta: string }) =>
      Promise.resolve(
        consulta.includes('RDB$RELATION_FIELDS')
          ? schemaCompativel
          : consulta.includes('FROM CONTATOS')
            ? 'F001 1\nF005 Cliente sintético\nF006 <null>\nF007 <null>\nF008 (11) 99999-9999\nF009 (11) 98888-8888\nF018 2026-10-01 10:00:00.0000\n'
            : '',
      ),
    );
    const resultado = await new ExtratorConsumerIsolado(executar).extrair({
      destino: 'isolado.fdb',
      isql: 'isql.exe',
      sinal: new AbortController().signal,
    });
    expect(resultado.grupos.contatos).toEqual([
      {
        id: 1,
        nome: 'Cliente sintético',
        celular: null,
        whatsappId: null,
        telefonePrincipal: '(11) 99999-9999',
        telefoneRecados: '(11) 98888-8888',
        criadoEm: '2026-10-01T10:00:00.000',
      },
    ]);
    expect(executar.mock.calls.some(([c]) => c.consulta.includes('FONEPRINCIPAL'))).toBe(true);
    expect(executar.mock.calls.some(([c]) => c.consulta.includes('DATAINSERT AS F018'))).toBe(true);
  });
  it('confere metadados antes de consultar os doze grupos', async () => {
    expect(schemaCompativelLegado).toContain('TABELA CONTATOS');
    const executar = vi.fn(({ consulta }: { consulta: string }) =>
      Promise.resolve(
        consulta.includes('RDB$RELATION_FIELDS') ? schemaCompativel : 'F001  1\nF005  Exemplo\n',
      ),
    );
    const extrator = new ExtratorConsumerIsolado(executar);

    const resultado = await extrator.extrair({
      destino: 'localhost:isolado.fdb',
      isql: 'isql.exe',
      sinal: new AbortController().signal,
    });

    expect(executar).toHaveBeenCalledTimes(13);
    expect(resultado.grupos.contatos).toEqual([{ id: 1, nome: 'Exemplo' }]);
  });

  it('recusa ausência de DATAINSERT antes de consultar dados', async () => {
    const semCriacao = schemaCompativel.replace('TABELA CONTATOS\nCOLUNA DATAINSERT', '');
    const executar = vi.fn(() => Promise.resolve(semCriacao));
    await expect(
      new ExtratorConsumerIsolado(executar).extrair({
        destino: 'isolado.fdb',
        isql: 'isql.exe',
        sinal: new AbortController().signal,
      }),
    ).rejects.toMatchObject({ codigo: 'SCHEMA_INCOMPATIVEL' });
    expect(executar).toHaveBeenCalledOnce();
  });

  it('recusa schema incompatível sem consultar dados', async () => {
    const executar = vi.fn(() => Promise.resolve('TABELA CONTATOS\nCOLUNA CODIGO\n'));
    const extrator = new ExtratorConsumerIsolado(executar);

    await expect(
      extrator.extrair({
        destino: 'isolado.fdb',
        isql: 'isql.exe',
        sinal: new AbortController().signal,
      }),
    ).rejects.toMatchObject({ codigo: 'SCHEMA_INCOMPATIVEL' });
    expect(executar).toHaveBeenCalledOnce();
  });
});
