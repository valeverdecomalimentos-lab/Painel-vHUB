import { reverterTransacaoSqlite } from './ciclo-conexao-sqlite';
import type { DatabaseSync } from 'node:sqlite';
import type {
  EntradaRevisaoPedido,
  PedidoAtendimentoOperacional,
} from '@contracts/pedidos-atendimento';
import { validarEntradaRevisaoPedido } from '@contracts/pedidos-atendimento';
import {
  validarPedidoAssistido,
  type PedidoAssistido,
} from '@domains/atendimento/pedido-assistido';
import {
  cardapioEstaVigente,
  validarPublicacaoCardapio,
} from '@domains/atendimento/publicacao-cardapio';
import { editarPedidoHumano } from '@domains/atendimento/editar-pedido-humano';
import {
  validarConsultaPedidos,
  validarEntradaEdicaoPedido,
  type ConsultaPedidosAtendimento,
  type EntradaEdicaoPedido,
  type MovimentoPedidoAtendimento,
} from '@contracts/gestao-pedidos-atendimento';
import { HistoricoPedidosSqlite } from './historico-pedidos-sqlite';
import { retomarConversaNaTransacao } from './controle-conversas-atendimento-sqlite';
import { CiclosAtendimentoSqlite } from './ciclos-atendimento-sqlite';
import { randomUUID } from 'node:crypto';

