import {
  BarreiraProatividadeSqlite,
  type EstadoProtecaoProatividade,
} from './barreira-proatividade-sqlite';
import {
  CicloConexaoSqlite,
  reverterTransacaoSqlite,
  type EstadoOperacoesSqlite,
} from './ciclo-conexao-sqlite';
import { gravarConfiguracaoAtendimento } from './configuracoes-atendimento-sqlite';
import { DatabaseSync } from 'node:sqlite';
import type { RecusaProativaRecebida } from '@contracts/recusa-proativa';
import { registrarRecusaProativa } from './recusas-proativas-sqlite';
import { obterBloqueiosCampanhas } from './bloqueios-campanhas-sqlite';
import type {
  ConfiguracaoAtendimentoLoja,
  FalhaPersistenciaAtendimento,
  FilaSaidaAtendimento,
  MensagemSaidaAtendimento,
  PersistenciaAtendimento,
  ResultadoEnvioSaida,
  TransacaoAtendimento,
} from '@contracts/index';
import { err, ok, type Result } from '@shared/result';
import {
  validarSchemaAtendimento,
  validarRetencaoAtendimento as validarRetencao,
} from './schema-atendimento-sqlite';
import type {
  ControleConversasAtendimento,
  EntradaRetomadaBot,
} from '@contracts/controle-conversas-atendimento';
import { ControleConversasAtendimentoSqlite } from './controle-conversas-atendimento-sqlite';
import { PerfilLojaSqlite } from './perfil-loja-sqlite';
import { PedidosAtendimentoSqlite } from './pedidos-atendimento-sqlite';
import { IaPedidosSqlite } from './ia-pedidos-sqlite';
import type { ConfiguracaoIaPedido } from '@contracts/ia-pedido';
import type { EntradaRevisaoPedido } from '@contracts/pedidos-atendimento';
import type {
  ConsultaPedidosAtendimento,
  EntradaEdicaoPedido,
} from '@contracts/gestao-pedidos-atendimento';
import { IdentidadesContatosSqlite } from './identidades-contatos-sqlite';
import {
  reservarSaidaAtendimento,
  recuperarSaidasInterrompidas,
} from './reserva-saida-atendimento-sqlite';
import { CiclosAtendimentoSqlite } from './ciclos-atendimento-sqlite';
import { PausasHumanasAtendimentoSqlite } from './pausas-humanas-atendimento-sqlite';
import { criarControleProducaoPedidos } from './producao-pedidos-sqlite';
import type { ControleProducaoPedido } from '@contracts/producao-pedido';
import { ListasComprasAtendimentoSqlite } from './listas-compras-atendimento-sqlite';
import type { MensagemHumanaAtendimento } from '@contracts/pausa-humana-atendimento';
import { ContinuidadeAtendimentoSqlite } from './continuidade-atendimento-sqlite';
import type { ConfiguracaoPerfilLoja, PerfilLoja } from '@contracts/perfil-loja';
import { TransacaoAtendimentoSqlite } from './transacao-atendimento-sqlite';

const VERSAO_SCHEMA_ATENDIMENTO = 2;
const DIA_EM_MS = 24 * 60 * 60 * 1_000;
const RETENCAO_MENSAGEM_PADRAO_MS = 180 * DIA_EM_MS;
const RETENCAO_AUDITORIA_PADRAO_MS = 365 * DIA_EM_MS;

export type ConfiguracaoInicialAtendimentoSqlite = Readonly<{
  configuracao: ConfiguracaoAtendimentoLoja;
  lojaId: string;
}>;

type PoliticaRetencaoAtendimentoSqlite = Readonly<{
  auditoriaMs?: number;
  mensagemMs?: number;
}>;

