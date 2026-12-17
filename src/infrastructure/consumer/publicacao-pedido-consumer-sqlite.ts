import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { detalhePedidoParceiroConsumerSchema } from '@contracts/detalhe-pedido-parceiro-consumer';
import {
  liberacaoPedidoConsumerSchema,
  type LiberacaoPedidoConsumer,
  type PublicacaoPedidoConsumer,
  type RepositorioPublicacaoConsumer,
  type EventoPublicacaoConsumer,
  type DetalhePublicacaoConsumer,
} from '@contracts/publicacao-pedido-consumer';
import { CicloConexaoSqlite, reverterTransacaoSqlite } from '../persistencia/ciclo-conexao-sqlite';

interface LinhaPublicacao {
  loja_id: string;
  pedido_local_id: string;
  revisao: number;
  publicacao_id: string;
  operador_id: string;
  pedido_externo_id: string;
  evento_id: string;
  oferecido_em_ms: number;
  consultado_em_ms: number | null;
  detalhe_json: string;
}

export class PublicacaoPedidoConsumerSqlite implements RepositorioPublicacaoConsumer {
  private readonly banco: DatabaseSync;
  private readonly ciclo: CicloConexaoSqlite;

  constructor(
    caminho: string,
    private readonly gerarId: () => string = randomUUID,
  ) {
    this.banco = new DatabaseSync(caminho);
    this.ciclo = new CicloConexaoSqlite(this.banco);
    try {
      this.banco.exec('PRAGMA journal_mode = WAL');
      this.banco.exec('PRAGMA busy_timeout = 5000');
      this.banco.exec(`CREATE TABLE IF NOT EXISTS publicacoes_consumer (
        sequencia INTEGER PRIMARY KEY AUTOINCREMENT,
        loja_id TEXT NOT NULL, pedido_local_id TEXT NOT NULL,
        revisao INTEGER NOT NULL, publicacao_id TEXT NOT NULL, operador_id TEXT NOT NULL,
        pedido_externo_id TEXT NOT NULL, evento_id TEXT NOT NULL,
        oferecido_em_ms INTEGER NOT NULL, consultado_em_ms INTEGER,
        detalhe_json TEXT NOT NULL,
        UNIQUE(loja_id,pedido_local_id), UNIQUE(loja_id,publicacao_id), UNIQUE(loja_id,pedido_externo_id), UNIQUE(loja_id,evento_id)
      )`);
      this.banco.exec(
        'CREATE INDEX IF NOT EXISTS publicacoes_consumer_fila_idx ON publicacoes_consumer(loja_id,sequencia)',
      );
    } catch (erro) {
      this.banco.close();
      throw erro;
    }
  }

  publicar(entrada: LiberacaoPedidoConsumer, emMs: number): Promise<PublicacaoPedidoConsumer> {
    return this.ciclo.executar(() => {
      const validada = liberacaoPedidoConsumerSchema.parse(entrada);
      if (!Number.isSafeInteger(emMs) || emMs < 1) throw new Error('Instante inválido.');
      this.banco.exec('BEGIN IMMEDIATE');
      try {
        const anterior = this.buscarLocal(validada.lojaId, validada.pedidoLocalId);
        if (anterior) {
          const detalheAnterior = detalhePedidoParceiroConsumerSchema.parse(
            JSON.parse(anterior.detalhe_json),
          );
          const pedidoAnterior = detalheAnterior.item;
          const { id: _id, ...pedidoSemId } = pedidoAnterior;
          if (
            anterior.revisao !== validada.revisao ||
            anterior.publicacao_id !== validada.publicacaoId ||
            anterior.operador_id !== validada.operadorId ||
            JSON.stringify(pedidoSemId) !== JSON.stringify(validada.pedido)
          )
            throw new Error('PUBLICACAO_CONFLITANTE');
          this.banco.exec('COMMIT');
          return Promise.resolve(this.converter(anterior));
        }
        const pedidoExternoId = this.gerarId();
        const eventoId = this.gerarId();
        const detalhe = detalhePedidoParceiroConsumerSchema.parse({
          item: { ...validada.pedido, id: pedidoExternoId },
          statusCode: 0,
        });
        this.banco
          .prepare(
            `INSERT INTO publicacoes_consumer
          (loja_id,pedido_local_id,revisao,publicacao_id,operador_id,pedido_externo_id,evento_id,oferecido_em_ms,consultado_em_ms,detalhe_json)
          VALUES (?,?,?,?,?,?,?,?,NULL,?)`,
          )
          .run(
            validada.lojaId,
            validada.pedidoLocalId,
            validada.revisao,
            validada.publicacaoId,
            validada.operadorId,
            pedidoExternoId,
            eventoId,
            emMs,
            JSON.stringify(detalhe),
          );
        const linha = this.buscarLocal(validada.lojaId, validada.pedidoLocalId);
        if (!linha) throw new Error('Publicação não persistida.');
        this.banco.exec('COMMIT');
        return Promise.resolve(this.converter(linha));
      } catch (erro) {
        reverterTransacaoSqlite(this.banco);
        throw erro;
      }
    });
  }

