import { reverterTransacaoSqlite } from './ciclo-conexao-sqlite';
import type { DatabaseSync } from 'node:sqlite';
import {
  configuracaoIaPedidoInicial,
  validarConfiguracaoIaPedido,
  type ConfiguracaoIaPedido,
} from '@contracts/ia-pedido';
import { dataOperacionalAtendimento } from '@domains/atendimento/publicacao-cardapio';
import type { ConfiguracaoIaPedidos } from '@contracts/ia-pedido';
import { avaliarGateEntradaAtendimento, decidirEntradaAtendimento } from '@domains/index';
import { TransacaoAtendimentoSqlite } from './transacao-atendimento-sqlite';
import { modeloGeminiValido } from '@contracts/modelos-ia';
import { CiclosAtendimentoSqlite } from './ciclos-atendimento-sqlite';
import type { ReferenciaContinuidade } from '@contracts/continuidade-atendimento';
import { createHash } from 'node:crypto';
import pino from 'pino';
const log = pino({ name: 'configuracao-ia-pedido' });
export class IaPedidosSqlite {
  constructor(private readonly banco: DatabaseSync) {}
  preparar(): void {
    this.banco
      .exec(`CREATE TABLE IF NOT EXISTS configuracoes_ia_pedido (loja_id TEXT PRIMARY KEY, configuracao_json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS consultas_ia_pedido (loja_id TEXT NOT NULL, correlacao TEXT NOT NULL,
      pedido_id TEXT NOT NULL, data TEXT NOT NULL, criada_em_ms INTEGER NOT NULL, PRIMARY KEY(loja_id,correlacao));`);
  }
  obter(lojaId: string): ConfiguracaoIaPedido {
    const linha = this.banco
      .prepare('SELECT configuracao_json FROM configuracoes_ia_pedido WHERE loja_id = ?')
      .get(lojaId) as { configuracao_json: string } | undefined;
    if (!linha) return configuracaoIaPedidoInicial();
    const valor = JSON.parse(linha.configuracao_json) as Record<string, unknown>;
    if (valor['provedor'] === 'gemini' && valor['modelo'] && !modeloGeminiValido(valor['modelo'])) {
      log.warn(
        { codigo: 'IA_MODELO_SALVO_INVALIDO' },
        'Modelo inválido omitido; selecione e salve um modelo Gemini.',
      );
      return validarConfiguracaoIaPedido({ ...valor, modelo: '', habilitada: false });
    }
    return validarConfiguracaoIaPedido(valor);
  }
  salvar(lojaId: string, valor: ConfiguracaoIaPedido): void {
    const config = validarConfiguracaoIaPedido(valor);
    this.banco
      .prepare(
        `INSERT INTO configuracoes_ia_pedido VALUES (?,?)
      ON CONFLICT(loja_id) DO UPDATE SET configuracao_json=excluded.configuracao_json`,
      )
      .run(lojaId, JSON.stringify(config));
  }
  async reservar(
    entrada: Parameters<ConfiguracaoIaPedidos['reservarConsultaIaPedido']>[0],
  ): Promise<boolean> {
    const c = this.obter(entrada.lojaId);
    if (
      !c.habilitada ||
      this.pedidoHortifrutiAtivo(entrada.lojaId, entrada.contatoId) !==
        (entrada.finalidade === 'organizar_hortifruti') ||
      !(await this.permiteEntrada(entrada))
    )
      return false;
    const pedido = this.banco
      .prepare(
        `SELECT 1 FROM pedidos_atendimento WHERE loja_id = ? AND id = ?
      AND contato_id = ? AND revisao = ? AND estado = 'rascunho'`,
      )
      .get(entrada.lojaId, entrada.pedidoId, entrada.contatoId, entrada.revisao);
    const repetido = this.banco
      .prepare('SELECT 1 FROM eventos_atendimento WHERE loja_id = ? AND correlacao = ?')
      .get(entrada.lojaId, entrada.correlacao);
    const suspensa = this.banco
      .prepare(
        `SELECT 1 FROM conversas_atendimento WHERE loja_id = ? AND contato_id = ?
      AND estado IN ('aguardando_humano','humana','suprimida')`,
      )
      .get(entrada.lojaId, entrada.contatoId);
    if (!pedido || repetido || suspensa) return false;
    return this.registrarReserva(entrada.lojaId, entrada.pedidoId, entrada.correlacao, c);
  }
  reservarTeste(lojaId: string, correlacao: string): boolean {
    const c = this.obter(lojaId);
    return (
      !!c.modelo &&
      this.registrarReserva(
        lojaId,
        `__teste_${dataOperacionalAtendimento(Date.now())}__`,
        correlacao,
        c,
      )
    );
  }
  reservarAtendimento(ref: ReferenciaContinuidade): boolean {
    const c = this.obter(ref.lojaId);
    if (
      !c.habilitada ||
      !c.modelo ||
      (!ref.duvidaInformativa &&
        (ref.pedido?.setor === 'hortifruti' ||
          this.pedidoHortifrutiAtivo(ref.lojaId, ref.contatoId)))
    )
      return false;
    const identidade = createHash('sha256')
      .update(JSON.stringify([ref.lojaId, ref.contatoId]))
      .digest('hex');
    return this.registrarReserva(
      ref.lojaId,
      `__atendimento_${identidade}_${dataOperacionalAtendimento(Date.now())}__`,
      `contextual:${ref.correlacao}`,
      c,
    );
  }
  private pedidoHortifrutiAtivo(lojaId: string, contatoId: string): boolean {
    return !!this.banco
      .prepare(
        `SELECT 1 FROM pedidos_atendimento WHERE loja_id=? AND contato_id=?
        AND estado IN ('rascunho','aguardando_revisao')
        AND json_extract(pedido_json,'$.setor')='hortifruti' LIMIT 1`,
      )
      .get(lojaId, contatoId);
  }
  private registrarReserva(
    lojaId: string,
    pedidoId: string,
    correlacao: string,
    c: ConfiguracaoIaPedido,
  ): boolean {
    this.banco.exec('BEGIN IMMEDIATE');
    try {
      const reservada = this.reservarDentroTransacao(lojaId, pedidoId, correlacao, c);
      this.banco.exec('COMMIT');
      return reservada;
    } catch (erro) {
      reverterTransacaoSqlite(this.banco);
      throw erro;
    }
  }
  private reservarDentroTransacao(
    lojaId: string,
    pedidoId: string,
    correlacao: string,
    c: ConfiguracaoIaPedido,
  ): boolean {
    const data = dataOperacionalAtendimento(Date.now());
    const porPedido = this.contar(
      'SELECT COUNT(*) AS total FROM consultas_ia_pedido WHERE loja_id = ? AND pedido_id = ?',
      [lojaId, pedidoId],
    );
    const porDia = this.contar('SELECT COUNT(*) AS total FROM consultas_ia_pedido WHERE data = ?', [
      data,
    ]);
    if (porPedido >= c.maxConsultasPedido || porDia >= c.maxConsultasDia) return false;
    return (
      this.banco
        .prepare(`INSERT INTO consultas_ia_pedido VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING`)
        .run(lojaId, correlacao, pedidoId, data, Date.now()).changes === 1
    );
  }
  private async permiteEntrada(
    e: Parameters<ConfiguracaoIaPedidos['reservarConsultaIaPedido']>[0],
  ): Promise<boolean> {
    const t = new TransacaoAtendimentoSqlite(this.banco);
    const conversa = await t.obterConversa(e.lojaId, e.contatoId);
    const config = await t.obterConfiguracao(e.lojaId);
    if (!conversa || !config) return false;
    if (await t.obterRetomadaRascunho(e.lojaId, e.contatoId)) return false;
    const retomada = this.banco
      .prepare(
        `SELECT 1 FROM auditoria_retomadas_atendimento
      WHERE loja_id = ? AND contato_id = ? AND retomada_em_ms >= ? LIMIT 1`,
      )
      .get(e.lojaId, e.contatoId, e.observadaEmMs ?? e.recebidaEmMs);
    if (
      e.sequenciaRecepcao !== undefined
        ? new CiclosAtendimentoSqlite(this.banco).entradaAnterior(e)
        : retomada
    )
      return false;
    const gate = avaliarGateEntradaAtendimento({
      evento: {
        correlacao: e.correlacao,
        direcao: 'recebida',
        mensagem: e.mensagem,
        agoraEmMs: e.observadaEmMs ?? e.recebidaEmMs,
        conversa,
        ...(config.duracaoConversaMs === undefined
          ? {}
          : { duracaoConversaMs: config.duracaoConversaMs }),
        ...(config.comandosMenu === undefined ? {} : { comandosMenu: config.comandosMenu }),
      },
      correlacaoJaProcessada: false,
      atendimentoAutomaticoBloqueado: await t.atendimentoAutomaticoEstaBloqueado(
        e.lojaId,
        e.contatoId,
      ),
    });
    return (
      gate.acao === 'processar' && decidirEntradaAtendimento(gate.entrada) === 'continuar_conversa'
    );
  }
  private contar(sql: string, args: readonly string[]): number {
    return (this.banco.prepare(sql).get(...args) as { total: number }).total;
  }
  aplicarRetencao(agora: number): void {
    this.banco
      .prepare('DELETE FROM consultas_ia_pedido WHERE criada_em_ms < ?')
      .run(agora - 30 * 86400000);
  }
}
