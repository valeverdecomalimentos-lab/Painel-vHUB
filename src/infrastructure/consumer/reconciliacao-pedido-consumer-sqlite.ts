import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { CicloConexaoSqlite, reverterTransacaoSqlite } from '../persistencia/ciclo-conexao-sqlite';
import type {
  EstadoPedidoConsumer,
  EventoStatusConsumer,
  RepositorioReconciliacaoConsumer,
  ResultadoReconciliacaoConsumer,
} from '@contracts/reconciliacao-pedido-consumer';
import { FalhaReconciliacaoConsumer } from '@contracts/reconciliacao-pedido-consumer';
import {
  validarRetornoDetalheParceiroConsumer,
  type RetornoDetalheParceiroConsumer,
} from '@contracts/retorno-detalhe-parceiro-consumer';
import { validarDetalhePedidoParceiroConsumer } from '@contracts/detalhe-pedido-parceiro-consumer';

const TERMINAIS = new Set<EstadoPedidoConsumer>(['cancelado', 'concluido']);
const PROGRESSO: Readonly<Record<EstadoPedidoConsumer, number>> = {
  oferecido: 0,
  confirmado: 1,
  pronto_retirada: 2,
  despachado: 2,
  concluido: 3,
  cancelado: 3,
};

export class ReconciliacaoPedidoConsumerSqlite implements RepositorioReconciliacaoConsumer {
  private readonly banco: DatabaseSync;
  private readonly ciclo: CicloConexaoSqlite;

  constructor(caminhoBanco: string) {
    this.banco = new DatabaseSync(caminhoBanco);
    this.ciclo = new CicloConexaoSqlite(this.banco);
    this.banco.exec(
      'PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000',
    );
    this.banco.exec(`CREATE TABLE IF NOT EXISTS estados_pedidos_consumer (
      loja_id TEXT NOT NULL, pedido_externo_id TEXT NOT NULL, estado TEXT NOT NULL,
      literal_status TEXT, atualizado_em_ms INTEGER NOT NULL, divergencia INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (loja_id,pedido_externo_id)
    ); CREATE TABLE IF NOT EXISTS retornos_pedidos_consumer (
      loja_id TEXT NOT NULL, pedido_externo_id TEXT NOT NULL, hash TEXT NOT NULL,
      detalhe_json TEXT NOT NULL, recebido_em_ms INTEGER NOT NULL, divergencia INTEGER NOT NULL,
      PRIMARY KEY (loja_id,pedido_externo_id,hash)
    ); CREATE TABLE IF NOT EXISTS solicitacoes_detalhe_consumer (
      loja_id TEXT NOT NULL, pedido_externo_id TEXT NOT NULL, evento_id TEXT NOT NULL,
      criado_em_ms INTEGER NOT NULL, atendido_em_ms INTEGER,
      PRIMARY KEY (loja_id,pedido_externo_id), UNIQUE(evento_id)
    );`);
  }

  registrarStatus(evento: EventoStatusConsumer): Promise<ResultadoReconciliacaoConsumer> {
    this.validarIdentidade(evento.lojaId, evento.pedidoExternoId);
    if (!Number.isSafeInteger(evento.recebidoEmMs) || evento.recebidoEmMs < 1)
      throw new Error('Instante inválido.');
    if (!/^[A-Z_]+$/u.test(evento.literalRecebido)) throw new Error('Status inválido.');
    return this.ciclo.executar(() => {
      this.banco.exec('BEGIN IMMEDIATE');
      try {
        this.exigirPublicado(evento.lojaId, evento.pedidoExternoId);
        const anterior = this.estado(evento.lojaId, evento.pedidoExternoId);
        if (anterior?.estado !== undefined && anterior.estado !== evento.estado) {
          if (
            TERMINAIS.has(anterior.estado) ||
            PROGRESSO[evento.estado] <= PROGRESSO[anterior.estado]
          )
            throw new FalhaReconciliacaoConsumer(
              'conflito',
              'Transição Consumer regressiva ou conflitante.',
            );
        }
        if (anterior?.estado !== evento.estado) {
          this.banco
            .prepare(
              `INSERT INTO estados_pedidos_consumer
          (loja_id,pedido_externo_id,estado,literal_status,atualizado_em_ms)
          VALUES (?,?,?,?,?) ON CONFLICT(loja_id,pedido_externo_id) DO UPDATE SET
          estado=excluded.estado,literal_status=excluded.literal_status,
          atualizado_em_ms=excluded.atualizado_em_ms`,
            )
            .run(
              evento.lojaId,
              evento.pedidoExternoId,
              evento.estado,
              evento.literalRecebido,
              evento.recebidoEmMs,
            );
        }
        this.banco.exec('COMMIT');
        return Promise.resolve({
          estado: evento.estado,
          repetido: anterior?.estado === evento.estado,
          divergencia: Boolean(anterior?.divergencia),
        });
      } catch (erro) {
        reverterTransacaoSqlite(this.banco);
        throw erro;
      }
    });
  }

