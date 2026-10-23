import type { DatabaseSync } from 'node:sqlite';
import type { ListaComprasAtendimento } from '@domains/atendimento/lista-compras-atendimento';
import { listaComprasAtendimentoSchema } from '@contracts/consulta-financeira-atendimento';
import { CiclosAtendimentoSqlite } from './ciclos-atendimento-sqlite';

export class ListasComprasAtendimentoSqlite {
  constructor(private readonly banco: DatabaseSync) {}

  preparar(): void {
    this.banco.exec(`CREATE TABLE IF NOT EXISTS listas_compras_atendimento (
      loja_id TEXT NOT NULL, contato_id TEXT NOT NULL, lista_json TEXT NOT NULL,
      interacao_em_ms INTEGER NOT NULL, geracao_conversa INTEGER NOT NULL,
      PRIMARY KEY(loja_id,contato_id),
      FOREIGN KEY(loja_id,contato_id) REFERENCES conversas_atendimento(loja_id,contato_id) ON DELETE CASCADE)`);
    this.banco
      .prepare(
        'SELECT loja_id,contato_id,lista_json,interacao_em_ms,geracao_conversa FROM listas_compras_atendimento LIMIT 0',
      )
      .all();
  }

  obter(loja: string, contato: string, interacao: number): ListaComprasAtendimento | undefined {
    const linha = this.banco
      .prepare(
        `SELECT lista_json FROM listas_compras_atendimento
      WHERE loja_id=? AND contato_id=? AND interacao_em_ms=? AND geracao_conversa=?`,
      )
      .get(
        loja,
        contato,
        interacao,
        new CiclosAtendimentoSqlite(this.banco).geracao(loja, contato),
      ) as { lista_json: string } | undefined;
    if (!linha) return undefined;
    const { sessaoCanalId, ...lista } = listaComprasAtendimentoSchema.parse(
      JSON.parse(linha.lista_json),
    );
    return { ...lista, ...(sessaoCanalId === undefined ? {} : { sessaoCanalId }) };
  }

  salvar(
    loja: string,
    contato: string,
    interacao: number,
    lista: ListaComprasAtendimento | undefined,
  ): void {
    if (!lista) {
      this.banco
        .prepare('DELETE FROM listas_compras_atendimento WHERE loja_id=? AND contato_id=?')
        .run(loja, contato);
      return;
    }
    const validada = listaComprasAtendimentoSchema.parse(lista);
    this.banco
      .prepare(
        `INSERT INTO listas_compras_atendimento VALUES (?,?,?,?,?)
      ON CONFLICT(loja_id,contato_id) DO UPDATE SET lista_json=excluded.lista_json,
      interacao_em_ms=excluded.interacao_em_ms,geracao_conversa=excluded.geracao_conversa`,
      )
      .run(
        loja,
        contato,
        JSON.stringify(validada),
        interacao,
        new CiclosAtendimentoSqlite(this.banco).geracao(loja, contato),
      );
  }
}
