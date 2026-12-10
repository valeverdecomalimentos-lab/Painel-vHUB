import { reverterTransacaoSqlite } from './ciclo-conexao-sqlite';
import { createHash, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { EventoMensagemRecebida, MensagemSaidaAtendimento } from '@contracts/index';
import type {
  ControleContinuidadeAtendimento,
  OrigemContinuidade,
  ReferenciaContinuidade,
} from '@contracts/continuidade-atendimento';
import type { EntradaRetomadaBot } from '@contracts/controle-conversas-atendimento';
import { validarEntradaRetomadaBot } from '@contracts/controle-conversas-atendimento';
import { CiclosAtendimentoSqlite } from './ciclos-atendimento-sqlite';
import { PausasHumanasAtendimentoSqlite } from './pausas-humanas-atendimento-sqlite';
import { TransacaoAtendimentoSqlite } from './transacao-atendimento-sqlite';
import { PedidosAtendimentoSqlite } from './pedidos-atendimento-sqlite';
import { IaPedidosSqlite } from './ia-pedidos-sqlite';
import { validarConfiguracaoAtendimento } from './transacao-atendimento-sqlite';
import { possuiRestricaoSensivelPedido } from '@domains/atendimento/restricoes-pedido';
import { PerfilLojaSqlite } from './perfil-loja-sqlite';
import { ehDuvidaInformativa } from '@domains/atendimento/duvida-informativa';

const ESPERA_MS = 300_000;
const ATRASO_MAXIMO_MS = 60_000;
type Espera = Readonly<{
  geracao: number;
  iniciada_em_ms: number;
  pausa_em_ms: number;
  notificada_em_ms: number | null;
  sensivel: number;
  sessao_canal_id: string | null;
}>;
type Serializador = <T>(operacao: () => Promise<T>) => Promise<T>;

export class ContinuidadeAtendimentoSqlite implements ControleContinuidadeAtendimento {
  constructor(
    private readonly banco: DatabaseSync,
    private readonly serializar: Serializador,
    private readonly agora: () => number = Date.now,
    private readonly serializarProtegida: Serializador = serializar,
  ) {}
  prepararEntrada(
    evento: EventoMensagemRecebida,
    sessao: string,
  ): Promise<ReferenciaContinuidade | undefined> {
    return this.serializar(async () => {
      const t = new TransacaoAtendimentoSqlite(this.banco);
      if (evento.direcao !== 'recebida' || (await t.entradaAnteriorRetomada(evento)))
        return undefined;
      const ciclos = new CiclosAtendimentoSqlite(this.banco);
      if (
        evento.sequenciaRecepcao !== undefined &&
        ciclos.sequenciaAtual(evento.lojaId, evento.contatoId) !== evento.sequenciaRecepcao
      )
        return undefined;
      const ref = await this.obterReferencia(
        {
          lojaId: evento.lojaId,
          contatoId: evento.contatoId,
          geracao: ciclos.geracao(evento.lojaId, evento.contatoId),
        },
        sessao,
        { correlacao: evento.correlacao, espera: false },
      );
      return ref && evento.conteudo.tipo === 'texto' && ehDuvidaInformativa(evento.conteudo.texto)
        ? { ...ref, duvidaInformativa: true as const }
        : ref;
    });
  }
  listarEsperas(loja: string, sessao: string): Promise<readonly OrigemContinuidade[]> {
    return this.serializar(() =>
      Promise.resolve(
        (
          this.banco
            .prepare(
              `SELECT e.contato_id,e.geracao
      FROM esperas_atendimento e JOIN conversas_atendimento c ON c.loja_id=e.loja_id AND c.contato_id=e.contato_id
      WHERE e.loja_id=? AND c.estado='aguardando_humano' AND e.notificada_em_ms IS NULL
      AND e.sessao_canal_id=? AND e.iniciada_em_ms<=? AND e.iniciada_em_ms>=? LIMIT 100`,
            )
            .all(
              loja,
              sessao,
              this.agora() - ESPERA_MS,
              this.agora() - ESPERA_MS - ATRASO_MAXIMO_MS,
            ) as { contato_id: string; geracao: number }[]
        ).map((l) => ({ lojaId: loja, contatoId: l.contato_id, geracao: l.geracao })),
      ),
    );
  }
  prepararEspera(
    origem: OrigemContinuidade,
    sessao: string,
  ): Promise<ReferenciaContinuidade | undefined> {
    return this.serializar(async () => {
      const ref = await this.obterReferencia(origem, sessao, {
        correlacao: chaveEspera(origem),
        espera: true,
      });
      if (!ref) return undefined;
      const atualizacao = this.banco
        .prepare(
          `UPDATE esperas_atendimento SET notificada_em_ms=?
        WHERE loja_id=? AND contato_id=? AND geracao=? AND notificada_em_ms IS NULL`,
        )
        .run(this.agora(), origem.lojaId, origem.contatoId, origem.geracao);
      return atualizacao.changes === 1 ? ref : undefined;
    });
  }
  reservarIa(ref: ReferenciaContinuidade): Promise<boolean> {
    return this.serializar(() =>
      Promise.resolve(
        this.vigente(ref) &&
          (ref.duvidaInformativa === true || ref.pedido?.setor !== 'hortifruti') &&
          ref.permiteIa &&
          !ref.sensivel &&
          new IaPedidosSqlite(this.banco).reservarAtendimento(ref),
      ),
    );
  }
  concluirResposta(
    ref: ReferenciaContinuidade,
    resposta: Readonly<{ texto: string; validaAteEmMs?: number }>,
  ): Promise<boolean> {
    return this.serializar(async () => {
      this.banco.exec('BEGIN IMMEDIATE');
      try {
        const vigente = this.vigente(ref);
        this.substituirOrientacao(ref);
        if (!vigente) {
          this.banco.exec('COMMIT');
          return false;
        }
        const t = new TransacaoAtendimentoSqlite(this.banco);
        await t.enfileirarMensagem({
          versao: 1,
          lojaId: ref.lojaId,
          contatoId: ref.contatoId,
          correlacaoOrigem: ref.correlacao,
          idempotencia: `continuidade:${createHash('sha256')
            .update(JSON.stringify([ref.lojaId, ref.contatoId, ref.geracao, ref.correlacao]))
            .digest('hex')}`,
          finalidade: 'atendimento_solicitado',
          geracaoConversa: ref.geracao,
          assinaturaContexto: assinaturaContexto(ref),
          ...(ref.sequenciaContexto === null ? {} : { sequenciaContexto: ref.sequenciaContexto }),
          criadaEmMs: this.agora(),
          sessaoCanalId: ref.sessaoCanalId,
          validaAteEmMs: Math.min(
            this.agora() + ATRASO_MAXIMO_MS,
            resposta.validaAteEmMs ?? Infinity,
          ),
          conteudo: { tipo: 'texto', texto: resposta.texto },
        });
        this.banco.exec('COMMIT');
        return true;
      } catch (erro) {
        reverterTransacaoSqlite(this.banco);
        throw erro;
      }
    });
  }
  saidaVigente(mensagem: MensagemSaidaAtendimento): Promise<boolean> {
    return this.serializar(async () => {
      if (new PausasHumanasAtendimentoSqlite(this.banco).saidaAnterior(mensagem)) return false;
      if (
        new PausasHumanasAtendimentoSqlite(this.banco).ativa(
          mensagem.lojaId,
          mensagem.contatoId,
          this.agora(),
        )
      )
        return false;
      const ciclos = new CiclosAtendimentoSqlite(this.banco);
      if (!ciclos.saidaVigente(mensagem)) return false;
      if (!mensagem.assinaturaContexto) return true;
      const ref = await this.obterReferencia(
        {
          lojaId: mensagem.lojaId,
          contatoId: mensagem.contatoId,
          geracao: ciclos.geracao(mensagem.lojaId, mensagem.contatoId),
        },
        mensagem.sessaoCanalId ?? '',
        { correlacao: mensagem.correlacaoOrigem, espera: false },
      );
      return !!ref && assinaturaContexto(ref) === mensagem.assinaturaContexto;
    });
  }
  registrarEntrada(
    evento: EventoMensagemRecebida,
    sessao: string,
    sensivel: boolean,
  ): Promise<void> {
    return this.serializar(async () => {
      if (await new TransacaoAtendimentoSqlite(this.banco).entradaAnteriorRetomada(evento)) return;
      const conversa = this.conversa(evento.lojaId, evento.contatoId);
      if (conversa?.estado === 'aguardando_humano') {
        const ciclos = new CiclosAtendimentoSqlite(this.banco);
        ciclos.atualizarEspera(evento.lojaId, evento.contatoId, {
          estado: 'aguardando_humano',
          ultimaInteracaoEmMs: conversa.ultima_interacao_em_ms,
        });
        if (sensivel) ciclos.protegerEspera(evento.lojaId, evento.contatoId);
        this.banco
          .prepare(
            'UPDATE esperas_atendimento SET sessao_canal_id=? WHERE loja_id=? AND contato_id=? AND sessao_canal_id IS NULL',
          )
          .run(sessao, evento.lojaId, evento.contatoId);
      }
    });
  }
  assumir(loja: string, entrada: EntradaRetomadaBot): Promise<Readonly<{ assumidaEmMs: number }>> {
    entrada = validarEntradaRetomadaBot(entrada);
    return this.serializarProtegida(() => {
      this.banco.exec('BEGIN IMMEDIATE');
      try {
        const c = this.conversa(loja, entrada.contatoId);
        if (
          c?.estado !== 'aguardando_humano' ||
          c.ultima_interacao_em_ms !== entrada.ultimaInteracaoEmMs
        )
          throw new Error('Conversa alterada. Atualize antes de assumir.');
        const agora = this.agora();
        new CiclosAtendimentoSqlite(this.banco).reiniciar(loja, entrada.contatoId, agora, {
          correlacao: randomUUID(),
          origem: 'operador_assumiu',
        });
        this.banco
          .prepare(
            "UPDATE conversas_atendimento SET estado='humana',ultima_interacao_em_ms=? WHERE loja_id=? AND contato_id=?",
          )
          .run(agora, loja, entrada.contatoId);
        this.banco.exec('COMMIT');
        return Promise.resolve({ assumidaEmMs: agora });
      } catch (erro) {
        reverterTransacaoSqlite(this.banco);
        throw erro;
      }
    });
  }
  private async obterReferencia(
    origem: OrigemContinuidade,
    sessao: string,
    modo: Readonly<{ correlacao: string; espera: boolean }>,
  ): Promise<ReferenciaContinuidade | undefined> {
    if (
      new PausasHumanasAtendimentoSqlite(this.banco).ativa(
        origem.lojaId,
        origem.contatoId,
        this.agora(),
      )
    )
      return undefined;
    const c = this.conversa(origem.lojaId, origem.contatoId);
    const ciclos = new CiclosAtendimentoSqlite(this.banco);
    if (
      !c ||
      ['humana', 'suprimida', 'aguardando_ferramenta'].includes(c.estado) ||
      ciclos.geracao(origem.lojaId, origem.contatoId) !== origem.geracao
    )
      return undefined;
    const espera = this.espera(origem.lojaId, origem.contatoId);
    if (modo.espera && !this.esperaNaJanela(espera, sessao)) return undefined;
    const t = new TransacaoAtendimentoSqlite(this.banco);
    const configuracao = await t.obterConfiguracao(origem.lojaId);
    if (!configuracao) return undefined;
    const pedido = new PedidosAtendimentoSqlite(this.banco).obterAtivo(
      origem.lojaId,
      origem.contatoId,
    );
    return {
      ...origem,
      correlacao: modo.correlacao,
      sequenciaContexto: ciclos.sequenciaAtual(origem.lojaId, origem.contatoId),
      ultimaInteracaoEmMs: c.ultima_interacao_em_ms,
      estado: c.estado,
      espera: modo.espera,
      sensivel: this.sensivel(espera, pedido),
      permiteSugestao: this.permiteSugestao(origem),
      permiteIa:
        c.estado !== 'aguardando_humano' ||
        (!!espera && this.agora() >= espera.iniciada_em_ms + ESPERA_MS),
      sessaoCanalId: sessao,
      preparadaEmMs: this.agora(),
      configuracao,
      lojaPublica: dadosPublicosLoja(this.banco, origem.lojaId),
      ia: new IaPedidosSqlite(this.banco).obter(origem.lojaId),
      ...(pedido ? { pedido } : {}),
    };
  }
  private vigente(ref: ReferenciaContinuidade): boolean {
    const c = this.conversa(ref.lojaId, ref.contatoId);
    const config = this.banco
      .prepare('SELECT configuracao_json FROM configuracoes_atendimento WHERE loja_id=?')
      .get(ref.lojaId) as { configuracao_json: string } | undefined;
    return (
      !!c &&
      c.estado === ref.estado &&
      c.ultima_interacao_em_ms === ref.ultimaInteracaoEmMs &&
      new CiclosAtendimentoSqlite(this.banco).geracao(ref.lojaId, ref.contatoId) === ref.geracao &&
      this.contextoVigente(ref) &&
      this.agora() <= ref.preparadaEmMs + ATRASO_MAXIMO_MS &&
      !!config &&
      JSON.stringify(validarConfiguracaoAtendimento(JSON.parse(config.configuracao_json))) ===
        JSON.stringify(ref.configuracao) &&
      JSON.stringify(new IaPedidosSqlite(this.banco).obter(ref.lojaId)) === JSON.stringify(ref.ia)
    );
  }
  private contextoVigente(ref: ReferenciaContinuidade): boolean {
    return (
      new CiclosAtendimentoSqlite(this.banco).sequenciaAtual(ref.lojaId, ref.contatoId) ===
        ref.sequenciaContexto &&
      this.permiteSugestao(ref) === ref.permiteSugestao &&
      JSON.stringify(dadosPublicosLoja(this.banco, ref.lojaId)) ===
        JSON.stringify(ref.lojaPublica) &&
      JSON.stringify(
        new PedidosAtendimentoSqlite(this.banco).obterAtivo(ref.lojaId, ref.contatoId),
      ) === JSON.stringify(ref.pedido)
    );
  }
  private sensivel(espera: Espera | undefined, pedido: ReferenciaContinuidade['pedido']): boolean {
    return (
      espera?.sensivel === 1 ||
      possuiRestricaoSensivelPedido(
        [pedido?.observacoes ?? '', ...(pedido?.itens.map((i) => i.observacoes) ?? [])].join(' '),
      )
    );
  }
  private permiteSugestao(origem: OrigemContinuidade): boolean {
    return !this.banco
      .prepare(
        `SELECT 1 FROM preferencias_atendimento WHERE loja_id=? AND contato_id=?
      AND escopo IN ('divulgacao_promocional','retencao_personalizada','promocoes_automaticas','todas_proativas') LIMIT 1`,
      )
      .get(origem.lojaId, origem.contatoId);
  }
  private substituirOrientacao(ref: ReferenciaContinuidade): void {
    this.banco
      .prepare(
        `UPDATE outbox_atendimento SET estado='substituida_humano',atualizada_em_ms=?
      WHERE loja_id=? AND contato_id=? AND correlacao_origem=? AND estado='pendente'
      AND finalidade='atendimento_solicitado' AND idempotencia=?`,
      )
      .run(
        this.agora(),
        ref.lojaId,
        ref.contatoId,
        ref.correlacao,
        `${ref.lojaId}:${ref.correlacao}:orientacao`,
      );
  }
  private esperaNaJanela(espera: Espera | undefined, sessao: string): boolean {
    return (
      !!espera &&
      espera.notificada_em_ms === null &&
      espera.sessao_canal_id === sessao &&
      this.agora() >= espera.iniciada_em_ms + ESPERA_MS &&
      this.agora() <= espera.iniciada_em_ms + ESPERA_MS + ATRASO_MAXIMO_MS
    );
  }
  private conversa(loja: string, contato: string) {
    return this.banco
      .prepare(
        'SELECT estado,ultima_interacao_em_ms FROM conversas_atendimento WHERE loja_id=? AND contato_id=?',
      )
      .get(loja, contato) as { estado: string; ultima_interacao_em_ms: number } | undefined;
  }
  private espera(loja: string, contato: string) {
    return this.banco
      .prepare('SELECT * FROM esperas_atendimento WHERE loja_id=? AND contato_id=?')
      .get(loja, contato) as Espera | undefined;
  }
}
function chaveEspera(ref: OrigemContinuidade): string {
  return `espera-5m-${createHash('sha256').update(JSON.stringify(ref)).digest('hex')}`;
}
function assinaturaContexto(ref: ReferenciaContinuidade): string {
  return createHash('sha256')
    .update(
      JSON.stringify([
        ref.estado,
        ref.ultimaInteracaoEmMs,
        ref.configuracao,
        ref.ia,
        ref.pedido,
        ref.permiteSugestao,
        ref.sensivel,
        ref.lojaPublica,
      ]),
    )
    .digest('hex');
}
function dadosPublicosLoja(
  banco: DatabaseSync,
  loja: string,
): NonNullable<ReferenciaContinuidade['lojaPublica']> {
  const perfil = new PerfilLojaSqlite(banco).obter(loja);
  return {
    nomeLoja: perfil.nomeLoja,
    horario: perfil.horario,
    endereco: perfil.endereco,
    telefone: perfil.telefone || perfil.whatsapp,
  };
}
