import { DatabaseSync } from 'node:sqlite';
import type {
  ConfiguracaoAtendimentoLoja,
  FilaSaidaAtendimento,
  MensagemSaidaAtendimento,
  PersistenciaAtendimento,
  ResultadoEnvioSaida,
  TransacaoAtendimento,
} from '@contracts/index';
import { err, ok, type Result } from '@shared/result';
import { validarSchemaAtendimento } from './schema-atendimento-sqlite';
import type {
  ControleConversasAtendimento,
  EntradaRetomadaBot,
} from '@contracts/controle-conversas-atendimento';
import { ControleConversasAtendimentoSqlite } from './controle-conversas-atendimento-sqlite';
import {
  TransacaoAtendimentoSqlite,
  validarConfiguracaoAtendimento,
  validarMensagemSaida,
} from './transacao-atendimento-sqlite';

const VERSAO_SCHEMA_ATENDIMENTO = 2;
const DIA_EM_MS = 24 * 60 * 60 * 1_000;
const RETENCAO_MENSAGEM_PADRAO_MS = 180 * DIA_EM_MS;
const RETENCAO_AUDITORIA_PADRAO_MS = 365 * DIA_EM_MS;

type LinhaConfiguracao = Readonly<{ configuracao_json: string }>;
type LinhaMensagemSaida = Readonly<{
  contato_id: string;
  correlacao_origem: string;
  criada_em_ms: number;
  finalidade: string;
  idempotencia: string;
  loja_id: string;
  mensagem_json: string;
}>;

export type ConfiguracaoInicialAtendimentoSqlite = Readonly<{
  configuracao: ConfiguracaoAtendimentoLoja;
  lojaId: string;
}>;

type PoliticaRetencaoAtendimentoSqlite = Readonly<{
  auditoriaMs?: number;
  mensagemMs?: number;
}>;

