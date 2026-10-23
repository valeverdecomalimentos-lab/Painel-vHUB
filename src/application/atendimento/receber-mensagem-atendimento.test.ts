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
import type { ConversaAtendimento, EscopoOptOut } from '@domains/index';
import { ok } from '@shared/result';
import { describe, expect, it, vi } from 'vitest';
import { criarRecebedorMensagemAtendimento } from './index';
import { dataOperacionalAtendimento } from '@domains/atendimento/publicacao-cardapio';

class PersistenciaAtendimentoTeste implements PersistenciaAtendimento, TransacaoAtendimento {
  readonly correlacoes = new Set<string>();
  readonly optOuts: EscopoOptOut[] = [];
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

  atendimentoAutomaticoEstaBloqueado(): Promise<boolean> {
    return Promise.resolve(false);
  }

  entradaAnteriorRetomada(): Promise<boolean> {
    return Promise.resolve(false);
  }

  registrarOptOut(_evento: EventoMensagemRecebida, escopo: EscopoOptOut): Promise<void> {
    this.optOuts.push(escopo);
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

  concluirEvento(
    _lojaId: string,
    correlacao: string,
    resultado: ResultadoProcessamentoEvento,
  ): Promise<void> {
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

it('preserva opt-out anterior à retomada sem responder nem retroceder a conversa', async () => {
  const persistencia = new PersistenciaAtendimentoTeste();
  vi.spyOn(persistencia, 'entradaAnteriorRetomada').mockResolvedValue(true);
  const conversa = { estado: 'encerrada' as const, ultimaInteracaoEmMs: 5000 };
  persistencia.conversas.set('loja-teste:contato-teste', conversa);
  const recebedor = criarRecebedorMensagemAtendimento(persistencia);
  expect(await recebedor.executar(evento({ conteudo: { tipo: 'texto', texto: 'PARAR' } }))).toEqual(
    { ok: true, value: 'opt_out_registrado' },
  );
  expect(persistencia.optOuts).toEqual(['todas_proativas']);
  expect(persistencia.mensagens).toHaveLength(0);
  expect(persistencia.conversas.get('loja-teste:contato-teste')).toEqual(conversa);
});

describe('receber mensagem de atendimento', () => {
  it.each([
    null,
    { data: '2026-10-09', opcoesPedidos: 'Ontem' },
    { data: '2026-10-11', opcoesPedidos: 'Amanhã' },
  ])(
    'não envia imagem de publicação vencida, futura ou sem data %j',
    async (publicacaoCardapio) => {
      const persistencia = new PersistenciaAtendimentoTeste();
      persistencia.configuracao = {
        menu: { nomeLoja: 'Loja' },
        cardapioTexto: 'Cardápio não vigente',
        cardapioImagem: {
          arquivoId: '123e4567-e89b-12d3-a456-426614174000.png',
          nomeArquivo: 'ontem.png',
        },
        publicacaoCardapio,
      };
      await criarRecebedorMensagemAtendimento(persistencia, undefined, () =>
        Date.parse('2026-10-10T12:00:00Z'),
      ).executar(evento({ conteudo: { tipo: 'texto', texto: '1' } }));
      expect(persistencia.mensagens[0]?.conteudo).toMatchObject({
        tipo: 'texto',
        texto: expect.stringContaining('ainda não foi publicado'),
      });
      expect(JSON.stringify(persistencia.mensagens)).not.toContain('ontem.png');
    },
  );
  it('não envia regra legada de pedido no delivery e mantém a conferência humana', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    persistencia.configuracao = {
      menu: { nomeLoja: 'Loja' },
      publicacaoCardapio: {
        data: '2026-10-10',
        opcoesPedidos:
          'QT: pergunte fritas ou aipim. Salada: verde ou maionese. Suco em copo/jarra somente local; garrafa pode entregar.',
      },
    };
    persistencia.conversas.set('loja-teste:contato-teste', {
      estado: 'menu_apresentado',
      ultimaInteracaoEmMs: 1000,
    });
    await criarRecebedorMensagemAtendimento(persistencia, undefined, () =>
      Date.parse('2026-10-10T12:00:00Z'),
    ).executar(evento({ conteudo: { tipo: 'texto', texto: '2' } }));
    expect(persistencia.mensagens).toHaveLength(1);
    expect(persistencia.mensagens[0]?.conteudo).toMatchObject({
      texto: expect.not.stringContaining('fritas ou aipim'),
    });
    expect(persistencia.mensagens[0]?.conteudo).toMatchObject({
      texto: expect.stringContaining('não está confirmado'),
    });
    expect(persistencia.mensagens[0]?.validaAteEmMs).toBeUndefined();
  });
  it('consulta somente a identidade da entrada e persiste uma única resposta com vencimento', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    const consultar = vi.fn().mockResolvedValue({
      texto: 'Compra nº 21 — R$ 42,50',
      exigeHumano: false,
      validaAteEmMs: 10000,
    });
    const entrada = evento({
      contatoId: '5511999999999',
      conteudo: { tipo: 'texto', texto: 'DETALHES 21' },
    });
    const recebedor = criarRecebedorMensagemAtendimento(persistencia, consultar);
    await recebedor.executar(entrada);
    await recebedor.executar(entrada);
    expect(consultar).toHaveBeenCalledExactlyOnceWith({
      lojaId: 'loja-teste',
      contatoId: '5511999999999',
      tipo: 'detalhes',
      compraId: 21,
    });
    expect(persistencia.mensagens).toHaveLength(1);
    expect(persistencia.mensagens[0]).toMatchObject({
      contatoId: entrada.contatoId,
      validaAteEmMs: 10000,
    });
  });
  it('submenus financeiros chamam a projeção, não o classificador de IA', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    persistencia.conversas.set('loja-teste:5511999999999', {
      estado: 'menu_outros',
      ultimaInteracaoEmMs: 1000,
    });
    const consultar = vi.fn().mockResolvedValue({ texto: 'Saldo Consumer', exigeHumano: false });
    await criarRecebedorMensagemAtendimento(persistencia, consultar).executar(
      evento({ contatoId: '5511999999999', conteudo: { tipo: 'texto', texto: '1' } }),
    );
    expect(consultar).toHaveBeenCalledWith({
      lojaId: 'loja-teste',
      contatoId: '5511999999999',
      tipo: 'saldo',
    });
    expect(persistencia.processamentos).toHaveLength(0);
  });
  it('não consulta financeiro enquanto a conversa está com um humano', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    persistencia.conversas.set('loja-teste:5511999999999', {
      estado: 'aguardando_humano',
      ultimaInteracaoEmMs: 1000,
    });
    const consultar = vi.fn();
    await criarRecebedorMensagemAtendimento(persistencia, consultar).executar(
      evento({ contatoId: '5511999999999', conteudo: { tipo: 'texto', texto: 'saldo' } }),
    );
    expect(consultar).not.toHaveBeenCalled();
    expect(persistencia.mensagens).toHaveLength(0);
  });
  it('falha de consulta não deixa o cliente sem resposta nem expõe erro interno', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    const consultar = vi.fn().mockRejectedValue(new Error('erro interno secreto'));
    await criarRecebedorMensagemAtendimento(persistencia, consultar).executar(
      evento({ conteudo: { tipo: 'texto', texto: 'saldo' } }),
    );
    expect(persistencia.mensagens[0]?.conteudo).toMatchObject({
      texto: expect.stringContaining('Nossa equipe vai conferir'),
    });
    expect(JSON.stringify(persistencia.mensagens)).not.toContain('secreto');
    expect(persistencia.conversas.get('loja-teste:contato-teste')?.estado).toBe(
      'aguardando_humano',
    );
  });
  it('responde ao LID com menu personalizado, sem nenhuma consulta financeira', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    persistencia.configuracao = {
      menu: {
        nomeLoja: 'Loja',
        saudacao: 'Bom dia!',
        rotulos: { cardapio: 'Cardápio fresquinho' },
      },
    };
    await criarRecebedorMensagemAtendimento(persistencia).executar(
      evento({ contatoId: '123456789@lid' }),
    );
    expect(persistencia.mensagens[0]).toMatchObject({
      contatoId: '123456789@lid',
      conteudo: { texto: expect.stringContaining('Bom dia!\n\n*1 - Cardápio fresquinho*') },
    });
    expect(persistencia.processamentos).toHaveLength(0);
  });

  it.each(['1', '2'])('não agenda consulta financeira %s para LID sem telefone', async (opcao) => {
    const persistencia = new PersistenciaAtendimentoTeste();
    persistencia.conversas.set('loja-teste:123456789@lid', {
      estado: 'menu_outros',
      ultimaInteracaoEmMs: 1_000,
    });
    await criarRecebedorMensagemAtendimento(persistencia).executar(
      evento({ contatoId: '123456789@lid', conteudo: { tipo: 'texto', texto: opcao } }),
    );
    expect(persistencia.processamentos).toHaveLength(0);
    expect(persistencia.mensagens[0]?.conteudo).toMatchObject({
      texto: expect.stringContaining('localizar sua conta com segurança'),
    });
  });

  it.each(['1', '3'])(
    'mantém a automação suspensa durante atendimento humano: %s',
    async (texto) => {
      const persistencia = new PersistenciaAtendimentoTeste();
      persistencia.conversas.set('loja-teste:contato-teste', {
        estado: 'aguardando_humano',
        ultimaInteracaoEmMs: 1_000,
      });
      const resultado = await criarRecebedorMensagemAtendimento(persistencia).executar(
        evento({ conteudo: { tipo: 'texto', texto } }),
      );
      expect(resultado).toEqual({ ok: true, value: 'ignorado_automacao' });
      expect(persistencia.mensagens).toHaveLength(0);
    },
  );

  it('orienta sobre delivery sem confirmar pedido, disponibilidade ou preço', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    persistencia.conversas.set('loja-teste:contato-teste', {
      estado: 'menu_apresentado',
      ultimaInteracaoEmMs: 1_000,
    });
    await criarRecebedorMensagemAtendimento(persistencia).executar(
      evento({ conteudo: { tipo: 'texto', texto: '2' } }),
    );
    expect(persistencia.mensagens).toHaveLength(1);
    expect(persistencia.mensagens[0]?.conteudo).toMatchObject({
      texto: expect.stringContaining('exigem confirmação de um atendente'),
    });
  });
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

  it('enfileira a imagem do cardápio com o texto configurado como legenda', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    persistencia.configuracao = {
      cardapioImagem: {
        arquivoId: '123e4567-e89b-12d3-a456-426614174000.png',
        nomeArquivo: 'cardapio.png',
      },
      cardapioTexto: 'Pratos do dia',
      publicacaoCardapio: { data: dataOperacionalAtendimento(Date.now()), opcoesPedidos: '' },
      menu: { nomeLoja: 'Loja de teste' },
    };
    persistencia.conversas.set('loja-teste:contato-teste', {
      estado: 'menu_apresentado',
      ultimaInteracaoEmMs: 1_000,
    });

    const resultado = await criarRecebedorMensagemAtendimento(persistencia).executar(
      evento({ conteudo: { tipo: 'texto', texto: '1' } }),
    );

    expect(resultado).toEqual({ ok: true, value: 'encaminhado_para_intencao' });
    expect(persistencia.mensagens[0]?.conteudo).toEqual({
      tipo: 'imagem',
      arquivoId: '123e4567-e89b-12d3-a456-426614174000.png',
      legenda: 'Pratos do dia',
    });
  });

  it('registra opt-out e cria somente a confirmação da preferência', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    const recebedor = criarRecebedorMensagemAtendimento(persistencia);

    const resultado = await recebedor.executar(
      evento({ conteudo: { tipo: 'texto', texto: 'PARAR' } }),
    );

    expect(resultado).toEqual({ ok: true, value: 'opt_out_registrado' });
    expect(persistencia.optOuts).toEqual(['todas_proativas']);
    expect(persistencia.mensagens).toHaveLength(1);
    expect(persistencia.mensagens[0]?.finalidade).toBe('confirmacao_preferencia');
  });

  it('preserva opt-out seletivo sem bloquear outras finalidades', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    const recebedor = criarRecebedorMensagemAtendimento(persistencia);

    await recebedor.executar(evento({ conteudo: { tipo: 'texto', texto: 'parar promoções' } }));

    expect(persistencia.optOuts).toEqual(['divulgacao_promocional']);
    expect(persistencia.mensagens[0]?.conteudo).toMatchObject({
      tipo: 'texto',
      texto: expect.stringContaining('promoções e divulgações'),
    });
  });

  it('encaminha dúvida ativa sem criar rascunho de compra nem pausar a conversa', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    persistencia.conversas.set('loja-teste:contato-teste', {
      estado: 'automatica',
      ultimaInteracaoEmMs: 1_000,
    });
    const recebedor = criarRecebedorMensagemAtendimento(persistencia);

    const resultado = await recebedor.executar(
      evento({ conteudo: { tipo: 'texto', texto: 'Vocês têm banana?' } }),
    );

    expect(resultado).toEqual({ ok: true, value: 'orientacao_enfileirada' });
    expect(persistencia.processamentos).toHaveLength(0);
    expect(persistencia.mensagens).toHaveLength(1);
    expect(persistencia.mensagens[0]?.conteudo).toMatchObject({
      texto: expect.stringContaining('informações publicadas'),
    });
  });

  it('encaminha pedido por atendente e suspende a automação', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    persistencia.conversas.set('loja-teste:contato-teste', {
      estado: 'automatica',
      ultimaInteracaoEmMs: 1_000,
    });
    const recebedor = criarRecebedorMensagemAtendimento(persistencia);

    await expect(
      recebedor.executar(evento({ conteudo: { tipo: 'texto', texto: '3' } })),
    ).resolves.toEqual({ ok: true, value: 'handoff_enfileirado' });
    expect(persistencia.mensagens[0]?.conteudo).toMatchObject({
      tipo: 'texto',
      texto: expect.stringContaining('Nossa equipe'),
    });
    expect(persistencia.conversas.get('loja-teste:contato-teste')?.estado).toBe(
      'aguardando_humano',
    );
  });

  it('prioriza pedido explícito por atendente já na primeira mensagem', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    const recebedor = criarRecebedorMensagemAtendimento(persistencia);

    await expect(
      recebedor.executar(evento({ conteudo: { tipo: 'texto', texto: 'falar com atendente' } })),
    ).resolves.toEqual({ ok: true, value: 'handoff_enfileirado' });
    expect(persistencia.conversas.get('loja-teste:contato-teste')?.estado).toBe(
      'aguardando_humano',
    );
  });

  it('abre o submenu financeiro sem consultar nem expor dado financeiro', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    persistencia.conversas.set('loja-teste:contato-teste', {
      estado: 'automatica',
      ultimaInteracaoEmMs: 1_000,
    });
    const recebedor = criarRecebedorMensagemAtendimento(persistencia);

    await expect(
      recebedor.executar(evento({ conteudo: { tipo: 'texto', texto: '4' } })),
    ).resolves.toEqual({ ok: true, value: 'menu_outros_enfileirado' });
    expect(persistencia.mensagens[0]?.conteudo).toMatchObject({
      tipo: 'texto',
      texto: expect.stringContaining('Últimas 10 compras'),
    });
  });

  it('mantém o contexto de Outros e enfileira a ferramenta financeira solicitada', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    persistencia.conversas.set('loja-teste:5531999999999', {
      estado: 'menu_outros',
      ultimaInteracaoEmMs: 1_000,
    });
    const recebedor = criarRecebedorMensagemAtendimento(persistencia);

    await expect(
      recebedor.executar(
        evento({ contatoId: '5531999999999', conteudo: { tipo: 'texto', texto: '2' } }),
      ),
    ).resolves.toEqual({ ok: true, value: 'aguardando_ferramenta' });
    expect(persistencia.processamentos[0]).toMatchObject({ motivo: 'consultar_ultimas_compras' });
    expect(persistencia.mensagens[0]?.conteudo).toMatchObject({
      texto: expect.stringContaining('conferir as informações mais recentes'),
    });
    expect(persistencia.conversas.get('loja-teste:5531999999999')?.estado).toBe(
      'aguardando_humano',
    );
  });

  it('usa a opção cinco de Outros para abrir handoff', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    persistencia.conversas.set('loja-teste:contato-teste', {
      estado: 'menu_outros',
      ultimaInteracaoEmMs: 1_000,
    });
    const recebedor = criarRecebedorMensagemAtendimento(persistencia);

    await expect(
      recebedor.executar(evento({ conteudo: { tipo: 'texto', texto: '5' } })),
    ).resolves.toEqual({ ok: true, value: 'handoff_enfileirado' });
  });

  it('mantém a opção três de Outros para preferências, sem abrir handoff', async () => {
    const persistencia = new PersistenciaAtendimentoTeste();
    persistencia.conversas.set('loja-teste:contato-teste', {
      estado: 'menu_outros',
      ultimaInteracaoEmMs: 1_000,
    });
    const recebedor = criarRecebedorMensagemAtendimento(persistencia);

    await expect(
      recebedor.executar(evento({ conteudo: { tipo: 'texto', texto: '3' } })),
    ).resolves.toEqual({ ok: true, value: 'menu_outros_enfileirado' });
    expect(persistencia.conversas.get('loja-teste:contato-teste')?.estado).toBe('automatica');
    expect(persistencia.mensagens[0]?.conteudo).toMatchObject({
      texto: expect.stringContaining('PREFERÊNCIAS'),
    });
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
