import type { DatabaseSync } from 'node:sqlite';
import {
  validarHistoricoPedido,
  type MovimentoPedidoAtendimento,
} from '@contracts/gestao-pedidos-atendimento';
import type { PedidoAssistido } from '@domains/atendimento/pedido-assistido';

type RegistroMovimento = Pick<MovimentoPedidoAtendimento, 'acao' | 'origem' | 'motivo'>;
export class HistoricoPedidosSqlite {
  constructor(private readonly banco: DatabaseSync) {}
  preparar(): void {
    this.banco.exec(`CREATE TABLE IF NOT EXISTS historico_pedidos_atendimento (
      loja_id TEXT NOT NULL, pedido_id TEXT NOT NULL, revisao INTEGER NOT NULL,
      acao TEXT NOT NULL, origem TEXT NOT NULL, motivo TEXT NOT NULL,
      registrada_em_ms INTEGER NOT NULL, pedido_json TEXT NOT NULL,
      PRIMARY KEY(loja_id,pedido_id,revisao),
      FOREIGN KEY(loja_id,pedido_id) REFERENCES pedidos_atendimento(loja_id,id) ON DELETE CASCADE);
      CREATE TABLE IF NOT EXISTS conclusoes_pedidos_atendimento (
      loja_id TEXT NOT NULL, pedido_id TEXT NOT NULL, concluido_em_ms INTEGER NOT NULL,
      PRIMARY KEY(loja_id,pedido_id),
      FOREIGN KEY(loja_id,pedido_id) REFERENCES pedidos_atendimento(loja_id,id) ON DELETE CASCADE)`);
  }
  registrar(loja: string, pedido: PedidoAssistido, movimento: RegistroMovimento): void {
    this.banco
      .prepare(
        `INSERT INTO historico_pedidos_atendimento
      (loja_id,pedido_id,revisao,acao,origem,motivo,registrada_em_ms,pedido_json)
      VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(loja_id,pedido_id,revisao) DO NOTHING`,
      )
      .run(
        loja,
        pedido.id,
        pedido.revisao,
        movimento.acao,
        movimento.origem,
        movimento.motivo,
        pedido.atualizadoEmMs,
        JSON.stringify(pedido),
      );
  }
  listar(loja: string, pedido: PedidoAssistido): readonly MovimentoPedidoAtendimento[] {
    const linhas = this.banco
      .prepare(
        `SELECT revisao,acao,origem,motivo,registrada_em_ms,pedido_json
      FROM historico_pedidos_atendimento WHERE loja_id=? AND pedido_id=?
      ORDER BY revisao DESC LIMIT 200`,
      )
      .all(loja, pedido.id) as unknown as readonly {
      revisao: number;
      acao: string;
      origem: string;
      motivo: string;
      registrada_em_ms: number;
      pedido_json: string;
    }[];
    if (!linhas.length)
      return [
        {
          pedido,
          acao: 'registro_anterior',
          origem: 'registro_anterior',
          motivo: '',
          registradoEmMs: pedido.atualizadoEmMs,
        },
      ];
    const movimentos = validarHistoricoPedido(
      linhas.map((l) => ({
        pedido: JSON.parse(l.pedido_json) as unknown,
        acao: l.acao,
        origem: l.origem,
        motivo: l.motivo,
        registradoEmMs: l.registrada_em_ms,
      })),
    );
    if (
      movimentos.some(
        (m, i) =>
          m.pedido.id !== pedido.id ||
          m.pedido.revisao !== linhas[i]?.revisao ||
          m.pedido.atualizadoEmMs !== m.registradoEmMs,
      )
    )
      throw new Error('Histórico inconsistente.');
    return movimentos.toReversed();
  }
  concluir(loja: string, pedido: PedidoAssistido): void {
    this.banco
      .prepare('INSERT INTO conclusoes_pedidos_atendimento VALUES (?,?,?)')
      .run(loja, pedido.id, pedido.atualizadoEmMs);
  }
}
