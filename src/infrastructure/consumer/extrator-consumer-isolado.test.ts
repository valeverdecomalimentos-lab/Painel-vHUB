import { describe, expect, it, vi } from 'vitest';
import { ExtratorConsumerIsolado } from './extrator-consumer-isolado';

const schemaCompativel = [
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

describe('ExtratorConsumerIsolado', () => {
  it('confere metadados antes de consultar os doze grupos', async () => {
    const executar = vi.fn(({ consulta }: { consulta: string }) =>
      Promise.resolve(
        consulta.includes('RDB$RELATION_FIELDS') ? schemaCompativel : 'F001  1\nF002  Exemplo\n',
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
