import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { CiclosAtendimentoSqlite } from './ciclos-atendimento-sqlite';

it('retenção remove marcos órfãos antes de reiniciar sequência de contato que retorna', () => {
  const banco = new DatabaseSync(':memory:');
  try {
    banco.exec(
      'CREATE TABLE pedidos_atendimento (loja_id TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY(loja_id,id));',
    );
    banco.exec(
      'CREATE TABLE eventos_atendimento (loja_id TEXT, contato_id TEXT); CREATE TABLE outbox_atendimento (loja_id TEXT, contato_id TEXT, estado TEXT, finalidade TEXT, atualizada_em_ms INTEGER);',
    );
    const ciclos = new CiclosAtendimentoSqlite(banco);
    ciclos.preparar();
    const sequencia = ciclos.registrarChegada('loja', 'contato', 1);
    ciclos.marcarEntradaProcessada('loja', 'contato', sequencia);
    ciclos.aplicarRetencao(2);
    expect(banco.prepare('SELECT * FROM marcos_entradas_processadas').all()).toHaveLength(0);
    expect(ciclos.registrarChegada('loja', 'contato', 3)).toBe(1);
  } finally {
    banco.close();
  }
});
