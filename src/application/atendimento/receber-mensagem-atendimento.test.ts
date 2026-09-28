import type {
  ConfiguracaoAtendimentoLoja,
  EventoMensagemRecebida,
  MensagemSaidaAtendimento,
  PersistenciaAtendimento,
  ProcessamentoPendenteAtendimento,
  ResultadoProcessamentoEvento,
  StatusReservaEvento,
  TransacaoAtendimento,
} from '@contracts/index';
import type { ConversaAtendimento } from '@domains/index';
import { ok } from '@shared/result';
import { describe, expect, it } from 'vitest';
import { criarRecebedorMensagemAtendimento } from './index';

class PersistenciaAtendimentoTeste implements PersistenciaAtendimento, TransacaoAtendimento {
  readonly correlacoes = new Set<string>();
  readonly suprimidos = new Set<string>();
  readonly conversas = new Map<string, ConversaAtendimento>();
  readonly mensagens: MensagemSaidaAtendimento[] = [];
  readonly processamentos: ProcessamentoPendenteAtendimento[] = [];
  readonly conclusoes = new Map<string, ResultadoProcessamentoEvento>();
  configuracao: ConfiguracaoAtendimentoLoja | undefined = {
    menu: { nomeLoja: 'Loja de teste' },
  };

  async executar<T>(operacao: (transacao: TransacaoAtendimento) => Promise<T>) {
    return ok(await operacao(this));
  }

  reservarEvento(evento: EventoMensagemRecebida): Promise<StatusReservaEvento> {
    if (this.correlacoes.has(evento.correlacao)) return Promise.resolve('duplicado');
    this.correlacoes.add(evento.correlacao);
    return Promise.resolve('reservado');
  }

  contatoEstaSuprimido(lojaId: string, contatoId: string): Promise<boolean> {
    return Promise.resolve(this.suprimidos.has(`${lojaId}:${contatoId}`));
  }

  registrarOptOut(evento: EventoMensagemRecebida): Promise<void> {
    this.suprimidos.add(`${evento.lojaId}:${evento.contatoId}`);
    return Promise.resolve();
  }

  obterConversa(lojaId: string, contatoId: string): Promise<ConversaAtendimento | undefined> {
    return Promise.resolve(this.conversas.get(`${lojaId}:${contatoId}`));
  }

  obterConfiguracao(): Promise<ConfiguracaoAtendimentoLoja | undefined> {
    return Promise.resolve(this.configuracao);
  }

  salvarConversa(lojaId: string, contatoId: string, conversa: ConversaAtendimento): Promise<void> {
    this.conversas.set(`${lojaId}:${contatoId}`, conversa);
    return Promise.resolve();
  }

  enfileirarMensagem(mensagem: MensagemSaidaAtendimento): Promise<void> {
    if (!this.mensagens.some((item) => item.idempotencia === mensagem.idempotencia)) {
      this.mensagens.push(mensagem);
    }
    return Promise.resolve();
  }

  enfileirarProcessamento(item: ProcessamentoPendenteAtendimento): Promise<void> {
    this.processamentos.push(item);
    return Promise.resolve();
  }

  concluirEvento(correlacao: string, resultado: ResultadoProcessamentoEvento): Promise<void> {
    this.conclusoes.set(correlacao, resultado);
    return Promise.resolve();
  }
}

function evento(alteracoes: Partial<EventoMensagemRecebida> = {}): EventoMensagemRecebida {
  return {
    versao: 1,
    canal: 'whatsapp_web',
    lojaId: 'loja-teste',
    contatoId: 'contato-teste',
    correlacao: 'evento-1',
    direcao: 'recebida',
    recebidaEmMs: 2_000,
    conteudo: { tipo: 'texto', texto: 'Olá' },
    ...alteracoes,
  };
}

describe('receber mensagem de atendimento', () => {
  it('reserva o evento e cria menu e conversa na mesma transação', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    const recebedor = criarRecebedorMensagemAtendimento(persistencia);

    const resultado = await recebedor.executar(evento());

    expect(resultado).toEqual({ ok: true, value: 'menu_enfileirado' });
    expect(persistencia.mensagens).toHaveLength(1);
    expect(persistencia.mensagens[0]?.conteudo).toMatchObject({ tipo: 'texto' });
    expect(persistencia.conversas.get('loja-teste:contato-teste')?.estado).toBe('menu_apresentado');
  });

  it('não cria segunda saída para a mesma correlação', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    const recebedor = criarRecebedorMensagemAtendimento(persistencia);
    const entrada = evento();

    await recebedor.executar(entrada);
    const repeticao = await recebedor.executar(entrada);

    expect(repeticao).toEqual({ ok: true, value: 'ignorado_duplicado' });
    expect(persistencia.mensagens).toHaveLength(1);
  });

  it('registra opt-out sem criar mensagem de saída', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    const recebedor = criarRecebedorMensagemAtendimento(persistencia);

    const resultado = await recebedor.executar(
      evento({ conteudo: { tipo: 'texto', texto: 'PARAR' } }),
    );

    expect(resultado).toEqual({ ok: true, value: 'opt_out_registrado' });
    expect(persistencia.suprimidos.has('loja-teste:contato-teste')).toBe(true);
    expect(persistencia.mensagens).toHaveLength(0);
  });

  it('encaminha conversa ativa para classificação durável', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    persistencia.conversas.set('loja-teste:contato-teste', {
      estado: 'automatica',
      ultimaInteracaoEmMs: 1_000,
    });
    const recebedor = criarRecebedorMensagemAtendimento(persistencia);

    const resultado = await recebedor.executar(
      evento({ conteudo: { tipo: 'texto', texto: 'Vocês têm banana?' } }),
    );

    expect(resultado).toEqual({ ok: true, value: 'encaminhado_para_intencao' });
    expect(persistencia.processamentos[0]?.motivo).toBe('classificar_intencao');
    expect(persistencia.mensagens).toHaveLength(0);
  });

  it('serializa entrada recebida enquanto ferramenta está pendente', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    persistencia.conversas.set('loja-teste:contato-teste', {
      estado: 'aguardando_ferramenta',
      ultimaInteracaoEmMs: 1_000,
    });
    const recebedor = criarRecebedorMensagemAtendimento(persistencia);

    const resultado = await recebedor.executar(evento());

    expect(resultado).toEqual({ ok: true, value: 'aguardando_ferramenta' });
    expect(persistencia.processamentos[0]?.motivo).toBe('aguardar_ferramenta');
  });

  it('marca falha de configuração sem criar conteúdo substituto', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    persistencia.configuracao = undefined;
    const recebedor = criarRecebedorMensagemAtendimento(persistencia);

    const resultado = await recebedor.executar(evento());

    expect(resultado).toEqual({ ok: true, value: 'falha_configuracao' });
    expect(persistencia.mensagens).toHaveLength(0);
    expect(persistencia.conclusoes.get('evento-1')).toBe('falha_configuracao');
  });

  it('descarta mensagem própria antes de ler configuração ou responder', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    persistencia.configuracao = undefined;
    const recebedor = criarRecebedorMensagemAtendimento(persistencia);

    const resultado = await recebedor.executar(evento({ direcao: 'propria' }));

    expect(resultado).toEqual({ ok: true, value: 'ignorado_mensagem_propria' });
    expect(persistencia.mensagens).toHaveLength(0);
  });
});
