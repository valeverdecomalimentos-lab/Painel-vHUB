import type { DatabaseSync } from 'node:sqlite';
import { registrarRecusaProativa } from './recusas-proativas-sqlite';
import type { PedidoAssistido } from '@domains/atendimento/pedido-assistido';
import { PausasHumanasAtendimentoSqlite } from './pausas-humanas-atendimento-sqlite';
import { PedidosAtendimentoSqlite } from './pedidos-atendimento-sqlite';
import { CiclosAtendimentoSqlite } from './ciclos-atendimento-sqlite';
import { RetomadasRascunhoSqlite } from './retomadas-rascunho-sqlite';
import { ListasComprasAtendimentoSqlite } from './listas-compras-atendimento-sqlite';
import type { RetomadaRascunho } from '@contracts/persistencia-atendimento';
import type {
  ConfiguracaoAtendimentoLoja,
  EventoMensagemRecebida,
  MensagemSaidaAtendimento,
  ProcessamentoPendenteAtendimento,
  ResultadoProcessamentoEvento,
  StatusReservaEvento,
  TransacaoAtendimento,
} from '@contracts/index';
import { mensagemSaidaAtendimentoSchema } from '@contracts/index';
import {
  validarPublicacaoCardapio,
  textoCardapioPublicado,
} from '@domains/atendimento/publicacao-cardapio';
import {
  criarMenuAtendimento,
  type CodigoOpcaoMenu,
  type ConfiguracaoMenuAtendimento,
  type ConversaAtendimento,
  type EscopoOptOut,
  type EstadoConversaAtendimento,
} from '@domains/index';

const CHAVES_CONFIGURACAO = new Set([
  'publicacaoCardapio',
  'cardapioImagem',
  'cardapioTexto',
  'menu',
  'duracaoConversaMs',
  'comandosMenu',
]);
const CHAVES_MENU = new Set(['nomeLoja', 'saudacao', 'rotulos']);
const CHAVES_ROTULOS = new Set<CodigoOpcaoMenu>([
  'cardapio',
  'delivery',
  'duvidas_atendente',
  'outros',
]);

const ESTADOS_CONVERSA = new Set<EstadoConversaAtendimento>([
  'nova',
  'menu_apresentado',
  'menu_outros',
  'automatica',
  'aguardando_ferramenta',
  'aguardando_humano',
  'humana',
  'suprimida',
  'expirada',
  'encerrada',
]);

type LinhaConversa = Readonly<{ estado: string; ultima_interacao_em_ms: number }>;
type LinhaConfiguracao = Readonly<{ configuracao_json: string }>;

export class TransacaoAtendimentoSqlite implements TransacaoAtendimento {
  private eventoReservado: EventoMensagemRecebida | undefined;
  private encerrada = false;
  constructor(private readonly conexao: DatabaseSync) {}
  private get banco(): DatabaseSync {
    if (this.encerrada) throw new Error('O contexto de atendimento já foi encerrado.');
    return this.conexao;
  }
  encerrar(): void {
    this.encerrada = true;
    this.eventoReservado = undefined;
  }
  configuracaoIaPedidoCoincide(lojaId: string, assinatura: string): Promise<boolean> {
    const linha = this.banco
      .prepare('SELECT configuracao_json FROM configuracoes_ia_pedido WHERE loja_id=?')
      .get(lojaId) as { configuracao_json: string } | undefined;
    return Promise.resolve(linha?.configuracao_json === assinatura);
  }
  obterRetomadaRascunho(lojaId: string, contatoId: string): Promise<RetomadaRascunho | undefined> {
    return Promise.resolve(new RetomadasRascunhoSqlite(this.banco).obter(lojaId, contatoId));
  }
  aguardarRetomadaRascunho(
    lojaId: string,
    contatoId: string,
    referencia: RetomadaRascunho,
  ): Promise<void> {
    new RetomadasRascunhoSqlite(this.banco).aguardar(lojaId, contatoId, referencia);
    return Promise.resolve();
  }
  removerRetomadaRascunho(lojaId: string, contatoId: string): Promise<void> {
    new RetomadasRascunhoSqlite(this.banco).remover(lojaId, contatoId);
    return Promise.resolve();
  }
  protegerContinuidade(lojaId: string, contatoId: string): Promise<void> {
    new CiclosAtendimentoSqlite(this.banco).protegerEspera(lojaId, contatoId);
    return Promise.resolve();
  }
  reiniciarContextoCliente(evento: EventoMensagemRecebida): Promise<void> {
    new CiclosAtendimentoSqlite(this.banco).reiniciar(
      evento.lojaId,
      evento.contatoId,
      evento.observadaEmMs ?? evento.recebidaEmMs,
      {
        correlacao: evento.correlacao,
        origem: 'cliente_menu',
        ...(evento.sequenciaRecepcao === undefined
          ? {}
          : { sequenciaRecepcao: evento.sequenciaRecepcao }),
      },
    );
    return Promise.resolve();
  }
  obterPedidoAtivo(lojaId: string, contatoId: string): Promise<PedidoAssistido | undefined> {
    return Promise.resolve(new PedidosAtendimentoSqlite(this.banco).obterAtivo(lojaId, contatoId));
  }
  salvarPedido(lojaId: string, contatoId: string, pedido: PedidoAssistido): Promise<void> {
    new PedidosAtendimentoSqlite(this.banco).salvar(lojaId, contatoId, pedido);
    return Promise.resolve();
  }
  impressaoPedidoIniciada(lojaId: string, pedidoId: string): Promise<boolean> {
    return Promise.resolve(
      !!this.banco
        .prepare(
          "SELECT 1 FROM impressoes_pedidos WHERE loja_id=? AND pedido_id=? AND estado IN ('reservada','indeterminada') LIMIT 1",
        )
        .get(lojaId, pedidoId),
    );
  }

