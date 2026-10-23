import type { DatabaseSync } from 'node:sqlite';
import type { RetomadaRascunho } from '@contracts/persistencia-atendimento';

export class RetomadasRascunhoSqlite {
  constructor(private readonly banco: DatabaseSync) {}
  preparar(): void {
    this.banco.exec(`CREATE TABLE IF NOT EXISTS retomadas_rascunho (
      loja_id TEXT NOT NULL, contato_id TEXT NOT NULL, pedido_id TEXT NOT NULL,
      revisao INTEGER NOT NULL, aguardada_em_ms INTEGER NOT NULL,
      PRIMARY KEY(loja_id,contato_id),
      FOREIGN KEY(loja_id,pedido_id) REFERENCES pedidos_atendimento(loja_id,id) ON DELETE CASCADE);`);
    this.banco.exec(
      'CREATE INDEX IF NOT EXISTS retomadas_rascunho_pedido_idx ON retomadas_rascunho(loja_id,pedido_id)',
    );
    this.banco
      .prepare(
        'SELECT loja_id,contato_id,pedido_id,revisao,aguardada_em_ms FROM retomadas_rascunho LIMIT 0',
      )
      .all();
  }
  obter(lojaId: string, contatoId: string): RetomadaRascunho | undefined {
    const linha = this.banco
      .prepare('SELECT pedido_id,revisao FROM retomadas_rascunho WHERE loja_id=? AND contato_id=?')
      .get(lojaId, contatoId) as { pedido_id: string; revisao: number } | undefined;
    if (!linha) return undefined;
    if (!linha.pedido_id || !Number.isSafeInteger(linha.revisao) || linha.revisao < 0)
      throw new Error('Retomada de rascunho inconsistente.');
    return { pedidoId: linha.pedido_id, revisao: linha.revisao };
  }
  aguardar(lojaId: string, contatoId: string, referencia: RetomadaRascunho): void {
    const pedido = this.banco
      .prepare(
        "SELECT 1 FROM pedidos_atendimento WHERE loja_id=? AND contato_id=? AND id=? AND revisao=? AND estado='rascunho'",
      )
      .get(lojaId, contatoId, referencia.pedidoId, referencia.revisao);
    if (!pedido) throw new Error('O rascunho mudou durante a retomada.');
    this.banco
      .prepare(
        `INSERT INTO retomadas_rascunho VALUES (?,?,?,?,?)
      ON CONFLICT(loja_id,contato_id) DO UPDATE SET pedido_id=excluded.pedido_id,
      revisao=excluded.revisao,aguardada_em_ms=excluded.aguardada_em_ms`,
      )
      .run(lojaId, contatoId, referencia.pedidoId, referencia.revisao, Date.now());
  }
  remover(lojaId: string, contatoId: string): void {
    this.banco
      .prepare('DELETE FROM retomadas_rascunho WHERE loja_id=? AND contato_id=?')
      .run(lojaId, contatoId);
  }
  aplicarRetencao(agora: number): void {
    this.banco
      .prepare('DELETE FROM retomadas_rascunho WHERE aguardada_em_ms<?')
      .run(agora - 30 * 86400000);
  }
}
