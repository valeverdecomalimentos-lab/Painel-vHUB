import { DatabaseSync } from 'node:sqlite';

const VERSAO_SCHEMA_OUTBOX_RETENCAO = 1;
const JANELA_MINIMA_CONTATO_MS = 24 * 60 * 60 * 1_000;

type LinhaOutbox = Readonly<{
  agendada_em_ms: number;
  corpo: string;
  contato_id: string;
  criada_em_ms: number;
  idempotencia: string;
  loja_id: string;
  snapshot_checksum: string;
  telefone: string;
}>;

export type MensagemRetencaoPendente = Readonly<{
  agendadaEmMs: number;
  corpo: string;
  contatoId: string;
  criadaEmMs: number;
  idempotencia: string;
  lojaId: string;
  snapshotChecksum: string;
  telefone: string;
}>;

export type ResultadoEnfileirarRetencao = 'enfileirada' | 'idempotente' | 'limite_frequencia';

export class OutboxRetencaoSqlite {
  private operacao: Promise<void> = Promise.resolve();
  private readonly banco: DatabaseSync;

  constructor(caminhoBanco: string) {
    this.banco = new DatabaseSync(caminhoBanco);
    try {
      this.prepararBanco();
      this.recuperarEnviosInterrompidos();
    } catch (erro) {
      this.banco.close();
      throw erro;
    }
  }

  enfileirar(mensagem: MensagemRetencaoPendente): Promise<ResultadoEnfileirarRetencao> {
    return this.serializar(() => {
      validarMensagem(mensagem);
      this.banco.exec('BEGIN IMMEDIATE');
      try {
        const existente = this.banco
          .prepare('SELECT idempotencia FROM outbox_retencao WHERE idempotencia = ?')
          .get(mensagem.idempotencia) as Readonly<{ idempotencia: string }> | undefined;
        if (existente !== undefined) {
          this.banco.exec('COMMIT');
          return Promise.resolve('idempotente');
        }
        const desde = mensagem.criadaEmMs - JANELA_MINIMA_CONTATO_MS;
        const recente = this.banco
          .prepare(
            `SELECT idempotencia FROM outbox_retencao
             WHERE loja_id = ? AND contato_id = ? AND criada_em_ms > ? LIMIT 1`,
          )
          .get(mensagem.lojaId, mensagem.contatoId, desde) as
          Readonly<{ idempotencia: string }> | undefined;
        if (recente !== undefined) {
          this.banco.exec('COMMIT');
          return Promise.resolve('limite_frequencia');
        }
        this.banco
          .prepare(
            `INSERT INTO outbox_retencao
             (idempotencia, loja_id, contato_id, telefone, corpo, snapshot_checksum,
              agendada_em_ms, criada_em_ms, estado)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pendente')`,
          )
          .run(
            mensagem.idempotencia,
            mensagem.lojaId,
            mensagem.contatoId,
            mensagem.telefone,
            mensagem.corpo,
            mensagem.snapshotChecksum,
            mensagem.agendadaEmMs,
            mensagem.criadaEmMs,
          );
        this.banco.exec('COMMIT');
        return Promise.resolve('enfileirada');
      } catch (erro) {
        this.reverterTransacao();
        throw erro;
      }
    });
  }

  reservarProxima(agoraEmMs: number): Promise<MensagemRetencaoPendente | undefined> {
    return this.serializar(() => {
      validarHorario(agoraEmMs, 'Horário de reserva inválido.');
      this.banco.exec('BEGIN IMMEDIATE');
      try {
        const linha = this.banco
          .prepare(
            `SELECT idempotencia, loja_id, contato_id, telefone, corpo, snapshot_checksum,
                    agendada_em_ms, criada_em_ms
             FROM outbox_retencao WHERE estado = 'pendente' AND agendada_em_ms <= ?
             ORDER BY agendada_em_ms, criada_em_ms, idempotencia LIMIT 1`,
          )
          .get(agoraEmMs) as LinhaOutbox | undefined;
        if (linha === undefined) {
          this.banco.exec('COMMIT');
          return Promise.resolve(undefined);
        }
        const reserva = this.banco
          .prepare(
            `UPDATE outbox_retencao SET estado = 'enviando', atualizada_em_ms = ?
             WHERE idempotencia = ? AND estado = 'pendente'`,
          )
          .run(agoraEmMs, linha.idempotencia);
        if (reserva.changes !== 1)
          throw new Error('A mensagem de retenção não pôde ser reservada.');
        this.banco.exec('COMMIT');
        return Promise.resolve(converterLinha(linha));
      } catch (erro) {
        this.reverterTransacao();
        throw erro;
      }
    });
  }

  concluir(
    idempotencia: string,
    resultado: Readonly<{ estado: 'enviada' | 'falha'; identificadorExterno?: string }>,
    agoraEmMs: number,
  ): Promise<void> {
    return this.serializar(() => {
      validarIdentificador('idempotência', idempotencia);
      validarHorario(agoraEmMs, 'Horário de conclusão inválido.');
      const atualizado = this.banco
        .prepare(
          `UPDATE outbox_retencao
           SET estado = ?, identificador_externo = ?, atualizada_em_ms = ?
           WHERE idempotencia = ? AND estado = 'enviando'`,
        )
        .run(resultado.estado, resultado.identificadorExterno ?? null, agoraEmMs, idempotencia);
      if (atualizado.changes !== 1) throw new Error('A mensagem de retenção não estava reservada.');
      return Promise.resolve();
    });
  }