  reservarEvento(evento: EventoMensagemRecebida): Promise<StatusReservaEvento> {
    this.eventoReservado = evento;
    const resultado = this.banco
      .prepare(
        `INSERT INTO eventos_atendimento (loja_id, correlacao, contato_id, recebida_em_ms)
         VALUES (?, ?, ?, ?) ON CONFLICT(loja_id, correlacao) DO NOTHING`,
      )
      .run(evento.lojaId, evento.correlacao, evento.contatoId, evento.recebidaEmMs);
    if (resultado.changes === 0 && evento.sequenciaRecepcao !== undefined)
      new CiclosAtendimentoSqlite(this.banco).marcarEntradaProcessada(
        evento.lojaId,
        evento.contatoId,
        evento.sequenciaRecepcao,
      );
    return Promise.resolve(resultado.changes === 1 ? 'reservado' : 'duplicado');
  }

  atendimentoAutomaticoEstaBloqueado(lojaId: string, contatoId: string): Promise<boolean> {
    const linha = this.banco
      .prepare(
        `SELECT 1 FROM conversas_atendimento
         WHERE loja_id = ? AND contato_id = ? AND estado = 'suprimida'`,
      )
      .get(lojaId, contatoId);
    return Promise.resolve(
      linha !== undefined ||
        new PausasHumanasAtendimentoSqlite(this.banco).ativa(lojaId, contatoId),
    );
  }

  automacaoTemporariamentePausada(lojaId: string, contatoId: string): Promise<boolean> {
    return Promise.resolve(new PausasHumanasAtendimentoSqlite(this.banco).ativa(lojaId, contatoId));
  }

  entradaAnteriorRetomada(evento: EventoMensagemRecebida): Promise<boolean> {
    if (new PausasHumanasAtendimentoSqlite(this.banco).entradaPausada(evento))
      return Promise.resolve(true);
    const ciclos = new CiclosAtendimentoSqlite(this.banco);
    if (evento.sequenciaRecepcao !== undefined)
      return Promise.resolve(ciclos.entradaAnterior(evento));
    const linha = this.banco
      .prepare(
        `SELECT 1 FROM auditoria_retomadas_atendimento
        WHERE loja_id = ? AND contato_id = ? AND retomada_em_ms >= ? LIMIT 1`,
      )
      .get(evento.lojaId, evento.contatoId, evento.observadaEmMs ?? evento.recebidaEmMs);
    return Promise.resolve(linha !== undefined || ciclos.entradaAnterior(evento));
  }

  registrarOptOut(evento: EventoMensagemRecebida, escopo: EscopoOptOut): Promise<void> {
    registrarRecusaProativa(this.banco, {
      lojaId: evento.lojaId,
      contatoId: evento.contatoId,
      escopo,
      emMs: evento.recebidaEmMs,
    });
    return Promise.resolve();
  }

  obterConversa(lojaId: string, contatoId: string): Promise<ConversaAtendimento | undefined> {
    const linha = this.banco
      .prepare(
        `SELECT estado, ultima_interacao_em_ms FROM conversas_atendimento
         WHERE loja_id = ? AND contato_id = ?`,
      )
      .get(lojaId, contatoId) as LinhaConversa | undefined;
    if (!linha) return Promise.resolve(undefined);
    if (!ESTADOS_CONVERSA.has(linha.estado as EstadoConversaAtendimento)) {
      throw new Error('Estado de conversa local inválido.');
    }
    const listaCompras =
      linha.estado === 'automatica'
        ? new ListasComprasAtendimentoSqlite(this.banco).obter(
            lojaId,
            contatoId,
            linha.ultima_interacao_em_ms,
          )
        : undefined;
    return Promise.resolve({
      estado: linha.estado as EstadoConversaAtendimento,
      ultimaInteracaoEmMs: linha.ultima_interacao_em_ms,
      ...(listaCompras === undefined ? {} : { listaCompras }),
    });
  }

