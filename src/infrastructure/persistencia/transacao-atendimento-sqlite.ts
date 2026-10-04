import type { DatabaseSync } from 'node:sqlite';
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
  criarMenuAtendimento,
  type CodigoOpcaoMenu,
  type ConfiguracaoMenuAtendimento,
  type ConversaAtendimento,
  type EscopoOptOut,
  type EstadoConversaAtendimento,
} from '@domains/index';

const CHAVES_CONFIGURACAO = new Set(['menu', 'duracaoConversaMs', 'comandosMenu']);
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
  constructor(private readonly banco: DatabaseSync) {}

  reservarEvento(evento: EventoMensagemRecebida): Promise<StatusReservaEvento> {
    const resultado = this.banco
      .prepare(
        `INSERT INTO eventos_atendimento (loja_id, correlacao, contato_id, recebida_em_ms)
         VALUES (?, ?, ?, ?) ON CONFLICT(loja_id, correlacao) DO NOTHING`,
      )
      .run(evento.lojaId, evento.correlacao, evento.contatoId, evento.recebidaEmMs);
    return Promise.resolve(resultado.changes === 1 ? 'reservado' : 'duplicado');
  }

  atendimentoAutomaticoEstaBloqueado(lojaId: string, contatoId: string): Promise<boolean> {
    const linha = this.banco
      .prepare(
        `SELECT 1 FROM conversas_atendimento
         WHERE loja_id = ? AND contato_id = ? AND estado = 'suprimida'`,
      )
      .get(lojaId, contatoId);
    return Promise.resolve(linha !== undefined);
  }

  registrarOptOut(evento: EventoMensagemRecebida, escopo: EscopoOptOut): Promise<void> {
    this.banco
      .prepare(
        `INSERT INTO preferencias_atendimento (loja_id, contato_id, escopo, registrada_em_ms)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(loja_id, contato_id, escopo) DO UPDATE SET registrada_em_ms = excluded.registrada_em_ms`,
      )
      .run(evento.lojaId, evento.contatoId, escopo, evento.recebidaEmMs);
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
    return Promise.resolve({
      estado: linha.estado as EstadoConversaAtendimento,
      ultimaInteracaoEmMs: linha.ultima_interacao_em_ms,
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
    return Promise.resolve();
  }

  enfileirarMensagem(mensagem: MensagemSaidaAtendimento): Promise<void> {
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
        JSON.stringify(mensagem),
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
    return Promise.resolve();
  }
}

export function validarConfiguracaoAtendimento(valor: unknown): ConfiguracaoAtendimentoLoja {
  if (!ehRegistro(valor) || !possuiSomenteChaves(valor, CHAVES_CONFIGURACAO)) {
    throw new Error('Configuração de atendimento local inválida.');
  }
  const menu = validarMenu(valor['menu']);
  const duracaoConversaMs = valor['duracaoConversaMs'];
  if (
    duracaoConversaMs !== undefined &&
    (typeof duracaoConversaMs !== 'number' ||
      !Number.isSafeInteger(duracaoConversaMs) ||
      duracaoConversaMs <= 0)
  ) {
    throw new Error('Configuração de atendimento local inválida.');
  }
  const comandosMenu = valor['comandosMenu'];
  if (comandosMenu !== undefined && !validarComandosMenu(comandosMenu)) {
    throw new Error('Configuração de atendimento local inválida.');
  }
  return {
    menu,
    ...(duracaoConversaMs === undefined ? {} : { duracaoConversaMs }),
    ...(comandosMenu === undefined ? {} : { comandosMenu: [...comandosMenu] }),
  };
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