  consultarLocal(lojaId: string, pedidoLocalId: string): Promise<PublicacaoPedidoConsumer | null> {
    return this.ciclo.executar(() => {
      if (!lojaId || !pedidoLocalId) throw new Error('Consulta inválida.');
      const linha = this.buscarLocal(lojaId, pedidoLocalId);
      return Promise.resolve(linha ? this.converter(linha) : null);
    });
  }

  listarEventos(
    lojaId: string,
    limite: number,
    cursor = 0,
  ): Promise<readonly EventoPublicacaoConsumer[]> {
    return this.ciclo.executar(() => {
      if (
        !lojaId ||
        !Number.isSafeInteger(limite) ||
        limite < 1 ||
        limite > 100 ||
        !Number.isSafeInteger(cursor) ||
        cursor < 0
      )
        throw new Error('Consulta inválida.');
      const linhas = this.banco
        .prepare(
          'SELECT sequencia,evento_id,pedido_externo_id,oferecido_em_ms FROM publicacoes_consumer WHERE loja_id=? AND sequencia>? ORDER BY sequencia LIMIT ?',
        )
        .all(lojaId, cursor, limite) as {
        sequencia: number;
        evento_id: string;
        pedido_externo_id: string;
        oferecido_em_ms: number;
      }[];
      return Promise.resolve(
        linhas.map((linha) => ({
          sequencia: linha.sequencia,
          id: linha.evento_id,
          orderId: linha.pedido_externo_id,
          createdAt: new Date(linha.oferecido_em_ms).toISOString(),
          code: 'PLC' as const,
          fullCode: 'PLACED' as const,
        })),
      );
    });
  }

  obterDetalhe(
    lojaId: string,
    pedidoExternoId: string,
    emMs: number,
  ): Promise<DetalhePublicacaoConsumer | null> {
    return this.ciclo.executar(() => {
      if (!lojaId || !pedidoExternoId || !Number.isSafeInteger(emMs) || emMs < 1)
        throw new Error('Consulta inválida.');
      const linha = this.banco
        .prepare(
          'SELECT detalhe_json FROM publicacoes_consumer WHERE loja_id=? AND pedido_externo_id=?',
        )
        .get(lojaId, pedidoExternoId) as { detalhe_json: string } | undefined;
      if (!linha) return Promise.resolve(null);
      this.banco
        .prepare(
          'UPDATE publicacoes_consumer SET consultado_em_ms=MAX(COALESCE(consultado_em_ms,0),?) WHERE loja_id=? AND pedido_externo_id=?',
        )
        .run(emMs, lojaId, pedidoExternoId);
      return Promise.resolve(
        detalhePedidoParceiroConsumerSchema.parse(JSON.parse(linha.detalhe_json)),
      );
    });
  }

  encerrar(): Promise<void> {
    return this.ciclo.encerrar();
  }

  private buscarLocal(lojaId: string, pedidoLocalId: string): LinhaPublicacao | undefined {
    return this.banco
      .prepare('SELECT * FROM publicacoes_consumer WHERE loja_id=? AND pedido_local_id=?')
      .get(lojaId, pedidoLocalId) as LinhaPublicacao | undefined;
  }

  private converter(linha: LinhaPublicacao): PublicacaoPedidoConsumer {
    return {
      lojaId: linha.loja_id,
      pedidoLocalId: linha.pedido_local_id,
      revisao: linha.revisao,
      publicacaoId: linha.publicacao_id,
      operadorId: linha.operador_id,
      pedidoExternoId: linha.pedido_externo_id,
      eventoId: linha.evento_id,
      oferecidoEmMs: linha.oferecido_em_ms,
      consultadoEmMs: linha.consultado_em_ms,
      detalhe: detalhePedidoParceiroConsumerSchema.parse(JSON.parse(linha.detalhe_json)),
    };
  }
}