  obterConfiguracao(lojaId: string): Promise<ConfiguracaoAtendimentoLoja | undefined> {
    const linha = this.banco
      .prepare('SELECT configuracao_json FROM configuracoes_atendimento WHERE loja_id = ?')
      .get(lojaId) as LinhaConfiguracao | undefined;
    if (!linha) return Promise.resolve(undefined);
    return Promise.resolve(validarConfiguracaoAtendimento(JSON.parse(linha.configuracao_json)));
  }

  salvarConversa(lojaId: string, contatoId: string, conversa: ConversaAtendimento): Promise<void> {
    this.banco
      .prepare(
        `INSERT INTO conversas_atendimento (loja_id, contato_id, estado, ultima_interacao_em_ms)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(loja_id, contato_id) DO UPDATE SET
           estado = excluded.estado,
           ultima_interacao_em_ms = excluded.ultima_interacao_em_ms`,
      )
      .run(lojaId, contatoId, conversa.estado, conversa.ultimaInteracaoEmMs);
    new ListasComprasAtendimentoSqlite(this.banco).salvar(
      lojaId,
      contatoId,
      conversa.ultimaInteracaoEmMs,
      conversa.estado === 'automatica' ? conversa.listaCompras : undefined,
    );
    new CiclosAtendimentoSqlite(this.banco).atualizarEspera(lojaId, contatoId, conversa);
    return Promise.resolve();
  }

  enfileirarMensagem(mensagem: MensagemSaidaAtendimento): Promise<void> {
    const geracao = new CiclosAtendimentoSqlite(this.banco).geracao(
      mensagem.lojaId,
      mensagem.contatoId,
    );
    const vinculada =
      geracao === 0 && mensagem.geracaoConversa === undefined
        ? mensagem
        : {
            ...mensagem,
            geracaoConversa: mensagem.geracaoConversa ?? geracao,
          };
    this.banco
      .prepare(
        `INSERT INTO outbox_atendimento (
          idempotencia, loja_id, contato_id, correlacao_origem, finalidade, criada_em_ms, mensagem_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(idempotencia) DO NOTHING`,
      )
      .run(
        mensagem.idempotencia,
        mensagem.lojaId,
        mensagem.contatoId,
        mensagem.correlacaoOrigem,
        mensagem.finalidade,
        mensagem.criadaEmMs,
        JSON.stringify(vinculada),
      );
    return Promise.resolve();
  }

  enfileirarProcessamento(item: ProcessamentoPendenteAtendimento): Promise<void> {
    this.banco
      .prepare(
        `INSERT INTO processamentos_atendimento (loja_id, correlacao, contato_id, motivo, criado_em_ms)
         VALUES (?, ?, ?, ?, ?) ON CONFLICT(loja_id, correlacao, motivo) DO NOTHING`,
      )
      .run(item.lojaId, item.correlacao, item.contatoId, item.motivo, item.criadoEmMs);
    return Promise.resolve();
  }

  concluirEvento(
    lojaId: string,
    correlacao: string,
    resultado: ResultadoProcessamentoEvento,
  ): Promise<void> {
    const atualizacao = this.banco
      .prepare('UPDATE eventos_atendimento SET resultado = ? WHERE loja_id = ? AND correlacao = ?')
      .run(resultado, lojaId, correlacao);
    if (atualizacao.changes !== 1) throw new Error('Evento de atendimento não reservado.');
    const evento = this.eventoReservado;
    if (
      evento?.lojaId === lojaId &&
      evento.correlacao === correlacao &&
      evento.sequenciaRecepcao !== undefined
    )
      new CiclosAtendimentoSqlite(this.banco).marcarEntradaProcessada(
        lojaId,
        evento.contatoId,
        evento.sequenciaRecepcao,
      );
    return Promise.resolve();
  }
}