export class PersistenciaAtendimentoSqlite
  implements PersistenciaAtendimento, FilaSaidaAtendimento, ControleConversasAtendimento
{
  private operacao: Promise<void> = Promise.resolve();
  private readonly banco: DatabaseSync;
  private readonly controle: ControleConversasAtendimentoSqlite;
  private readonly retencaoAuditoriaMs: number;
  private readonly retencaoMensagemMs: number;

  constructor(
    caminhoBanco: string,
    configuracoesIniciais: readonly ConfiguracaoInicialAtendimentoSqlite[] = [],
    politicaRetencao: PoliticaRetencaoAtendimentoSqlite = {},
  ) {
    this.retencaoAuditoriaMs = validarRetencao(
      politicaRetencao.auditoriaMs ?? RETENCAO_AUDITORIA_PADRAO_MS,
    );
    this.retencaoMensagemMs = validarRetencao(
      politicaRetencao.mensagemMs ?? RETENCAO_MENSAGEM_PADRAO_MS,
    );
    this.banco = new DatabaseSync(caminhoBanco);
    try {
      this.prepararBanco();
      this.controle = new ControleConversasAtendimentoSqlite(this.banco);
      this.recuperarEnviosInterrompidos();
      this.aplicarRetencaoOperacional();
      for (const item of configuracoesIniciais) {
        this.gravarConfiguracao(item.lojaId, item.configuracao);
      }
    } catch (erro) {
      this.banco.close();
      throw erro;
    }
  }

  listarConversasSuspensas(lojaId: string) {
    return this.serializar(() => this.controle.listar(lojaId));
  }

  retomarConversa(lojaId: string, entrada: EntradaRetomadaBot) {
    return this.serializar(() => this.controle.retomar(lojaId, entrada));
  }

  salvarConfiguracao(lojaId: string, configuracao: ConfiguracaoAtendimentoLoja): Promise<void> {
    return this.serializar(() => {
      this.gravarConfiguracao(lojaId, configuracao);
      return Promise.resolve();
    });
  }

  reservarMensagem(
    lojaId: string,
    correlacaoOrigem: string,
  ): Promise<MensagemSaidaAtendimento | undefined> {
    return this.serializar(() => {
      this.banco.exec('BEGIN IMMEDIATE');
      try {
        const linha = this.banco
          .prepare(
            `SELECT idempotencia, loja_id, contato_id, correlacao_origem, finalidade,
                  criada_em_ms, mensagem_json
             FROM outbox_atendimento
             WHERE loja_id = ? AND correlacao_origem = ? AND estado = 'pendente'
             ORDER BY criada_em_ms, idempotencia LIMIT 1`,
          )
          .get(lojaId, correlacaoOrigem) as LinhaMensagemSaida | undefined;
        if (linha === undefined) {
          this.banco.exec('COMMIT');
          return Promise.resolve(undefined);
        }
        const mensagem = validarMensagemSaida(linha.mensagem_json);
        validarConsistenciaMensagemSaida(linha, mensagem);
        const reserva = this.banco
          .prepare(
            `UPDATE outbox_atendimento SET estado = 'enviando', atualizada_em_ms = ?
             WHERE idempotencia = ? AND estado = 'pendente'`,
          )
          .run(Date.now(), mensagem.idempotencia);
        if (reserva.changes !== 1) throw new Error('A mensagem de saída não pôde ser reservada.');
        this.banco.exec('COMMIT');
        return Promise.resolve(mensagem);
      } catch (erro) {
        this.reverterTransacao();
        throw erro;
      }
    });
  }

  concluirMensagem(idempotencia: string, resultado: ResultadoEnvioSaida): Promise<void> {
    return this.serializar(() => {
      const atualizacao = this.banco
        .prepare(
          `UPDATE outbox_atendimento
           SET estado = ?, identificador_externo = ?, atualizada_em_ms = ?
           WHERE idempotencia = ? AND estado = 'enviando'`,
        )
        .run(resultado.estado, resultado.identificadorExterno ?? null, Date.now(), idempotencia);
      if (atualizacao.changes !== 1) throw new Error('A mensagem de saída não estava reservada.');
      return Promise.resolve();
    });
  }

  private gravarConfiguracao(lojaId: string, configuracao: ConfiguracaoAtendimentoLoja): void {
    const linhaAtual = this.banco
      .prepare('SELECT configuracao_json FROM configuracoes_atendimento WHERE loja_id = ?')
      .get(lojaId) as LinhaConfiguracao | undefined;
    const configuracaoAtual =
      linhaAtual === undefined
        ? undefined
        : validarConfiguracaoAtendimento(JSON.parse(linhaAtual.configuracao_json));
    const configuracaoCompleta = validarConfiguracaoAtendimento({
      ...configuracaoAtual,
      ...configuracao,
      menu: { ...configuracaoAtual?.menu, ...configuracao.menu },
    });
    this.banco
      .prepare(
        `INSERT INTO configuracoes_atendimento (loja_id, configuracao_json)
         VALUES (?, ?)
         ON CONFLICT(loja_id) DO UPDATE SET configuracao_json = excluded.configuracao_json`,
      )
      .run(lojaId, JSON.stringify(configuracaoCompleta));
  }

  executar<T>(
    operacao: (transacao: TransacaoAtendimento) => Promise<T>,
  ): Promise<
    Result<T, { codigo: 'TRANSACAO_ATENDIMENTO_FALHOU'; mensagem: string; recuperavel: boolean }>
  > {
    return this.serializar(async () => {
      let transacaoAberta = false;
      try {
        this.banco.exec('BEGIN IMMEDIATE');
        transacaoAberta = true;
        const resultado = await operacao(new TransacaoAtendimentoSqlite(this.banco));
        this.banco.exec('COMMIT');
        return ok(resultado);
      } catch {
        if (transacaoAberta) this.reverterTransacao();
        return err({
          codigo: 'TRANSACAO_ATENDIMENTO_FALHOU',
          mensagem: 'Não foi possível concluir o atendimento local.',
          recuperavel: true,
        });
      }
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
      'CREATE TABLE IF NOT EXISTS migrations_atendimento (versao INTEGER PRIMARY KEY, aplicada_em_ms INTEGER NOT NULL)',
    );
    const maiorVersao = this.banco
      .prepare('SELECT COALESCE(MAX(versao), 0) AS versao FROM migrations_atendimento')
      .get() as Readonly<{ versao: number }>;
    if (maiorVersao.versao > VERSAO_SCHEMA_ATENDIMENTO) {
      throw new Error(
        'A base local de atendimento foi criada por uma versão mais nova do aplicativo.',
      );
    }
    if (maiorVersao.versao === VERSAO_SCHEMA_ATENDIMENTO) {
      validarSchemaAtendimento(this.banco);
      return;
    }

    this.banco.exec('BEGIN IMMEDIATE');
    try {
      if (maiorVersao.versao === 0) this.criarSchemaInicial();
      else this.migrarSchema(maiorVersao.versao);
      this.banco
        .prepare('INSERT INTO migrations_atendimento (versao, aplicada_em_ms) VALUES (?, ?)')
        .run(VERSAO_SCHEMA_ATENDIMENTO, Date.now());
      validarSchemaAtendimento(this.banco);
      this.banco.exec('COMMIT');
    } catch (erro) {
      this.reverterTransacao();
      throw erro;
    }
  }

  private criarSchemaInicial(): void {
    this.banco.exec(`
      CREATE TABLE eventos_atendimento (
        loja_id TEXT NOT NULL, correlacao TEXT NOT NULL, contato_id TEXT NOT NULL,
        recebida_em_ms INTEGER NOT NULL, resultado TEXT, PRIMARY KEY (loja_id, correlacao)
      );
      CREATE TABLE configuracoes_atendimento (
        loja_id TEXT PRIMARY KEY, configuracao_json TEXT NOT NULL
      );
      CREATE TABLE conversas_atendimento (
        loja_id TEXT NOT NULL, contato_id TEXT NOT NULL, estado TEXT NOT NULL,
        ultima_interacao_em_ms INTEGER NOT NULL, PRIMARY KEY (loja_id, contato_id)
      );
      CREATE TABLE preferencias_atendimento (
        loja_id TEXT NOT NULL, contato_id TEXT NOT NULL, escopo TEXT NOT NULL,
        registrada_em_ms INTEGER NOT NULL, PRIMARY KEY (loja_id, contato_id, escopo)
      );
      CREATE TABLE outbox_atendimento (
        idempotencia TEXT PRIMARY KEY, loja_id TEXT NOT NULL, contato_id TEXT NOT NULL,
        correlacao_origem TEXT NOT NULL, finalidade TEXT NOT NULL, criada_em_ms INTEGER NOT NULL,
        mensagem_json TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'pendente',
        identificador_externo TEXT, atualizada_em_ms INTEGER
      );
      CREATE TABLE processamentos_atendimento (
        loja_id TEXT NOT NULL, correlacao TEXT NOT NULL, contato_id TEXT NOT NULL,
        motivo TEXT NOT NULL, criado_em_ms INTEGER NOT NULL, PRIMARY KEY (loja_id, correlacao, motivo)
      );
      CREATE INDEX eventos_atendimento_contato_idx
        ON eventos_atendimento (loja_id, contato_id, recebida_em_ms);
      CREATE INDEX outbox_atendimento_pendente_idx
        ON outbox_atendimento (estado, criada_em_ms);
    `);
  }

  private migrarSchema(versaoAtual: number): void {
    if (versaoAtual !== 1) throw new Error('Versão local de atendimento não suportada.');
    this.banco.exec('ALTER TABLE outbox_atendimento ADD COLUMN identificador_externo TEXT');
    this.banco.exec('ALTER TABLE outbox_atendimento ADD COLUMN atualizada_em_ms INTEGER');
  }

  private recuperarEnviosInterrompidos(): void {
    this.banco
      .prepare(
        `UPDATE outbox_atendimento SET estado = 'indeterminada', atualizada_em_ms = ?
         WHERE estado IN ('pendente', 'enviando')`,
      )
      .run(Date.now());
  }

  private aplicarRetencaoOperacional(): void {
    const agoraEmMs = Date.now();
    const limiteMensagemEmMs = agoraEmMs - this.retencaoMensagemMs;
    const limiteAuditoriaEmMs = agoraEmMs - this.retencaoAuditoriaMs;
    this.banco.exec('BEGIN IMMEDIATE');
    try {
      this.banco
        .prepare('DELETE FROM outbox_atendimento WHERE criada_em_ms < ?')
        .run(limiteMensagemEmMs);
      this.banco
        .prepare('DELETE FROM processamentos_atendimento WHERE criado_em_ms < ?')
        .run(limiteAuditoriaEmMs);
      this.banco
        .prepare('DELETE FROM eventos_atendimento WHERE recebida_em_ms < ?')
        .run(limiteAuditoriaEmMs);
      this.controle.aplicarRetencao(limiteAuditoriaEmMs);
      this.banco
        .prepare('DELETE FROM conversas_atendimento WHERE ultima_interacao_em_ms < ?')
        .run(limiteAuditoriaEmMs);
      this.banco.exec('COMMIT');
    } catch (erro) {
      this.reverterTransacao();
      throw erro;
    }
  }

  private reverterTransacao(): void {
    try {
      this.banco.exec('ROLLBACK');
    } catch {
      // Não existe transação aberta para reverter.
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

function validarRetencao(valor: number): number {
  if (!Number.isSafeInteger(valor) || valor <= 0) {
    throw new Error('Política de retenção do atendimento inválida.');
  }
  return valor;
}

function validarConsistenciaMensagemSaida(
  linha: LinhaMensagemSaida,
  mensagem: MensagemSaidaAtendimento,
): void {
  const consistente =
    linha.loja_id === mensagem.lojaId &&
    linha.correlacao_origem === mensagem.correlacaoOrigem &&
    linha.contato_id === mensagem.contatoId &&
    linha.idempotencia === mensagem.idempotencia &&
    linha.finalidade === mensagem.finalidade &&
    linha.criada_em_ms === mensagem.criadaEmMs;
  if (!consistente) throw new Error('Mensagem de saída local inconsistente.');
}