  registrarDetalhe(
    lojaId: string,
    detalhe: RetornoDetalheParceiroConsumer,
    recebidoEmMs: number,
  ): Promise<ResultadoReconciliacaoConsumer> {
    const validado = validarRetornoDetalheParceiroConsumer(detalhe);
    this.validarIdentidade(lojaId, validado.Id);
    if (!Number.isSafeInteger(recebidoEmMs) || recebidoEmMs < 1)
      throw new Error('Instante inválido.');
    return this.ciclo.executar(() => {
      this.banco.exec('BEGIN IMMEDIATE');
      try {
        const publicado = this.exigirPublicado(lojaId, validado.Id);
        const anterior = this.estado(lojaId, validado.Id);
        const JSONRecebido = JSON.stringify(validado);
        const hash = createHash('sha256').update(JSONRecebido).digest('hex');
        const repetido =
          this.banco
            .prepare(
              `SELECT 1 FROM retornos_pedidos_consumer
        WHERE loja_id=? AND pedido_externo_id=? AND hash=?`,
            )
            .get(lojaId, validado.Id, hash) !== undefined;
        const divergencia = compararDetalhe(publicado, validado) || Boolean(anterior?.divergencia);
        if (!repetido)
          this.banco
            .prepare(
              `INSERT INTO retornos_pedidos_consumer
        (loja_id,pedido_externo_id,hash,detalhe_json,recebido_em_ms,divergencia)
        VALUES (?,?,?,?,?,?)`,
            )
            .run(lojaId, validado.Id, hash, JSONRecebido, recebidoEmMs, Number(divergencia));
        if (!anterior)
          this.banco
            .prepare(
              `INSERT INTO estados_pedidos_consumer
        (loja_id,pedido_externo_id,estado,atualizado_em_ms,divergencia) VALUES (?,?,?,?,?)`,
            )
            .run(lojaId, validado.Id, 'oferecido', recebidoEmMs, Number(divergencia));
        else if (divergencia && anterior.divergencia === 0)
          this.banco
            .prepare(
              `UPDATE estados_pedidos_consumer
        SET divergencia=1 WHERE loja_id=? AND pedido_externo_id=?`,
            )
            .run(lojaId, validado.Id);
        this.banco
          .prepare(
            `UPDATE solicitacoes_detalhe_consumer SET atendido_em_ms=?
          WHERE loja_id=? AND pedido_externo_id=? AND atendido_em_ms IS NULL`,
          )
          .run(recebidoEmMs, lojaId, validado.Id);
        this.banco.exec('COMMIT');
        return Promise.resolve({ estado: anterior?.estado ?? 'oferecido', repetido, divergencia });
      } catch (erro) {
        reverterTransacaoSqlite(this.banco);
        throw erro;
      }
    });
  }