type Linha = Readonly<{
  contato_id: string;
  pedido_json: string;
  id: string;
  revisao: number;
  estado: string;
  atualizada_em_ms: number;
  concluido_em_ms?: number | null;
  pausa_em_ms?: number | null;
}>;
export class PedidosAtendimentoSqlite {
  private get historico() {
    return new HistoricoPedidosSqlite(this.banco);
  }
  constructor(private readonly banco: DatabaseSync) {}
  preparar(): void {
    const banco = this.banco;
    banco.exec(`CREATE TABLE IF NOT EXISTS pedidos_atendimento (
      loja_id TEXT NOT NULL, id TEXT NOT NULL, contato_id TEXT NOT NULL, revisao INTEGER NOT NULL,
      estado TEXT NOT NULL, atualizada_em_ms INTEGER NOT NULL, pedido_json TEXT NOT NULL,
      PRIMARY KEY(loja_id, id));
      CREATE UNIQUE INDEX IF NOT EXISTS pedidos_atendimento_rascunho_idx
      ON pedidos_atendimento(loja_id, contato_id) WHERE estado='rascunho';
      CREATE TABLE IF NOT EXISTS auditoria_revisoes_pedido (loja_id TEXT NOT NULL, pedido_id TEXT NOT NULL,
      revisao INTEGER NOT NULL, acao TEXT NOT NULL, revisada_em_ms INTEGER NOT NULL, PRIMARY KEY(loja_id,pedido_id,revisao));`);
    banco
      .prepare(
        'SELECT loja_id, id, contato_id, revisao, estado, atualizada_em_ms, pedido_json FROM pedidos_atendimento LIMIT 0',
      )
      .all();
    this.historico.preparar();
    banco.exec('DROP INDEX IF EXISTS pedidos_atendimento_ativo_idx');
  }
  obterAtivo(lojaId: string, contatoId: string): PedidoAssistido | undefined {
    const linha = this.banco
      .prepare(
        `SELECT * FROM pedidos_atendimento
      WHERE loja_id = ? AND contato_id = ? AND (estado IN ('rascunho','aguardando_revisao') OR
        (estado='aprovado' AND json_extract(pedido_json,'$.recebidoNaPrevia')=1 AND NOT EXISTS
          (SELECT 1 FROM conclusoes_pedidos_atendimento c WHERE c.loja_id=pedidos_atendimento.loja_id AND c.pedido_id=pedidos_atendimento.id)))
      ORDER BY CASE WHEN estado='rascunho' THEN 0 ELSE 1 END, atualizada_em_ms DESC,id DESC LIMIT 1`,
      )
      .get(lojaId, contatoId) as Linha | undefined;
    return linha ? lerPedido(linha).pedido : undefined;
  }
  obter(lojaId: string, id: string): PedidoAtendimentoOperacional | undefined {
    const linha = this.banco
      .prepare(
        `SELECT p.*,c.concluido_em_ms,v.ultima_interacao_em_ms AS pausa_em_ms FROM pedidos_atendimento p
        LEFT JOIN conclusoes_pedidos_atendimento c ON c.loja_id=p.loja_id AND c.pedido_id=p.id
        LEFT JOIN conversas_atendimento v ON v.loja_id=p.loja_id AND v.contato_id=p.contato_id
          AND v.estado IN ('aguardando_humano','humana')
        WHERE p.loja_id = ? AND p.id = ?`,
      )
      .get(lojaId, id) as Linha | undefined;
    return linha ? lerPedido(linha) : undefined;
  }
  salvar(
    lojaId: string,
    contatoId: string,
    valor: PedidoAssistido,
    movimento?: Pick<MovimentoPedidoAtendimento, 'acao' | 'origem' | 'motivo'>,
  ): void {
    const pedido = validarPedidoAssistido(valor);
    const anterior = this.obter(lojaId, pedido.id);
    if (
      anterior &&
      (anterior.contatoId !== contatoId ||
        pedido.revisao !== anterior.pedido.revisao + 1 ||
        anterior.concluidoEmMs !== undefined)
    )
      throw new Error('Pedido alterado por outra operação.');
    this.banco
      .prepare(
        `INSERT INTO pedidos_atendimento
      (loja_id,id,contato_id,revisao,estado,atualizada_em_ms,pedido_json) VALUES (?,?,?,?,?,?,?)
      ON CONFLICT(loja_id,id) DO UPDATE SET revisao=excluded.revisao, estado=excluded.estado,
      atualizada_em_ms=excluded.atualizada_em_ms, pedido_json=excluded.pedido_json`,
      )
      .run(
        lojaId,
        pedido.id,
        contatoId,
        pedido.revisao,
        pedido.estado,
        pedido.atualizadoEmMs,
        JSON.stringify(pedido),
      );
    if (anterior)
      this.historico.registrar(lojaId, anterior.pedido, {
        acao: 'registro_anterior',
        origem: 'registro_anterior',
        motivo: '',
      });
    this.historico.registrar(
      lojaId,
      pedido,
      movimento ?? {
        acao: !anterior
          ? 'criado'
          : pedido.estado === 'aguardando_revisao' && anterior.pedido.estado === 'rascunho'
            ? 'confirmado_cliente'
            : 'cliente_atualizou',
        origem: 'cliente',
        motivo: '',
      },
    );
  }
  listar(
    lojaId: string,
    valor?: ConsultaPedidosAtendimento,
  ): readonly PedidoAtendimentoOperacional[] {
    const consulta = validarConsultaPedidos(valor);
    const encerrado = "(p.estado='cancelado' OR c.concluido_em_ms IS NOT NULL)";
    const temConteudo = `(json_array_length(p.pedido_json,'$.itens')>0 OR
      length(trim(COALESCE(json_extract(p.pedido_json,'$.listaHortifruti'),'')))>0 OR
      length(trim(COALESCE(json_extract(p.pedido_json,'$.solicitacaoInicial'),'')))>0)`;
    const conferencia = `(p.estado<>'aprovado' AND (
      COALESCE(json_extract(p.pedido_json,'$.requerAtendente'),0)=1 OR
      COALESCE(json_extract(p.pedido_json,'$.esclarecimentoPendente'),0)=1 OR
      COALESCE(json_extract(p.pedido_json,'$.setor'),'')='hortifruti' OR
      (json_array_length(p.pedido_json,'$.itens')=0 AND
        length(trim(COALESCE(json_extract(p.pedido_json,'$.solicitacaoInicial'),'')))>0) OR
      length(trim(COALESCE(json_extract(p.pedido_json,'$.observacoes'),'')))>0 OR
      COALESCE(json_array_length(p.pedido_json,'$.solicitacoesCliente'),0)>0 OR
      EXISTS (SELECT 1 FROM json_each(p.pedido_json,'$.itens') i
        WHERE length(trim(COALESCE(json_extract(i.value,'$.observacoes'),'')))>0)))`;
    const filtros: Record<ConsultaPedidosAtendimento['grupo'], string> = {
      todos: '1=1',
      abertos: `NOT ${encerrado}`,
      concluidos: encerrado,
      cozinha: `NOT ${encerrado} AND p.estado IN ('aguardando_revisao','aprovado')
        AND NOT ${conferencia}`,
      conferencia: `NOT ${encerrado} AND ${temConteudo} AND ${conferencia}`,
      rascunhos: `NOT ${encerrado} AND p.estado='rascunho' AND ${temConteudo}
        AND NOT ${conferencia}`,
    };
    const filtro = filtros[consulta.grupo];
    const cursor = consulta.antesDe;
    return (
      this.banco
        .prepare(
          `SELECT p.*,c.concluido_em_ms,v.ultima_interacao_em_ms AS pausa_em_ms FROM pedidos_atendimento p
          LEFT JOIN conclusoes_pedidos_atendimento c ON c.loja_id=p.loja_id AND c.pedido_id=p.id
          LEFT JOIN conversas_atendimento v ON v.loja_id=p.loja_id AND v.contato_id=p.contato_id
            AND v.estado IN ('aguardando_humano','humana')
          WHERE p.loja_id = ? AND ${filtro}
          ${cursor ? 'AND (p.atualizada_em_ms < ? OR (p.atualizada_em_ms = ? AND p.id < ?))' : ''}
          ORDER BY p.atualizada_em_ms DESC,p.id DESC LIMIT 100`,
        )
        .all(
          ...(cursor
            ? [lojaId, cursor.atualizadoEmMs, cursor.atualizadoEmMs, cursor.id]
            : [lojaId]),
        ) as Linha[]
    ).map(lerPedido);
  }
  revisar(lojaId: string, valor: EntradaRevisaoPedido): PedidoAtendimentoOperacional {
    const entrada = validarEntradaRevisaoPedido(valor);
    return this.transacao(() => {
      const anterior = this.conferirRevisao(lojaId, entrada);
      this.validarAcaoRevisao(lojaId, anterior.pedido, entrada.acao);
      const { requerAtendente: _conferencia, ...conferido } = anterior.pedido;
      const pedido: PedidoAssistido = {
        ...conferido,
        ...(entrada.acao === 'aprovar' && anterior.pedido.estado === 'rascunho'
          ? { liberadoManualmente: true as const }
          : {}),
        revisao: entrada.revisao + 1,
        estado: entrada.acao === 'cancelar' ? 'cancelado' : 'aprovado',
        atualizadoEmMs: Date.now(),
      };
      this.salvar(lojaId, anterior.contatoId, pedido, {
        acao: entrada.acao,
        origem: 'operador_local',
        motivo: '',
      });
      if (entrada.acao === 'concluir') this.historico.concluir(lojaId, pedido);
      this.auditar(lojaId, pedido, entrada.acao);
      if (entrada.acao === 'aprovar') this.marcarAtendimentoHumano(lojaId, anterior.contatoId);
      this.encerrarAtendimento(lojaId, anterior.contatoId, entrada);
      const resultado = this.obter(lojaId, pedido.id);
      if (!resultado) throw new Error('Pedido não persistido.');
      return resultado;
    });
  }
  private validarAcaoRevisao(
    lojaId: string,
    pedido: PedidoAssistido,
    acao: EntradaRevisaoPedido['acao'],
  ): void {
    if (
      (acao === 'aprovar' &&
        !['rascunho', 'aguardando_revisao'].includes(pedido.estado) &&
        !pedido.requerAtendente) ||
      (acao === 'concluir' && pedido.estado !== 'aprovado') ||
      (acao === 'cancelar' && pedido.estado === 'aprovado')
    )
      throw new Error('Atualize o pedido.');
    if (acao === 'aprovar') this.validarPublicacao(lojaId, pedido);
  }
  private encerrarAtendimento(
    lojaId: string,
    contatoId: string,
    entrada: EntradaRevisaoPedido,
  ): void {
    const retomada = entrada.retomadaBot;
    if (!retomada) return;
    if (retomada.contatoId !== contatoId) throw new Error('A retomada pertence a outro contato.');
    const outro = this.banco
      .prepare(
        `SELECT 1 FROM pedidos_atendimento p LEFT JOIN conclusoes_pedidos_atendimento c
      ON c.loja_id=p.loja_id AND c.pedido_id=p.id WHERE p.loja_id=? AND p.contato_id=?
      AND p.id<>? AND p.estado<>'cancelado' AND c.concluido_em_ms IS NULL LIMIT 1`,
      )
      .get(lojaId, contatoId, entrada.id);
    if (outro)
      throw new Error('Há outro pedido aberto deste cliente. Encerre os pedidos antes de retomar.');
    this.suspenderRespostas(lojaId, contatoId);
    retomarConversaNaTransacao(this.banco, lojaId, retomada, Date.now());
  }
  editar(lojaId: string, valor: EntradaEdicaoPedido): PedidoAtendimentoOperacional {
    const entrada = validarEntradaEdicaoPedido(valor);
    return this.transacao(() => {
      const anterior = this.conferirRevisao(lojaId, entrada);
      this.suspenderRespostas(lojaId, anterior.contatoId);
      const publicacao = this.obterPublicacao(lojaId);
      const permitidos = [
        ...anterior.pedido.itens.map((i) => i.prato),
        ...(cardapioEstaVigente(publicacao, Date.now()) ? (publicacao?.pratos ?? []) : []),
      ];
      const pedido = editarPedidoHumano(
        anterior.pedido,
        entrada.alteracoes,
        permitidos,
        Date.now(),
      );
      this.salvar(lojaId, anterior.contatoId, pedido, {
        acao: 'editar',
        origem: 'operador_local',
        motivo: entrada.motivo,
      });
      this.marcarAtendimentoHumano(lojaId, anterior.contatoId);
      this.auditar(lojaId, pedido, 'editar');
      return { contatoId: anterior.contatoId, pedido };
    });
  }
  linhaDoTempo(lojaId: string, id: string) {
    const atual = this.obter(lojaId, id);
    if (!atual) throw new Error('Pedido inexistente.');
    return this.historico.listar(lojaId, atual.pedido);
  }
  private conferirRevisao(lojaId: string, entrada: Readonly<{ id: string; revisao: number }>) {
    const anterior = this.obter(lojaId, entrada.id);
    if (
      anterior?.pedido.revisao !== entrada.revisao ||
      anterior.concluidoEmMs !== undefined ||
      anterior.pedido.estado === 'cancelado'
    )
      throw new Error('Pedido alterado ou encerrado. Atualize a lista.');
    return anterior;
  }
  private auditar(lojaId: string, pedido: PedidoAssistido, acao: string): void {
    this.banco
      .prepare('INSERT INTO auditoria_revisoes_pedido VALUES (?,?,?,?,?)')
      .run(lojaId, pedido.id, pedido.revisao, acao, pedido.atualizadoEmMs);
  }
  private marcarAtendimentoHumano(lojaId: string, contatoId: string): void {
    this.suspenderRespostas(lojaId, contatoId);
    const agora = Date.now();
    new CiclosAtendimentoSqlite(this.banco).reiniciar(lojaId, contatoId, agora, {
      correlacao: randomUUID(),
      origem: 'operador_pedido',
    });
    this.banco
      .prepare(
        `INSERT INTO conversas_atendimento VALUES (?,?,'humana',?)
      ON CONFLICT(loja_id,contato_id) DO UPDATE SET estado=CASE WHEN estado='suprimida' THEN estado ELSE 'humana' END,
      ultima_interacao_em_ms=MAX(ultima_interacao_em_ms,excluded.ultima_interacao_em_ms)`,
      )
      .run(lojaId, contatoId, agora);
  }
  private suspenderRespostas(lojaId: string, contatoId: string): void {
    if (
      this.banco
        .prepare(
          "SELECT 1 FROM outbox_atendimento WHERE loja_id=? AND contato_id=? AND estado='enviando' LIMIT 1",
        )
        .get(lojaId, contatoId)
    )
      throw new Error('Envio em andamento. Aguarde e atualize o pedido antes de editar.');
    this.banco
      .prepare(
        `UPDATE outbox_atendimento SET estado='substituida_humano',atualizada_em_ms=?
      WHERE loja_id=? AND contato_id=? AND estado='pendente' AND finalidade='atendimento_solicitado'`,
      )
      .run(Date.now(), lojaId, contatoId);
  }
  private transacao<T>(operacao: () => T): T {
    this.banco.exec('BEGIN IMMEDIATE');
    try {
      const resultado = operacao();
      this.banco.exec('COMMIT');
      return resultado;
    } catch (erro) {
      reverterTransacaoSqlite(this.banco);
      throw erro;
    }
  }
  private validarPublicacao(lojaId: string, pedido: PedidoAssistido): void {
    if (pedido.setor === 'hortifruti') return;
    const publicacao = this.obterPublicacao(lojaId);
    if (
      !cardapioEstaVigente(publicacao, Date.now()) ||
      publicacao?.data !== pedido.dataCardapio ||
      !pedido.itens.every((i) =>
        publicacao.pratos?.some((p) => JSON.stringify(p) === JSON.stringify(i.prato)),
      )
    )
      throw new Error('O cardápio mudou; confira o pedido com o cliente.');
  }
  private obterPublicacao(lojaId: string) {
    const linha = this.banco
      .prepare('SELECT configuracao_json FROM configuracoes_atendimento WHERE loja_id = ?')
      .get(lojaId) as { configuracao_json: string } | undefined;
    const configuracao = linha
      ? (JSON.parse(linha.configuracao_json) as Record<string, unknown>)
      : null;
    return validarPublicacaoCardapio(configuracao?.['publicacaoCardapio']);
  }
  aplicarRetencao(agora: number, limiteMensagem: number, limiteAuditoria: number): void {
    this.banco
      .prepare('DELETE FROM auditoria_revisoes_pedido WHERE revisada_em_ms < ?')
      .run(limiteAuditoria);
    this.banco
      .prepare(
        `DELETE FROM pedidos_atendimento WHERE
        (estado = 'rascunho' AND atualizada_em_ms < ?) OR (estado <> 'rascunho' AND atualizada_em_ms < ?)`,
      )
      .run(agora - 30 * 24 * 60 * 60 * 1000, limiteMensagem);
    this.banco
      .prepare(
        'DELETE FROM impressoes_pedidos WHERE NOT EXISTS (SELECT 1 FROM pedidos_atendimento p WHERE p.loja_id=impressoes_pedidos.loja_id AND p.id=impressoes_pedidos.pedido_id)',
      )
      .run();
  }
}
function lerPedido(linha: Linha): PedidoAtendimentoOperacional {
  const pedido = validarPedidoAssistido(JSON.parse(linha.pedido_json));
  if (
    pedido.id !== linha.id ||
    pedido.revisao !== linha.revisao ||
    pedido.estado !== linha.estado ||
    pedido.atualizadoEmMs !== linha.atualizada_em_ms
  )
    throw new Error('Pedido local inconsistente.');
  if (
    linha.concluido_em_ms != null &&
    (!Number.isSafeInteger(linha.concluido_em_ms) ||
      linha.concluido_em_ms < 0 ||
      pedido.estado !== 'aprovado')
  )
    throw new Error('Conclusão inconsistente.');
  return {
    contatoId: linha.contato_id,
    pedido,
    ...(linha.concluido_em_ms == null ? {} : { concluidoEmMs: linha.concluido_em_ms }),
    ...(linha.pausa_em_ms == null
      ? {}
      : { conversaSuspensa: { ultimaInteracaoEmMs: linha.pausa_em_ms } }),
  };
}