  fechar(): void {
    this.banco.close();
  }

  private prepararBanco(): void {
    this.banco.exec('PRAGMA foreign_keys = ON');
    this.banco.exec('PRAGMA journal_mode = WAL');
    this.banco.exec('PRAGMA busy_timeout = 5000');
    this.banco.exec(
      'CREATE TABLE IF NOT EXISTS migrations_outbox_retencao (versao INTEGER PRIMARY KEY, aplicada_em_ms INTEGER NOT NULL)',
    );
    const atual = this.banco
      .prepare('SELECT COALESCE(MAX(versao), 0) AS versao FROM migrations_outbox_retencao')
      .get() as Readonly<{ versao: number }>;
    if (atual.versao > VERSAO_SCHEMA_OUTBOX_RETENCAO)
      throw new Error('A outbox de retenção foi criada por versão mais nova do aplicativo.');
    if (atual.versao === VERSAO_SCHEMA_OUTBOX_RETENCAO) return;
    this.banco.exec('BEGIN IMMEDIATE');
    try {
      if (atual.versao !== 0) throw new Error('Versão da outbox de retenção não suportada.');
      this.criarSchemaInicial();
      this.banco
        .prepare('INSERT INTO migrations_outbox_retencao (versao, aplicada_em_ms) VALUES (?, ?)')
        .run(VERSAO_SCHEMA_OUTBOX_RETENCAO, Date.now());
      this.banco.exec('COMMIT');
    } catch (erro) {
      this.reverterTransacao();
      throw erro;
    }
  }

  private criarSchemaInicial(): void {
    this.banco.exec(`
      CREATE TABLE outbox_retencao (
        idempotencia TEXT PRIMARY KEY, loja_id TEXT NOT NULL, contato_id TEXT NOT NULL,
        telefone TEXT NOT NULL, corpo TEXT NOT NULL, snapshot_checksum TEXT NOT NULL,
        agendada_em_ms INTEGER NOT NULL, criada_em_ms INTEGER NOT NULL,
        estado TEXT NOT NULL CHECK (estado IN ('pendente', 'enviando', 'enviada', 'falha', 'indeterminada')),
        identificador_externo TEXT, atualizada_em_ms INTEGER
      );
      CREATE INDEX outbox_retencao_pronta_idx
        ON outbox_retencao (estado, agendada_em_ms, criada_em_ms);
      CREATE INDEX outbox_retencao_frequencia_idx
        ON outbox_retencao (loja_id, contato_id, criada_em_ms);
    `);
  }

  private recuperarEnviosInterrompidos(): void {
    this.banco
      .prepare(
        `UPDATE outbox_retencao SET estado = 'indeterminada', atualizada_em_ms = ? WHERE estado = 'enviando'`,
      )
      .run(Date.now());
  }

  private reverterTransacao(): void {
    try {
      this.banco.exec('ROLLBACK');
    } catch {
      // A transação já foi encerrada pelo SQLite.
    }
  }

  private serializar<T>(operacao: () => Promise<T>): Promise<T> {
    const resultado = this.operacao.then(operacao, operacao);
    this.operacao = resultado.then(
      () => undefined,
      () => undefined,
    );
    return resultado;
  }
}

function converterLinha(linha: LinhaOutbox): MensagemRetencaoPendente {
  return {
    agendadaEmMs: linha.agendada_em_ms,
    corpo: linha.corpo,
    contatoId: linha.contato_id,
    criadaEmMs: linha.criada_em_ms,
    idempotencia: linha.idempotencia,
    lojaId: linha.loja_id,
    snapshotChecksum: linha.snapshot_checksum,
    telefone: linha.telefone,
  };
}

function validarMensagem(mensagem: MensagemRetencaoPendente): void {
  validarIdentificador('idempotência', mensagem.idempotencia);
  validarIdentificador('loja', mensagem.lojaId);
  validarIdentificador('contato', mensagem.contatoId);
  if (!/^\d{10,15}$/.test(mensagem.telefone)) throw new Error('Telefone de retenção inválido.');
  if (!mensagem.corpo.trim() || mensagem.corpo.length > 4_096)
    throw new Error('Corpo da mensagem de retenção inválido.');
  if (!/^[a-f0-9]{64}$/i.test(mensagem.snapshotChecksum))
    throw new Error('Checksum do snapshot Consumer inválido.');
  validarHorario(mensagem.criadaEmMs, 'Data de criação da retenção inválida.');
  validarHorario(mensagem.agendadaEmMs, 'Data de agendamento da retenção inválida.');
  if (mensagem.agendadaEmMs < mensagem.criadaEmMs)
    throw new Error('A retenção não pode ser agendada no passado.');
}

function validarIdentificador(rotulo: string, valor: string): void {
  if (!valor.trim() || valor.length > 160) throw new Error(`Identificador de ${rotulo} inválido.`);
}

function validarHorario(valor: number, mensagem: string): void {
  if (!Number.isSafeInteger(valor) || valor <= 0) throw new Error(mensagem);
}