export class PersistenciaAtendimentoSqlite
  implements
    PersistenciaAtendimento,
    FilaSaidaAtendimento,
    ControleConversasAtendimento,
    ConfiguracaoPerfilLoja
{
  private readonly cicloConexao: CicloConexaoSqlite;
  private readonly protecaoProatividade: BarreiraProatividadeSqlite;
  private readonly banco: DatabaseSync;
  private readonly controle: ControleConversasAtendimentoSqlite;
  private readonly perfil: PerfilLojaSqlite;
  private readonly pedidos: PedidosAtendimentoSqlite;
  private readonly iaPedidos: IaPedidosSqlite;
  readonly continuidade: ContinuidadeAtendimentoSqlite;
  readonly producao: ControleProducaoPedido;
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
    this.protecaoProatividade = new BarreiraProatividadeSqlite(caminhoBanco);
    this.cicloConexao = new CicloConexaoSqlite(this.banco, undefined, 256, () => {
      this.protecaoProatividade.bloquear();
    });
    try {
      this.prepararBanco();
      new CiclosAtendimentoSqlite(this.banco).preparar();
      new ListasComprasAtendimentoSqlite(this.banco).preparar();
      new PausasHumanasAtendimentoSqlite(this.banco).preparar();
      this.continuidade = new ContinuidadeAtendimentoSqlite(
        this.banco,
        (operacao) => this.serializar(operacao),
        Date.now,
        (operacao) => this.serializarProtegida(operacao),
      );
      this.controle = new ControleConversasAtendimentoSqlite(this.banco);
      this.perfil = new PerfilLojaSqlite(this.banco);
      this.pedidos = new PedidosAtendimentoSqlite(this.banco);
      this.pedidos.preparar();
      this.producao = criarControleProducaoPedidos(this.banco, (operacao) =>
        this.serializar(operacao),
      );
      new IdentidadesContatosSqlite(this.banco).preparar();
      this.iaPedidos = new IaPedidosSqlite(this.banco);
      this.iaPedidos.preparar();
      recuperarSaidasInterrompidas(this.banco);
      this.aplicarRetencaoOperacional();
      for (const item of configuracoesIniciais) {
        gravarConfiguracaoAtendimento(this.banco, item.lojaId, item.configuracao);
      }
    } catch (erro) {
      this.banco.close();
      throw erro;
    }
  }

  listarConversasSuspensas(lojaId: string) {
    return this.serializar(() => this.controle.listar(lojaId));
  }
  readonly bloqueiosCampanhas = (lojaId: string) =>
    this.serializar(() =>
      Promise.resolve(
        this.protecaoProatividade.bloquearConsulta(() =>
          obterBloqueiosCampanhas(this.banco, lojaId),
        ),
      ),
    );
  registrarRecusaProativa(entrada: RecusaProativaRecebida): Promise<void> {
    return this.serializarProtegida(() => {
      registrarRecusaProativa(this.banco, entrada);
      return Promise.resolve();
    }).catch((erro: unknown) => {
      this.protecaoProatividade.bloquear();
      throw erro;
    });
  }
  listarPedidos(lojaId: string, consulta?: ConsultaPedidosAtendimento) {
    return this.serializar(() => Promise.resolve(this.pedidos.listar(lojaId, consulta)));
  }
  editarPedido(lojaId: string, entrada: EntradaEdicaoPedido) {
    return this.serializar(() => Promise.resolve(this.pedidos.editar(lojaId, entrada)));
  }
  historicoPedido(lojaId: string, id: string) {
    return this.serializar(() => Promise.resolve(this.pedidos.linhaDoTempo(lojaId, id)));
  }
  registrarTelefoneContato(
    lojaId: string,
    contatoId: string,
    telefone: string,
    agora = Date.now(),
  ) {
    return this.serializar(() => {
      new IdentidadesContatosSqlite(this.banco).salvar(lojaId, contatoId, telefone, agora);
      return Promise.resolve();
    });
  }
  obterTelefoneContato(lojaId: string, contatoId: string) {
    return this.serializar(() =>
      Promise.resolve(new IdentidadesContatosSqlite(this.banco).obter(lojaId, contatoId)),
    );
  }
  obterConfiguracaoIaPedido(lojaId: string) {
    return this.serializar(() => Promise.resolve(this.iaPedidos.obter(lojaId)));
  }
  salvarConfiguracaoIaPedido(lojaId: string, config: ConfiguracaoIaPedido) {
    return this.serializar(() => {
      this.iaPedidos.salvar(lojaId, config);
      return Promise.resolve();
    });
  }
  reservarConsultaIaPedido(entrada: Parameters<IaPedidosSqlite['reservar']>[0]) {
    return this.serializar(() => this.iaPedidos.reservar(entrada));
  }
  reservarTesteIaPedido(lojaId: string, correlacao: string) {
    return this.serializar(() => Promise.resolve(this.iaPedidos.reservarTeste(lojaId, correlacao)));
  }
  obterPedido(lojaId: string, id: string) {
    return this.serializar(() => Promise.resolve(this.pedidos.obter(lojaId, id)));
  }
  revisarPedido(lojaId: string, entrada: EntradaRevisaoPedido) {
    return this.serializar(() => Promise.resolve(this.pedidos.revisar(lojaId, entrada)));
  }

  retomarConversa(lojaId: string, entrada: EntradaRetomadaBot) {
    return this.serializar(() => this.controle.retomar(lojaId, entrada));
  }
  assumirConversa(lojaId: string, entrada: EntradaRetomadaBot) {
    return this.continuidade.assumir(lojaId, entrada);
  }
  registrarChegada(loja: string, contato: string, observada: number): Promise<number> {
    return this.serializar(() =>
      Promise.resolve(
        new CiclosAtendimentoSqlite(this.banco).registrarChegada(loja, contato, observada),
      ),
    );
  }

  registrarMensagemHumana(entrada: MensagemHumanaAtendimento): Promise<void> {
    return this.serializarProtegida(() => {
      new PausasHumanasAtendimentoSqlite(this.banco).registrar(entrada);
      return Promise.resolve();
    }).catch((erro: unknown) => {
      this.protecaoProatividade.bloquear();
      throw erro;
    });
  }

  salvarConfiguracao(lojaId: string, configuracao: ConfiguracaoAtendimentoLoja): Promise<void> {
    return this.serializar(() => {
      this.banco.exec('BEGIN IMMEDIATE');
      try {
        gravarConfiguracaoAtendimento(this.banco, lojaId, configuracao);
        this.perfil.atualizarNomeExistente(lojaId, configuracao.menu.nomeLoja);
        this.banco.exec('COMMIT');
      } catch (erro) {
        this.reverterTransacao();
        throw erro;
      }
      return Promise.resolve();
    });
  }

  obterPerfilLoja(lojaId: string): Promise<PerfilLoja> {
    return this.serializar(() => Promise.resolve(this.perfil.obter(lojaId)));
  }
  salvarPerfilLoja(lojaId: string, perfil: PerfilLoja): Promise<void> {
    return this.serializar(() => {
      this.perfil.salvar(lojaId, perfil);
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
        const mensagem = reservarSaidaAtendimento(this.banco, lojaId, correlacaoOrigem);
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

  executar<T>(
    operacao: (transacao: TransacaoAtendimento) => Promise<T>,
  ): Promise<Result<T, FalhaPersistenciaAtendimento>> {
    return this.serializar(async () => {
      let contexto: TransacaoAtendimentoSqlite | undefined;
      try {
        this.banco.exec('BEGIN IMMEDIATE');
        contexto = new TransacaoAtendimentoSqlite(this.banco);
        const resultado = await operacao(contexto);
        this.banco.exec('COMMIT');
        return resultado;
      } catch (erro) {
        if (contexto) this.reverterTransacao();
        throw erro;
      } finally {
        contexto?.encerrar();
      }
    }).then(
      (resultado) => ok(resultado),
      () =>
        err({
          codigo: 'TRANSACAO_ATENDIMENTO_FALHOU',
          mensagem: 'Não foi possível concluir o atendimento local.',
          recuperavel: !this.cicloConexao.comprometida,
        }),
    );
  }

  fechar(): void {
    this.cicloConexao.fechar();
  }

  encerrar(): Promise<void> {
    return this.cicloConexao.encerrar();
  }

  estadoOperacoes(): EstadoOperacoesSqlite {
    return this.cicloConexao.estadoOperacoes();
  }

  estadoProtecaoProatividade(): EstadoProtecaoProatividade {
    return this.protecaoProatividade.estado();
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
      new CiclosAtendimentoSqlite(this.banco).aplicarRetencao(limiteAuditoriaEmMs);
      new PausasHumanasAtendimentoSqlite(this.banco).aplicarRetencao(limiteAuditoriaEmMs);
      this.perfil.aplicarRetencao(limiteAuditoriaEmMs);
      this.pedidos.aplicarRetencao(agoraEmMs, limiteMensagemEmMs, limiteAuditoriaEmMs);
      new IdentidadesContatosSqlite(this.banco).aplicarRetencao(limiteMensagemEmMs);
      this.iaPedidos.aplicarRetencao(agoraEmMs);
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
    reverterTransacaoSqlite(this.banco);
  }

  private serializar<T>(operacao: () => Promise<T>): Promise<T> {
    return this.cicloConexao.executar(operacao);
  }

  private serializarProtegida<T>(operacao: () => Promise<T>): Promise<T> {
    return this.cicloConexao.executarProtegida(operacao);
  }
}
