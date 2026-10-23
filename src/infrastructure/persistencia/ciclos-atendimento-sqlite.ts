import type { DatabaseSync } from 'node:sqlite';
import type { EventoMensagemRecebida, MensagemSaidaAtendimento } from '@contracts/index';
import type { ConversaAtendimento } from '@domains/index';
import { RetomadasRascunhoSqlite } from './retomadas-rascunho-sqlite';

type LinhaCiclo = Readonly<{
  geracao: number;
  reiniciada_em_ms: number;
  correlacao: string;
  marco_chegada: number | null;
}>;

export class CiclosAtendimentoSqlite {
  constructor(private readonly banco: DatabaseSync) {}
  preparar(): void {
    new RetomadasRascunhoSqlite(this.banco).preparar();
    this.banco.exec(
      `CREATE TABLE IF NOT EXISTS marcos_entradas_processadas (loja_id TEXT NOT NULL, contato_id TEXT NOT NULL, sequencia INTEGER NOT NULL, PRIMARY KEY(loja_id,contato_id));`,
    );
    this.banco.exec(`CREATE TABLE IF NOT EXISTS ciclos_atendimento (
      loja_id TEXT NOT NULL, contato_id TEXT NOT NULL, geracao INTEGER NOT NULL,
      reiniciada_em_ms INTEGER NOT NULL, correlacao TEXT NOT NULL, marco_chegada INTEGER,
      PRIMARY KEY (loja_id,contato_id));
      CREATE TABLE IF NOT EXISTS chegadas_atendimento (
      loja_id TEXT NOT NULL, contato_id TEXT NOT NULL, sequencia INTEGER NOT NULL,
      observada_em_ms INTEGER NOT NULL, PRIMARY KEY(loja_id,contato_id));
      CREATE TABLE IF NOT EXISTS esperas_atendimento (
      loja_id TEXT NOT NULL, contato_id TEXT NOT NULL, geracao INTEGER NOT NULL,
      iniciada_em_ms INTEGER NOT NULL, pausa_em_ms INTEGER NOT NULL,
      notificada_em_ms INTEGER, sensivel INTEGER NOT NULL DEFAULT 0,
      sessao_canal_id TEXT, PRIMARY KEY (loja_id,contato_id));`);
    this.banco.exec(`CREATE TABLE IF NOT EXISTS auditoria_ciclos_atendimento (
      loja_id TEXT NOT NULL, contato_id TEXT NOT NULL, geracao INTEGER NOT NULL,
      origem TEXT NOT NULL, registrada_em_ms INTEGER NOT NULL,
      PRIMARY KEY(loja_id,contato_id,geracao));`);
  }
  geracao(loja: string, contato: string): number {
    return this.obter(loja, contato)?.geracao ?? 0;
  }
  marcarEntradaProcessada(loja: string, contato: string, sequencia: number): void {
    this.banco
      .prepare(
        'INSERT INTO marcos_entradas_processadas VALUES (?,?,?) ON CONFLICT(loja_id,contato_id) DO UPDATE SET sequencia=MAX(sequencia,excluded.sequencia)',
      )
      .run(loja, contato, sequencia);
  }
  registrarChegada(loja: string, contato: string, observada: number): number {
    const linha = this.banco
      .prepare(
        `INSERT INTO chegadas_atendimento VALUES (?,?,1,?)
      ON CONFLICT(loja_id,contato_id) DO UPDATE SET sequencia=sequencia+1,
      observada_em_ms=excluded.observada_em_ms RETURNING sequencia`,
      )
      .get(loja, contato, observada) as { sequencia: number };
    return linha.sequencia;
  }
  sequenciaAtual(loja: string, contato: string): number | null {
    const linha = this.banco
      .prepare('SELECT sequencia FROM chegadas_atendimento WHERE loja_id=? AND contato_id=?')
      .get(loja, contato) as { sequencia: number } | undefined;
    return linha?.sequencia ?? null;
  }
  reiniciar(
    loja: string,
    contato: string,
    instante: number,
    entrada: Readonly<{
      correlacao: string;
      sequenciaRecepcao?: number;
      origem?: string;
      preservarRetomada?: boolean;
    }>,
  ): number {
    const chegada = this.banco
      .prepare('SELECT sequencia FROM chegadas_atendimento WHERE loja_id=? AND contato_id=?')
      .get(loja, contato) as { sequencia: number } | undefined;
    this.banco
      .prepare(
        `INSERT INTO ciclos_atendimento VALUES (?,?,1,?,?,?)
      ON CONFLICT(loja_id,contato_id) DO UPDATE SET geracao=geracao+1,
      reiniciada_em_ms=excluded.reiniciada_em_ms, correlacao=excluded.correlacao,
      marco_chegada=excluded.marco_chegada`,
      )
      .run(
        loja,
        contato,
        instante,
        entrada.correlacao,
        entrada.sequenciaRecepcao ?? chegada?.sequencia ?? null,
      );
    this.banco
      .prepare('DELETE FROM esperas_atendimento WHERE loja_id=? AND contato_id=?')
      .run(loja, contato);
    this.substituirPendentes(loja, contato, instante);
    if (!entrada.preservarRetomada) new RetomadasRascunhoSqlite(this.banco).remover(loja, contato);
    const geracao = this.geracao(loja, contato);
    this.banco
      .prepare('INSERT INTO auditoria_ciclos_atendimento VALUES (?,?,?,?,?)')
      .run(loja, contato, geracao, entrada.origem ?? 'operador_retoma', instante);
    return geracao;
  }
  substituirPendentes(loja: string, contato: string, instante: number): void {
    this.banco
      .prepare(
        `UPDATE outbox_atendimento SET estado='substituida_humano',atualizada_em_ms=?
      WHERE loja_id=? AND contato_id=? AND estado='pendente' AND finalidade='atendimento_solicitado'`,
      )
      .run(instante, loja, contato);
  }
  entradaAnterior(
    evento: Pick<
      EventoMensagemRecebida,
      'lojaId' | 'contatoId' | 'correlacao' | 'recebidaEmMs' | 'observadaEmMs' | 'sequenciaRecepcao'
    >,
  ): boolean {
    const ciclo = this.obter(evento.lojaId, evento.contatoId);
    if (!ciclo || ciclo.correlacao === evento.correlacao) return false;
    if (evento.sequenciaRecepcao !== undefined && ciclo.marco_chegada !== null)
      return evento.sequenciaRecepcao <= ciclo.marco_chegada;
    return (evento.observadaEmMs ?? evento.recebidaEmMs) <= ciclo.reiniciada_em_ms;
  }
  saidaVigente(mensagem: MensagemSaidaAtendimento): boolean {
    if (mensagem.finalidade === 'confirmacao_preferencia') return true;
    const geracao = mensagem.geracaoConversa;
    const sequencia = mensagem.sequenciaContexto;
    return (
      (geracao === undefined || geracao === this.geracao(mensagem.lojaId, mensagem.contatoId)) &&
      (sequencia === undefined ||
        sequencia === this.sequenciaAtual(mensagem.lojaId, mensagem.contatoId))
    );
  }
  atualizarEspera(loja: string, contato: string, conversa: ConversaAtendimento): void {
    if (conversa.estado !== 'aguardando_humano') {
      this.banco
        .prepare('DELETE FROM esperas_atendimento WHERE loja_id=? AND contato_id=?')
        .run(loja, contato);
      return;
    }
    this.banco
      .prepare(
        `INSERT INTO esperas_atendimento
      (loja_id,contato_id,geracao,iniciada_em_ms,pausa_em_ms) VALUES (?,?,?,?,?)
      ON CONFLICT(loja_id,contato_id) DO NOTHING`,
      )
      .run(loja, contato, this.geracao(loja, contato), Date.now(), conversa.ultimaInteracaoEmMs);
  }
  protegerEspera(loja: string, contato: string): void {
    this.banco
      .prepare('UPDATE esperas_atendimento SET sensivel=1 WHERE loja_id=? AND contato_id=?')
      .run(loja, contato);
  }
  aplicarRetencao(limite: number): void {
    new RetomadasRascunhoSqlite(this.banco).aplicarRetencao(Date.now());
    this.banco.prepare('DELETE FROM esperas_atendimento WHERE iniciada_em_ms<?').run(limite);
    this.banco
      .prepare('DELETE FROM auditoria_ciclos_atendimento WHERE registrada_em_ms<?')
      .run(limite);
    this.banco
      .prepare(
        `DELETE FROM ciclos_atendimento WHERE reiniciada_em_ms<?
      AND NOT EXISTS (SELECT 1 FROM eventos_atendimento e WHERE e.loja_id=ciclos_atendimento.loja_id AND e.contato_id=ciclos_atendimento.contato_id)
      AND NOT EXISTS (SELECT 1 FROM outbox_atendimento o WHERE o.loja_id=ciclos_atendimento.loja_id AND o.contato_id=ciclos_atendimento.contato_id)`,
      )
      .run(limite);
    this.banco
      .prepare(
        `DELETE FROM chegadas_atendimento WHERE observada_em_ms<?
      AND NOT EXISTS (SELECT 1 FROM ciclos_atendimento c WHERE c.loja_id=chegadas_atendimento.loja_id AND c.contato_id=chegadas_atendimento.contato_id)
      AND NOT EXISTS (SELECT 1 FROM esperas_atendimento e WHERE e.loja_id=chegadas_atendimento.loja_id AND e.contato_id=chegadas_atendimento.contato_id)
      AND NOT EXISTS (SELECT 1 FROM eventos_atendimento e WHERE e.loja_id=chegadas_atendimento.loja_id AND e.contato_id=chegadas_atendimento.contato_id)
      AND NOT EXISTS (SELECT 1 FROM outbox_atendimento o WHERE o.loja_id=chegadas_atendimento.loja_id AND o.contato_id=chegadas_atendimento.contato_id)`,
      )
      .run(limite);
    this.limparMarcosOrfaos();
  }
  private limparMarcosOrfaos(): void {
    this.banco
      .prepare(
        'DELETE FROM marcos_entradas_processadas WHERE NOT EXISTS (SELECT 1 FROM chegadas_atendimento c WHERE c.loja_id=marcos_entradas_processadas.loja_id AND c.contato_id=marcos_entradas_processadas.contato_id)',
      )
      .run();
  }
  private obter(loja: string, contato: string): LinhaCiclo | undefined {
    return this.banco
      .prepare(
        'SELECT geracao,reiniciada_em_ms,correlacao,marco_chegada FROM ciclos_atendimento WHERE loja_id=? AND contato_id=?',
      )
      .get(loja, contato) as LinhaCiclo | undefined;
  }
}
