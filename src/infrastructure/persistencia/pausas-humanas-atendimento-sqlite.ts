import { reverterTransacaoSqlite } from './ciclo-conexao-sqlite';
import type { DatabaseSync } from 'node:sqlite';
import {
  DURACAO_PAUSA_HUMANA_MS,
  validarMensagemHumana,
  type MensagemHumanaAtendimento,
} from '@contracts/pausa-humana-atendimento';
import type { EventoMensagemRecebida, MensagemSaidaAtendimento } from '@contracts/index';
import { CiclosAtendimentoSqlite } from './ciclos-atendimento-sqlite';

export class PausasHumanasAtendimentoSqlite {
  constructor(private readonly banco: DatabaseSync) {}
  preparar(): void {
    this.banco.exec(`CREATE TABLE IF NOT EXISTS pausas_humanas_atendimento (
      loja_id TEXT NOT NULL, contato_id TEXT NOT NULL, ate_em_ms INTEGER NOT NULL,
      geracao INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(loja_id,contato_id));
      CREATE TABLE IF NOT EXISTS mensagens_humanas_atendimento (
      loja_id TEXT NOT NULL, contato_id TEXT NOT NULL, correlacao TEXT NOT NULL,
      observada_em_ms INTEGER NOT NULL, PRIMARY KEY(loja_id,contato_id,correlacao));`);
  }
  registrar(entrada: MensagemHumanaAtendimento): void {
    validarMensagemHumana(entrada);
    this.banco.exec('BEGIN IMMEDIATE');
    try {
      const insercao = this.banco
        .prepare(
          'INSERT INTO mensagens_humanas_atendimento VALUES (?,?,?,?) ON CONFLICT DO NOTHING',
        )
        .run(entrada.lojaId, entrada.contatoId, entrada.correlacao, entrada.observadaEmMs);
      if (insercao.changes === 1) {
        this.banco
          .prepare(
            `INSERT INTO pausas_humanas_atendimento (loja_id,contato_id,ate_em_ms) VALUES (?,?,?)
            ON CONFLICT(loja_id,contato_id) DO UPDATE SET ate_em_ms=MAX(ate_em_ms,excluded.ate_em_ms)`,
          )
          .run(entrada.lojaId, entrada.contatoId, entrada.observadaEmMs + DURACAO_PAUSA_HUMANA_MS);
        new CiclosAtendimentoSqlite(this.banco).reiniciar(
          entrada.lojaId,
          entrada.contatoId,
          entrada.observadaEmMs,
          { correlacao: entrada.correlacao, origem: 'mensagem_humana', preservarRetomada: true },
        );
        this.banco
          .prepare(
            'UPDATE pausas_humanas_atendimento SET geracao=? WHERE loja_id=? AND contato_id=?',
          )
          .run(
            new CiclosAtendimentoSqlite(this.banco).geracao(entrada.lojaId, entrada.contatoId),
            entrada.lojaId,
            entrada.contatoId,
          );
      }
      this.banco.exec('COMMIT');
    } catch (erro) {
      reverterTransacaoSqlite(this.banco);
      throw erro;
    }
  }
  ativa(loja: string, contato: string, agora = Date.now()): boolean {
    const ate = this.obterFim(loja, contato);
    return ate !== undefined && agora < ate;
  }
  entradaPausada(evento: EventoMensagemRecebida): boolean {
    const ate = this.obterFim(evento.lojaId, evento.contatoId);
    return ate !== undefined && (evento.observadaEmMs ?? evento.recebidaEmMs) <= ate;
  }
  saidaAnterior(mensagem: MensagemSaidaAtendimento): boolean {
    const linha = this.banco
      .prepare('SELECT geracao FROM pausas_humanas_atendimento WHERE loja_id=? AND contato_id=?')
      .get(mensagem.lojaId, mensagem.contatoId) as { geracao: number } | undefined;
    return (
      !!linha &&
      (mensagem.geracaoConversa === undefined || mensagem.geracaoConversa < linha.geracao)
    );
  }
  aplicarRetencao(limite: number): void {
    this.banco
      .prepare('DELETE FROM mensagens_humanas_atendimento WHERE observada_em_ms<?')
      .run(limite);
    this.banco.prepare('DELETE FROM pausas_humanas_atendimento WHERE ate_em_ms<?').run(limite);
  }
  private obterFim(loja: string, contato: string): number | undefined {
    const linha = this.banco
      .prepare('SELECT ate_em_ms FROM pausas_humanas_atendimento WHERE loja_id=? AND contato_id=?')
      .get(loja, contato) as { ate_em_ms: number } | undefined;
    return linha?.ate_em_ms;
  }
}
