import { reverterTransacaoSqlite } from './ciclo-conexao-sqlite';
import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { CiclosAtendimentoSqlite } from './ciclos-atendimento-sqlite';
import {
  validarEntradaRetomadaBot,
  type ComprovanteRetomadaBot,
  type ConversaSuspensaAtendimento,
  type EntradaRetomadaBot,
} from '@contracts/controle-conversas-atendimento';

type LinhaConversa = Readonly<{ estado: string; ultima_interacao_em_ms: number }>;

export class ControleConversasAtendimentoSqlite {
  constructor(
    private readonly banco: DatabaseSync,
    private readonly agora: () => number = Date.now,
  ) {
    banco.exec(`CREATE TABLE IF NOT EXISTS auditoria_retomadas_atendimento (
      id TEXT PRIMARY KEY, loja_id TEXT NOT NULL, contato_id TEXT NOT NULL,
      estado_anterior TEXT NOT NULL CHECK (estado_anterior IN ('aguardando_humano', 'humana')),
      ultima_interacao_original_em_ms INTEGER NOT NULL, retomada_em_ms INTEGER NOT NULL,
      origem TEXT NOT NULL CHECK (origem = 'operador_local')
    )`);
    banco.exec(`CREATE INDEX IF NOT EXISTS auditoria_retomadas_contato_idx
      ON auditoria_retomadas_atendimento (loja_id, contato_id, retomada_em_ms DESC)`);
  }

  listar(lojaId: string): Promise<readonly ConversaSuspensaAtendimento[]> {
    validarLoja(lojaId);
    const linhas = this.banco
      .prepare(
        `SELECT c.contato_id, c.estado, c.ultima_interacao_em_ms,
        MAX(COALESCE(e.recebida_em_ms, c.ultima_interacao_em_ms)) AS ultima_entrada_em_ms
      FROM conversas_atendimento c LEFT JOIN eventos_atendimento e
        ON e.loja_id = c.loja_id AND e.contato_id = c.contato_id
      WHERE c.loja_id = ? AND c.estado IN ('aguardando_humano', 'humana')
      GROUP BY c.contato_id, c.estado, c.ultima_interacao_em_ms
      ORDER BY ultima_entrada_em_ms DESC, c.contato_id LIMIT 200`,
      )
      .all(lojaId) as unknown as readonly Readonly<{
      contato_id: string;
      estado: ConversaSuspensaAtendimento['estado'];
      ultima_interacao_em_ms: number;
      ultima_entrada_em_ms: number;
    }>[];
    return Promise.resolve(
      linhas.map((l) => ({
        contatoId: l.contato_id,
        estado: l.estado,
        ultimaInteracaoEmMs: l.ultima_interacao_em_ms,
        ultimaEntradaEmMs: l.ultima_entrada_em_ms,
      })),
    );
  }

  retomar(lojaId: string, valor: EntradaRetomadaBot): Promise<ComprovanteRetomadaBot> {
    this.banco.exec('BEGIN IMMEDIATE');
    try {
      const comprovante = retomarConversaNaTransacao(this.banco, lojaId, valor, this.agora());
      this.banco.exec('COMMIT');
      return Promise.resolve(comprovante);
    } catch (erro) {
      reverterTransacaoSqlite(this.banco);
      throw erro;
    }
  }

  aplicarRetencao(limiteEmMs: number): void {
    this.banco
      .prepare('DELETE FROM auditoria_retomadas_atendimento WHERE retomada_em_ms < ?')
      .run(limiteEmMs);
  }
}

export function retomarConversaNaTransacao(
  banco: DatabaseSync,
  lojaId: string,
  valor: EntradaRetomadaBot,
  retomadaEmMs: number,
): ComprovanteRetomadaBot {
  validarLoja(lojaId);
  const entrada = validarEntradaRetomadaBot(valor);
  const conversa = banco
    .prepare(
      `SELECT estado, ultima_interacao_em_ms FROM conversas_atendimento
    WHERE loja_id = ? AND contato_id = ?`,
    )
    .get(lojaId, entrada.contatoId) as LinhaConversa | undefined;
  if (
    !conversa ||
    !['aguardando_humano', 'humana'].includes(conversa.estado) ||
    conversa.ultima_interacao_em_ms !== entrada.ultimaInteracaoEmMs
  )
    throw new Error('A conversa mudou ou não está suspensa. Atualize a lista antes de retomar.');
  if (!banco.prepare('SELECT 1 FROM configuracoes_atendimento WHERE loja_id = ?').get(lojaId))
    throw new Error('Configure o menu antes de retomar o bot.');
  banco
    .prepare(
      `INSERT INTO auditoria_retomadas_atendimento
    (id, loja_id, contato_id, estado_anterior, ultima_interacao_original_em_ms, retomada_em_ms, origem)
    VALUES (?, ?, ?, ?, ?, ?, 'operador_local')`,
    )
    .run(
      randomUUID(),
      lojaId,
      entrada.contatoId,
      conversa.estado,
      entrada.ultimaInteracaoEmMs,
      retomadaEmMs,
    );
  banco
    .prepare(
      `UPDATE conversas_atendimento SET estado = 'encerrada', ultima_interacao_em_ms = ?
    WHERE loja_id = ? AND contato_id = ?`,
    )
    .run(retomadaEmMs, lojaId, entrada.contatoId);
  new CiclosAtendimentoSqlite(banco).reiniciar(lojaId, entrada.contatoId, retomadaEmMs, {
    correlacao: randomUUID(),
  });
  return { retomadaEmMs };
}

function validarLoja(lojaId: string): void {
  if (!lojaId.trim() || lojaId.length > 160) throw new Error('Loja inválida.');
}