  solicitarDetalhe(lojaId: string, pedidoExternoId: string, emMs: number): Promise<string> {
    this.validarIdentidade(lojaId, pedidoExternoId);
    if (!Number.isSafeInteger(emMs) || emMs < 1) throw new Error('Instante inválido.');
    return this.ciclo.executar(() => {
      this.banco.exec('BEGIN IMMEDIATE');
      try {
        this.exigirPublicado(lojaId, pedidoExternoId);
        const anterior = this.banco
          .prepare(
            `SELECT evento_id FROM solicitacoes_detalhe_consumer
          WHERE loja_id=? AND pedido_externo_id=?`,
          )
          .get(lojaId, pedidoExternoId) as { evento_id: string } | undefined;
        const id = anterior?.evento_id ?? randomUUID();
        if (!anterior)
          this.banco
            .prepare(
              `INSERT INTO solicitacoes_detalhe_consumer
          (loja_id,pedido_externo_id,evento_id,criado_em_ms) VALUES (?,?,?,?)`,
            )
            .run(lojaId, pedidoExternoId, id, emMs);
        this.banco.exec('COMMIT');
        return Promise.resolve(id);
      } catch (erro) {
        reverterTransacaoSqlite(this.banco);
        throw erro;
      }
    });
  }

  listarSolicitacoes(lojaId: string, limite: number) {
    if (!lojaId || !Number.isSafeInteger(limite) || limite < 1 || limite > 100)
      throw new Error('Consulta ODR inválida.');
    return this.ciclo.executar(() => {
      const linhas = this.banco
        .prepare(
          `SELECT evento_id,pedido_externo_id,criado_em_ms
        FROM solicitacoes_detalhe_consumer WHERE loja_id=? AND atendido_em_ms IS NULL
        ORDER BY criado_em_ms,evento_id LIMIT ?`,
        )
        .all(lojaId, limite) as {
        evento_id: string;
        pedido_externo_id: string;
        criado_em_ms: number;
      }[];
      return Promise.resolve(
        linhas.map((linha) => ({
          id: linha.evento_id,
          orderId: linha.pedido_externo_id,
          createdAt: new Date(linha.criado_em_ms).toISOString(),
          fullCode: 'ORDER_DETAILS_REQUESTED' as const,
          code: 'ODR' as const,
        })),
      );
    });
  }

  encerrar(): Promise<void> {
    return this.ciclo.encerrar();
  }

  private exigirPublicado(lojaId: string, pedidoExternoId: string): string {
    const linha = this.banco
      .prepare(
        `SELECT detalhe_json FROM publicacoes_consumer
      WHERE loja_id=? AND pedido_externo_id=?`,
      )
      .get(lojaId, pedidoExternoId) as { detalhe_json: string } | undefined;
    if (!linha)
      throw new FalhaReconciliacaoConsumer(
        'desconhecido',
        'Pedido Consumer desconhecido nesta loja.',
      );
    return linha.detalhe_json;
  }

  private estado(lojaId: string, pedidoExternoId: string) {
    return this.banco
      .prepare(
        `SELECT estado,divergencia FROM estados_pedidos_consumer
      WHERE loja_id=? AND pedido_externo_id=?`,
      )
      .get(lojaId, pedidoExternoId) as
      { estado: EstadoPedidoConsumer; divergencia: number } | undefined;
  }

  private validarIdentidade(lojaId: string, pedidoExternoId: string): void {
    if (
      lojaId.length < 1 ||
      lojaId.length > 160 ||
      !/^[0-9a-f]{8}-[0-9a-f-]{27,}$/iu.test(pedidoExternoId)
    )
      throw new Error('Identidade Consumer inválida.');
  }
}

function compararDetalhe(publicadoJson: string, recebido: RetornoDetalheParceiroConsumer): boolean {
  const publicado = validarDetalhePedidoParceiroConsumer(JSON.parse(publicadoJson) as unknown).item;
  if (publicado.total.orderAmount !== recebido.Total.OrderAmount.Value) return true;
  if (publicado.items.length !== recebido.Items.length) return true;
  const diferencaItens = publicado.items.some((item, indice) => {
    const outro = recebido.Items[indice];
    return (
      !outro?.ExternalCode ||
      item.externalCode !== outro.ExternalCode ||
      item.quantity !== outro.Quantity ||
      item.totalPrice !== outro.TotalPrice.Value
    );
  });
  if (diferencaItens) return true;
  // ODR não comprova equivalência dos campos condicionais da venda publicada.
  return true;
}
