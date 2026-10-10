import { DatabaseSync } from 'node:sqlite';
import { CONSULTAS_GRUPOS_CONSUMER } from './consultas-consumer';
import {
  validarCompatibilidadeSchemaConsumer,
  type GrupoConsumer,
} from './contrato-schema-consumer';
import type { ExtracaoConsumer } from './extrator-consumer-isolado';
import {
  complementarTelefonesContatos,
  lerComplementosContatos,
} from './complementos-contatos-consumer';

const VERSAO_SCHEMA_PROJECAO = 3;

type ValorConsumer = boolean | number | string | null;
type RegistroConsumer = Readonly<Record<string, ValorConsumer>>;
type LinhaSnapshot = Readonly<{
  backup_em_ms: number | null;
  checksum: string;
  contagens_json: string;
  extraido_em_ms: number;
  id: number;
  importado_em_ms: number;
  origem: string;
}>;

export type EntradaImportacaoConsumer = Readonly<{
  backupEmMs?: number | null;
  checksum: string;
  extracao: ExtracaoConsumer;
  extraidoEmMs: number;
  lojaId: string;
  origem: string;
}>;

export type SnapshotConsumerProjetado = Readonly<{
  backupEmMs: number | null;
  checksum: string;
  contagens: Readonly<Record<GrupoConsumer, number>>;
  extraidoEmMs: number;
  id: number;
  importadoEmMs: number;
  origem: string;
}>;

export type ResultadoImportacaoConsumer = Readonly<{
  contatosComplementados?: number;
  idempotente: boolean;
  snapshot: SnapshotConsumerProjetado;
}>;

export class ProjecaoConsumerSqlite {
  private operacao: Promise<void> = Promise.resolve();
  private readonly banco: DatabaseSync;

  constructor(caminhoBanco: string) {
    this.banco = new DatabaseSync(caminhoBanco);
    try {
      this.prepararBanco();
    } catch (erro) {
      this.banco.close();
      throw erro;
    }
  }

  importar(entrada: EntradaImportacaoConsumer): Promise<ResultadoImportacaoConsumer> {
    return this.serializar<ResultadoImportacaoConsumer>(() => {
      const importacao = validarImportacao(entrada);
      this.banco.exec('BEGIN IMMEDIATE');
      try {
        const existente = this.buscarPorChecksum(importacao.lojaId, importacao.checksum);
        if (existente !== undefined) {
          const contatosComplementados = complementarTelefonesContatos(
            this.banco,
            existente.id,
            importacao.grupos.contatos,
          );
          this.banco.exec('COMMIT');
          return Promise.resolve({
            idempotente: true,
            snapshot: converterSnapshot(existente),
            contatosComplementados,
          });
        }
        const importadoEmMs = Date.now();
        const resultado = this.banco
          .prepare(
            `INSERT INTO snapshots_consumer
             (loja_id, checksum, origem, extraido_em_ms, importado_em_ms, backup_em_ms, estado, schema_json, contagens_json)
             VALUES (?, ?, ?, ?, ?, ?, 'preparando', ?, ?)`,
          )
          .run(
            importacao.lojaId,
            importacao.checksum,
            importacao.origem,
            importacao.extraidoEmMs,
            importadoEmMs,
            importacao.backupEmMs ?? null,
            JSON.stringify(importacao.extracao.schema),
            JSON.stringify(importacao.contagens),
          );
        const snapshotId = Number(resultado.lastInsertRowid);
        this.gravarRegistros(snapshotId, importacao.grupos);
        this.reconciliarContagens(snapshotId, importacao.contagens);
        const fechamento = this.banco
          .prepare(
            `UPDATE snapshots_consumer SET estado = 'fechado' WHERE id = ? AND estado = 'preparando'`,
          )
          .run(snapshotId);
        if (fechamento.changes !== 1) throw new Error('O snapshot Consumer não pôde ser fechado.');
        const linha = this.buscarPorId(snapshotId);
        if (linha === undefined) throw new Error('O snapshot Consumer fechado não foi localizado.');
        this.banco.exec('COMMIT');
        return Promise.resolve({ idempotente: false, snapshot: converterSnapshot(linha) });
      } catch (erro) {
        this.reverterTransacao();
        throw erro;
      }
    });
  }

