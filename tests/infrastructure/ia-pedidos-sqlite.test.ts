import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { IaPedidosSqlite } from '@infrastructure/persistencia/ia-pedidos-sqlite';
import { configuracaoIaPedidoInicial } from '@contracts/ia-pedido';

it('omite modelo legado inválido sem regravar registro e exige seleção explícita para salvar', () => {
  const banco = new DatabaseSync(':memory:');
  try {
    const repo = new IaPedidosSqlite(banco);
    repo.preparar();
    const legado = JSON.stringify({
      ...configuracaoIaPedidoInicial(),
      modelo: 'AQ.chave-sintetica-nao-real',
      habilitada: true,
      contextoLoja: 'QT significa quentinha.',
    });
    banco.prepare('INSERT INTO configuracoes_ia_pedido VALUES (?,?)').run('loja', legado);
    expect(repo.obter('loja')).toMatchObject({
      modelo: '',
      habilitada: false,
      contextoLoja: 'QT significa quentinha.',
    });
    expect(banco.prepare('SELECT configuracao_json FROM configuracoes_ia_pedido').get()).toEqual({
      configuracao_json: legado,
    });
    expect(() => {
      repo.salvar('loja', {
        ...configuracaoIaPedidoInicial(),
        modelo: 'AQ.chave-sintetica-nao-real',
      });
    }).toThrow();
    repo.salvar('loja', { ...configuracaoIaPedidoInicial(), modelo: 'gemini-sintetico' });
    expect(repo.obter('loja').modelo).toBe('gemini-sintetico');
  } finally {
    banco.close();
  }
});