export function validarConfiguracaoAtendimento(valor: unknown): ConfiguracaoAtendimentoLoja {
  if (!ehRegistro(valor) || !possuiSomenteChaves(valor, CHAVES_CONFIGURACAO)) {
    throw new Error('Configuração de atendimento local inválida.');
  }
  const menu = validarMenu(valor['menu']);
  const publicacao = validarPublicacaoCardapio(valor['publicacaoCardapio']);
  const cardapioTexto = valor['cardapioTexto'];
  validarCardapioTexto(cardapioTexto);
  const cardapioImagem = validarImagemCardapio(valor['cardapioImagem']);
  if (publicacao) textoCardapioPublicado(publicacao, cardapioTexto ?? '', !!cardapioImagem);
  const duracaoConversaMs = valor['duracaoConversaMs'];
  validarDuracaoConversa(duracaoConversaMs);
  const comandosMenu = valor['comandosMenu'];
  if (comandosMenu !== undefined && !validarComandosMenu(comandosMenu)) {
    throw new Error('Configuração de atendimento local inválida.');
  }
  return {
    ...(cardapioTexto === undefined ? {} : { cardapioTexto: cardapioTexto.trim() }),
    ...(publicacao === undefined ? {} : { publicacaoCardapio: publicacao }),
    ...(cardapioImagem === undefined ? {} : { cardapioImagem }),
    menu,
    ...(duracaoConversaMs === undefined ? {} : { duracaoConversaMs }),
    ...(comandosMenu === undefined ? {} : { comandosMenu: [...comandosMenu] }),
  };
}

function validarDuracaoConversa(valor: unknown): asserts valor is number | undefined {
  if (valor === undefined) return;
  if (typeof valor !== 'number' || !Number.isSafeInteger(valor) || valor <= 0) {
    throw new Error('Configuração de atendimento local inválida.');
  }
}

function validarImagemCardapio(valor: unknown): ConfiguracaoAtendimentoLoja['cardapioImagem'] {
  if (valor === undefined || valor === null) return valor;
  if (!ehRegistro(valor) || !possuiSomenteChaves(valor, new Set(['arquivoId', 'nomeArquivo']))) {
    throw new Error('Imagem do cardápio local inválida.');
  }
  const arquivoId = valor['arquivoId'];
  const nomeArquivo = valor['nomeArquivo'];
  if (
    typeof arquivoId !== 'string' ||
    !/^[a-f\d-]{36}\.(?:jpe?g|png|webp)$/.test(arquivoId) ||
    typeof nomeArquivo !== 'string' ||
    nomeArquivo.length === 0 ||
    nomeArquivo.length > 180 ||
    /[\\/\r\n]/.test(nomeArquivo)
  ) {
    throw new Error('Imagem do cardápio local inválida.');
  }
  return { arquivoId, nomeArquivo };
}

export function validarMensagemSaida(valor: string): MensagemSaidaAtendimento {
  const resultado = mensagemSaidaAtendimentoSchema.safeParse(JSON.parse(valor));
  if (!resultado.success) throw new Error('Mensagem de saída local inválida.');
  return resultado.data;
}

function validarMenu(valor: unknown): ConfiguracaoMenuAtendimento {
  if (!ehRegistro(valor) || !possuiSomenteChaves(valor, CHAVES_MENU)) {
    throw new Error('Configuração de atendimento local inválida.');
  }
  const nomeLoja = valor['nomeLoja'];
  const saudacao = valor['saudacao'];
  const rotulos = valor['rotulos'];
  if (typeof nomeLoja !== 'string' || (saudacao !== undefined && typeof saudacao !== 'string')) {
    throw new Error('Configuração de atendimento local inválida.');
  }
  if (rotulos !== undefined && !validarRotulos(rotulos)) {
    throw new Error('Configuração de atendimento local inválida.');
  }
  const menu = {
    nomeLoja,
    ...(saudacao === undefined ? {} : { saudacao }),
    ...(rotulos === undefined ? {} : { rotulos }),
  };
  if (!criarMenuAtendimento(menu).ok) {
    throw new Error('Configuração de atendimento local inválida.');
  }
  return menu;
}

function validarRotulos(valor: unknown): valor is Partial<Record<CodigoOpcaoMenu, string>> {
  if (!ehRegistro(valor)) return false;
  return Object.entries(valor).every(
    ([chave, rotulo]) =>
      CHAVES_ROTULOS.has(chave as CodigoOpcaoMenu) &&
      typeof rotulo === 'string' &&
      rotulo.trim().length > 0,
  );
}

function validarCardapioTexto(valor: unknown): asserts valor is string | undefined {
  if (valor !== undefined && (typeof valor !== 'string' || valor.trim().length > 2_000))
    throw new Error('Configuração de atendimento local inválida.');
}

function validarComandosMenu(valor: unknown): valor is string[] {
  return (
    Array.isArray(valor) &&
    valor.every((comando) => typeof comando === 'string' && comando.trim().length > 0)
  );
}

function ehRegistro(valor: unknown): valor is Readonly<Record<string, unknown>> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function possuiSomenteChaves(
  valor: Readonly<Record<string, unknown>>,
  permitidas: ReadonlySet<string>,
): boolean {
  return Object.keys(valor).every((chave) => permitidas.has(chave));
}