  obterAtual(lojaId: string): Promise<SnapshotConsumerProjetado | undefined> {
    return this.serializar(() => {
      validarIdentificador('loja', lojaId);
      const linha = this.banco
        .prepare(
          `SELECT id, checksum, origem, extraido_em_ms, importado_em_ms, backup_em_ms, contagens_json
           FROM snapshots_consumer
           WHERE loja_id = ? AND estado = 'fechado'
           ORDER BY importado_em_ms DESC, id DESC LIMIT 1`,
        )
        .get(lojaId) as LinhaSnapshot | undefined;
      return Promise.resolve(linha === undefined ? undefined : converterSnapshot(linha));
    });
  }

  listarRegistros(snapshotId: number, grupo: GrupoConsumer): Promise<readonly RegistroConsumer[]> {
    return this.serializar(() => {
      if (!Number.isSafeInteger(snapshotId) || snapshotId <= 0)
        throw new Error('Identificador de snapshot Consumer inválido.');
      if (!GRUPOS_CONSUMER.has(grupo)) throw new Error('Grupo Consumer inválido.');
      const linhas = this.banco
        .prepare(
          `SELECT chave, registro_json FROM registros_consumer
           WHERE snapshot_id = ? AND grupo = ? ORDER BY chave`,
        )
        .all(snapshotId, grupo) as unknown as readonly Readonly<{
        chave: string;
        registro_json: string;
      }>[];
      const complementos =
        grupo === 'contatos'
          ? lerComplementosContatos(this.banco, snapshotId)
          : new Map<string, RegistroConsumer>();
      return Promise.resolve(
        linhas.map(({ chave, registro_json: registro }) => ({
          ...validarRegistroPersistido(registro),
          ...complementos.get(chave),
        })),
      );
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
      'CREATE TABLE IF NOT EXISTS migrations_projecao_consumer (versao INTEGER PRIMARY KEY, aplicada_em_ms INTEGER NOT NULL)',
    );
    const atual = this.banco
      .prepare('SELECT COALESCE(MAX(versao), 0) AS versao FROM migrations_projecao_consumer')
      .get() as Readonly<{ versao: number }>;
    if (atual.versao > VERSAO_SCHEMA_PROJECAO)
      throw new Error('A projeção Consumer foi criada por uma versão mais nova do aplicativo.');
    if (atual.versao === VERSAO_SCHEMA_PROJECAO) return;
    this.banco.exec('BEGIN IMMEDIATE');
    try {
      if (atual.versao === 0) this.criarSchemaInicial();
      else if (![1, 2].includes(atual.versao))
        throw new Error('Versão da projeção Consumer não suportada.');
      if (atual.versao < 2)
        this.banco.exec('ALTER TABLE snapshots_consumer ADD COLUMN backup_em_ms INTEGER');
      this.banco.exec(`CREATE TABLE IF NOT EXISTS complementos_contatos_consumer (
        snapshot_id INTEGER NOT NULL REFERENCES snapshots_consumer(id), chave TEXT NOT NULL,
        registro_json TEXT NOT NULL, PRIMARY KEY (snapshot_id, chave)
      )`);
      this.banco
        .prepare('INSERT INTO migrations_projecao_consumer (versao, aplicada_em_ms) VALUES (?, ?)')
        .run(VERSAO_SCHEMA_PROJECAO, Date.now());
      this.banco.exec('COMMIT');
    } catch (erro) {
      this.reverterTransacao();
      throw erro;
    }
  }

  private criarSchemaInicial(): void {
    this.banco.exec(`
      CREATE TABLE snapshots_consumer (
        id INTEGER PRIMARY KEY, loja_id TEXT NOT NULL, checksum TEXT NOT NULL,
        origem TEXT NOT NULL, extraido_em_ms INTEGER NOT NULL, importado_em_ms INTEGER NOT NULL,
        estado TEXT NOT NULL CHECK (estado IN ('preparando', 'fechado')),
        schema_json TEXT NOT NULL, contagens_json TEXT NOT NULL,
        UNIQUE (loja_id, checksum)
      );
      CREATE TABLE registros_consumer (
        snapshot_id INTEGER NOT NULL REFERENCES snapshots_consumer(id), grupo TEXT NOT NULL,
        chave TEXT NOT NULL, registro_json TEXT NOT NULL,
        PRIMARY KEY (snapshot_id, grupo, chave)
      );
      CREATE INDEX snapshots_consumer_atual_idx
        ON snapshots_consumer (loja_id, estado, importado_em_ms DESC);
      CREATE INDEX registros_consumer_grupo_idx
        ON registros_consumer (snapshot_id, grupo, chave);
      CREATE TRIGGER snapshots_consumer_fechado_imutavel
      BEFORE UPDATE ON snapshots_consumer WHEN OLD.estado = 'fechado'
      BEGIN SELECT RAISE(ABORT, 'Snapshot Consumer fechado é imutável'); END;
    `);
  }

  private gravarRegistros(
    snapshotId: number,
    grupos: Readonly<Record<GrupoConsumer, readonly RegistroConsumer[]>>,
  ): void {
    const inserir = this.banco.prepare(
      `INSERT INTO registros_consumer (snapshot_id, grupo, chave, registro_json) VALUES (?, ?, ?, ?)`,
    );
    for (const consulta of CONSULTAS_GRUPOS_CONSUMER) {
      for (const registro of grupos[consulta.grupo]) {
        const chave = registro[consulta.consulta.chave];
        if (chave === undefined) throw new Error('Registro Consumer sem chave após validação.');
        inserir.run(snapshotId, consulta.grupo, String(chave), JSON.stringify(registro));
      }
    }
  }

  private reconciliarContagens(
    snapshotId: number,
    esperadas: Readonly<Record<GrupoConsumer, number>>,
  ): void {
    for (const grupo of GRUPOS_CONSUMER) {
      const linha = this.banco
        .prepare(
          'SELECT COUNT(*) AS quantidade FROM registros_consumer WHERE snapshot_id = ? AND grupo = ?',
        )
        .get(snapshotId, grupo) as Readonly<{ quantidade: number }>;
      if (linha.quantidade !== esperadas[grupo])
        throw new Error(`Reconciliação Consumer falhou para o grupo ${grupo}.`);
    }
  }

  private buscarPorChecksum(lojaId: string, checksum: string): LinhaSnapshot | undefined {
    return this.banco
      .prepare(
        `SELECT id, checksum, origem, extraido_em_ms, importado_em_ms, backup_em_ms, contagens_json
         FROM snapshots_consumer WHERE loja_id = ? AND checksum = ? AND estado = 'fechado'`,
      )
      .get(lojaId, checksum) as LinhaSnapshot | undefined;
  }

  private buscarPorId(id: number): LinhaSnapshot | undefined {
    return this.banco
      .prepare(
        `SELECT id, checksum, origem, extraido_em_ms, importado_em_ms, backup_em_ms, contagens_json
         FROM snapshots_consumer WHERE id = ? AND estado = 'fechado'`,
      )
      .get(id) as LinhaSnapshot | undefined;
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

const GRUPOS_CONSUMER = new Set<GrupoConsumer>(CONSULTAS_GRUPOS_CONSUMER.map(({ grupo }) => grupo));

function validarImportacao(entrada: EntradaImportacaoConsumer): Readonly<{
  backupEmMs?: number | null;
  checksum: string;
  contagens: Readonly<Record<GrupoConsumer, number>>;
  extracao: ExtracaoConsumer;
  extraidoEmMs: number;
  grupos: Readonly<Record<GrupoConsumer, readonly RegistroConsumer[]>>;
  lojaId: string;
  origem: string;
}> {
  validarIdentificador('loja', entrada.lojaId);
  if (!/^[a-f0-9]{64}$/i.test(entrada.checksum)) throw new Error('Checksum Consumer inválido.');
  if (!Number.isSafeInteger(entrada.extraidoEmMs) || entrada.extraidoEmMs <= 0)
    throw new Error('Data de extração Consumer inválida.');
  validarDataBackup(entrada.backupEmMs);
  if (!entrada.origem.trim()) throw new Error('Origem do snapshot Consumer ausente.');
  if (!validarCompatibilidadeSchemaConsumer(entrada.extracao.schema).compativel)
    throw new Error('O schema da extração Consumer não é compatível.');
  const grupos = {} as Record<GrupoConsumer, readonly RegistroConsumer[]>;
  const contagens = {} as Record<GrupoConsumer, number>;
  for (const consulta of CONSULTAS_GRUPOS_CONSUMER) {
    const registros = entrada.extracao.grupos[consulta.grupo];
    if (registros === undefined) throw new Error(`Grupo Consumer ausente: ${consulta.grupo}.`);
    const chaves = new Set<string>();
    for (const registro of registros) {
      validarRegistro(registro, consulta.consulta.chave);
      const chave = String(registro[consulta.consulta.chave]);
      if (chaves.has(chave)) throw new Error(`Chave Consumer duplicada em ${consulta.grupo}.`);
      chaves.add(chave);
    }
    grupos[consulta.grupo] = registros;
    contagens[consulta.grupo] = registros.length;
  }
  return { ...entrada, contagens, grupos };
}

function validarDataBackup(instante: number | null | undefined): void {
  if (instante == null) return;
  if (!Number.isSafeInteger(instante) || instante <= 0)
    throw new Error('Data de origem do backup Consumer inválida.');
}

function validarRegistro(registro: Readonly<Record<string, ValorConsumer>>, chave: string): void {
  const valorChave = registro[chave];
  if (valorChave === null || valorChave === undefined || String(valorChave).trim() === '')
    throw new Error('Registro Consumer sem chave primária.');
  for (const valor of Object.values(registro)) {
    if (
      valor !== null &&
      typeof valor !== 'boolean' &&
      typeof valor !== 'number' &&
      typeof valor !== 'string'
    )
      throw new Error('Registro Consumer contém valor não serializável.');
    if (typeof valor === 'number' && !Number.isFinite(valor))
      throw new Error('Registro Consumer contém número inválido.');
  }
}

function validarRegistroPersistido(json: string): RegistroConsumer {
  const valor: unknown = JSON.parse(json);
  if (valor === null || Array.isArray(valor) || typeof valor !== 'object')
    throw new Error('Registro Consumer persistido inválido.');
  const registro = valor as Record<string, ValorConsumer>;
  for (const item of Object.values(registro)) {
    if (
      item !== null &&
      typeof item !== 'boolean' &&
      typeof item !== 'number' &&
      typeof item !== 'string'
    )
      throw new Error('Registro Consumer persistido inválido.');
  }
  return registro;
}

function converterSnapshot(linha: LinhaSnapshot): SnapshotConsumerProjetado {
  const contagens = JSON.parse(linha.contagens_json) as Record<GrupoConsumer, number>;
  for (const grupo of GRUPOS_CONSUMER) {
    if (!Number.isSafeInteger(contagens[grupo]) || contagens[grupo] < 0)
      throw new Error('Contagens persistidas do Consumer inválidas.');
  }
  return {
    backupEmMs: linha.backup_em_ms,
    checksum: linha.checksum,
    contagens,
    extraidoEmMs: linha.extraido_em_ms,
    id: linha.id,
    importadoEmMs: linha.importado_em_ms,
    origem: linha.origem,
  };
}

function validarIdentificador(rotulo: string, valor: string): void {
  if (!valor.trim() || valor.length > 160) throw new Error(`Identificador de ${rotulo} inválido.`);
}
