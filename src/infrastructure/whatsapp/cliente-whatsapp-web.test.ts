import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarClienteReal, monitorarRejeicaoInternaWhatsapp } from './cliente-whatsapp-web';
import type { MensagemHumanaClienteWhatsapp } from './cliente-whatsapp-controlado';

const cenario = vi.hoisted(() => ({
  criar: vi.fn<(opcoes: { puppeteer: { signal: AbortSignal } }) => void>(),
  inicializar: vi.fn<() => Promise<void>>(),
  encerrar: vi.fn<() => Promise<void>>(),
  enviar: vi.fn<() => Promise<{ id: { id: string } }>>(),
  eventos: new Map<string, (...argumentos: unknown[]) => void>(),
  avaliarPagina: vi.fn<(tarefa: () => void) => Promise<void>>(),
  resolverContato: vi.fn<(ids: string[]) => Promise<readonly { lid?: string; pn?: string }[]>>(),
}));

vi.mock('whatsapp-web.js', () => ({
  default: {
    Client: class {
      readonly pupPage = { evaluate: cenario.avaliarPagina };
      constructor(opcoes: { puppeteer: { signal: AbortSignal } }) {
        cenario.criar(opcoes);
      }

      initialize(): Promise<void> {
        return cenario.inicializar();
      }

      destroy(): Promise<void> {
        return cenario.encerrar();
      }
      getContactLidAndPhone(ids: string[]) {
        return cenario.resolverContato(ids);
      }

      on(evento: string, observador: (...argumentos: unknown[]) => void): void {
        cenario.eventos.set(evento, observador);
      }

      removeAllListeners(): void {
        cenario.eventos.clear();
      }

      sendMessage(): Promise<{ id: { id: string } }> {
        return cenario.enviar();
      }
    },
    LocalAuth: class {
      constructor(readonly opcoes: { clientId: string; dataPath: string }) {}
    },
    MessageMedia: class {
      constructor(
        readonly mimetype: string,
        readonly data: string,
        readonly filename: string,
      ) {}
    },
  },
}));

const CONFIGURACAO = {
  clientId: 'vhub-teste',
  diretorioSessoes: 'C:/Dados/vhub/whatsapp',
  executavelNavegador: 'C:/Chrome/chrome.exe',
};

beforeEach(() => {
  vi.clearAllMocks();
  cenario.inicializar.mockResolvedValue();
  cenario.encerrar.mockResolvedValue();
  cenario.enviar.mockResolvedValue({ id: { id: 'midia-1' } });
  cenario.avaliarPagina.mockResolvedValue();
  cenario.eventos.clear();
  cenario.resolverContato.mockReset().mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('ciclo de vida do cliente WhatsApp real', () => {
  it('resolve LID somente com associação nativa exata e telefone PN válido', async () => {
    const cliente = criarClienteReal(CONFIGURACAO);
    cenario.resolverContato.mockResolvedValue([{ lid: '123456789@lid', pn: '5511999999999@c.us' }]);
    expect(await cliente.resolverTelefoneContato?.('123456789@lid')).toBe('5511999999999');
    expect(cenario.resolverContato).toHaveBeenCalledWith(['123456789@lid']);
  });
  it.each(
    [
      [{ lid: 'outro@lid', pn: '5511999999999@c.us' }],
      [{ lid: '123456789@lid', pn: '5511999999999@lid' }],
      [{ lid: '123456789@lid' }],
      [
        { lid: '123456789@lid', pn: '5511999999999@c.us' },
        { lid: 'outro@lid', pn: '5511888888888@c.us' },
      ],
    ].map((pares) => ({ pares })),
  )('não infere telefone de associação incompleta ou ambígua %j', async ({ pares }) => {
    cenario.resolverContato.mockResolvedValue(pares);
    expect(
      await criarClienteReal(CONFIGURACAO).resolverTelefoneContato?.('123456789@lid'),
    ).toBeNull();
  });
  it('aplica a compatibilidade do legado sem copiar o ID interno da mídia para a mensagem', async () => {
    const midia = { __x_id: 'id-interno', dados: 'imagem' };
    const processador = { processMediaData: () => Promise.resolve(midia) };
    vi.stubGlobal('WWebJS', processador);
    cenario.avaliarPagina.mockImplementation((tarefa) => {
      tarefa();
      return Promise.resolve();
    });
    const cliente = criarClienteReal(CONFIGURACAO);
    const imagem = { dadosBase64: 'AA==', mime: 'image/png', nomeArquivo: 'cardapio.png' };
    await cliente.enviarMidia('123456789@lid', imagem, 'Cardápio de hoje', {
      linkPreview: false,
      sendSeen: false,
    });
    const processarCorrigido = processador.processMediaData;
    const processada = await processador.processMediaData();
    expect(processada.__x_id).toBe('id-interno');
    expect({ ...processada }).toEqual({ dados: 'imagem' });
    await cliente.enviarMidia('123456789@lid', imagem, 'Cardápio', {
      linkPreview: false,
      sendSeen: false,
    });
    expect(processador.processMediaData).toBe(processarCorrigido);
  });
  it('captura somente rejeição interna da biblioteca e permite remover o monitor', () => {
    const observador = vi.fn();
    const quantidadeAntes = process.listenerCount('unhandledRejection');
    const remover = monitorarRejeicaoInternaWhatsapp(observador);
    const interna = new Error('Falha durante a injeção');
    interna.stack =
      'Error: Falha\n    at C:\\app\\node_modules\\whatsapp-web.js\\src\\Client.js:498:17';

    process.emit('unhandledRejection', interna, Promise.resolve());

    expect(observador).toHaveBeenCalledOnce();
    remover();
    expect(process.listenerCount('unhandledRejection')).toBe(quantidadeAntes);
  });

  it('converte o evento recebido para o contrato mínimo do adapter', () => {
    const cliente = criarClienteReal(CONFIGURACAO);
    const recebidas: unknown[] = [];
    cliente.aoReceberMensagem((mensagem) => recebidas.push(mensagem));

    cenario.eventos.get('message')?.({
      body: 'Olá',
      from: '5531999999999@c.us',
      fromMe: false,
      hasMedia: false,
      id: { _serialized: 'evento-1' },
      timestamp: 1_700_000_000,
      type: 'chat',
    });

    expect(recebidas).toEqual([
      {
        corpo: 'Olá',
        correlacao: 'evento-1',
        possuiMidia: false,
        recebidaEmSegundos: 1_700_000_000,
        remetente: '5531999999999@c.us',
        tipo: 'chat',
      },
    ]);
  });

  it('publica o endereço LID original sem inferir telefone nem bloquear o atendimento', () => {
    const cliente = criarClienteReal(CONFIGURACAO);
    const recebidas: unknown[] = [];
    cliente.aoReceberMensagem((mensagem) => recebidas.push(mensagem));

    cenario.eventos.get('message')?.({
      body: 'Olá',
      from: '123456789@lid',
      fromMe: false,
      hasMedia: false,
      id: { _serialized: 'evento-lid-1' },
      timestamp: 1_700_000_000,
      type: 'chat',
    });

    expect(recebidas).toEqual([
      {
        corpo: 'Olá',
        correlacao: 'evento-lid-1',
        possuiMidia: false,
        recebidaEmSegundos: 1_700_000_000,
        remetente: '123456789@lid',
        tipo: 'chat',
      },
    ]);
  });

  it('sinaliza chave ausente sem quebrar o próximo recebimento nem registrar conteúdo', () => {
    const avisar = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined);
    try {
      const cliente = criarClienteReal(CONFIGURACAO);
      const receber = vi.fn();
      cliente.aoReceberMensagem(receber);
      const mensagem = {
        body: 'conteúdo privado',
        from: '123456789@lid',
        fromMe: false,
        hasMedia: false,
        timestamp: 1_700_000_000,
        type: 'chat',
      };
      cenario.eventos.get('message')?.({ ...mensagem, id: { $1: 'chave-obfuscada' } });
      cenario.eventos.get('message')?.({ ...mensagem, id: undefined });
      expect(receber).not.toHaveBeenCalled();
      expect(avisar).toHaveBeenCalledTimes(2);
      expect(avisar).toHaveBeenCalledWith(expect.not.stringContaining('conteúdo privado'), {
        code: 'CORRELACAO_WHATSAPP_INVALIDA',
      });
      cenario.eventos.get('message')?.({ ...mensagem, id: { _serialized: 'chave-canonica' } });
      expect(receber).toHaveBeenCalledOnce();
    } finally {
      avisar.mockRestore();
    }
  });

  it('ignora mensagens próprias também quando chegam com endereço LID', () => {
    const cliente = criarClienteReal(CONFIGURACAO);
    const recebidas: unknown[] = [];
    cliente.aoReceberMensagem((mensagem) => recebidas.push(mensagem));

    cenario.eventos.get('message')?.({
      body: 'Olá',
      from: '123456789@lid',
      fromMe: true,
      hasMedia: false,
      id: { _serialized: 'evento-lid-2' },
      timestamp: 1_700_000_000,
      type: 'chat',
    });

    expect(recebidas).toEqual([]);
  });

  it('repete a mídia como documento apenas na falha conhecida da biblioteca', async () => {
    cenario.enviar
      .mockRejectedValueOnce(new Error('Data passed to getter must include an id property'))
      .mockResolvedValueOnce({ id: { id: 'documento-1' } });
    const cliente = criarClienteReal(CONFIGURACAO);

    await expect(
      cliente.enviarMidia(
        '5531999999999@c.us',
        { dadosBase64: 'AA==', mime: 'image/png', nomeArquivo: 'cardapio.png' },
        'Cardápio',
        { linkPreview: false, sendSeen: false },
      ),
    ).resolves.toBe('documento-1');

    expect(cenario.enviar).toHaveBeenCalledTimes(2);
  });

  it('cancela o lançamento pendente quando destroy termina antes de initialize', async () => {
    let concluirInicializacao: (() => void) | undefined;
    const inicializacao = new Promise<void>((resolve) => {
      concluirInicializacao = resolve;
    });
    cenario.inicializar.mockReturnValue(inicializacao);
    const cliente = criarClienteReal(CONFIGURACAO);
    const sinal = cenario.criar.mock.calls[0]?.[0].puppeteer.signal;
    const inicio = cliente.inicializar();

    expect(sinal?.aborted).toBe(false);
    await cliente.encerrar();

    expect(cenario.encerrar).toHaveBeenCalledOnce();
    expect(sinal?.aborted).toBe(true);
    concluirInicializacao?.();
    await inicio;
  });

  it('preserva o encerramento gracioso e isola o cancelamento por cliente', async () => {
    let concluirEncerramento: (() => void) | undefined;
    const encerramento = new Promise<void>((resolve) => {
      concluirEncerramento = resolve;
    });
    cenario.encerrar.mockReturnValueOnce(encerramento);
    const primeiro = criarClienteReal(CONFIGURACAO);
    criarClienteReal({ ...CONFIGURACAO, clientId: 'vhub-outra-loja' });
    const sinalPrimeiro = cenario.criar.mock.calls[0]?.[0].puppeteer.signal;
    const sinalSegundo = cenario.criar.mock.calls[1]?.[0].puppeteer.signal;

    const fim = primeiro.encerrar();
    expect(sinalPrimeiro?.aborted).toBe(false);
    concluirEncerramento?.();
    await fim;

    expect(sinalPrimeiro?.aborted).toBe(true);
    expect(sinalSegundo?.aborted).toBe(false);
  });

  it('cancela o lançamento e propaga a falha de destroy', async () => {
    const falha = new Error('Falha ao encerrar o navegador');
    cenario.encerrar.mockRejectedValue(falha);
    const cliente = criarClienteReal(CONFIGURACAO);
    const sinal = cenario.criar.mock.calls[0]?.[0].puppeteer.signal;

    await expect(cliente.encerrar()).rejects.toBe(falha);

    expect(sinal?.aborted).toBe(true);
  });

  it('limita destroy pendente e cancela o navegador sem repetir o encerramento', async () => {
    vi.useFakeTimers();
    cenario.encerrar.mockReturnValue(new Promise<void>(() => undefined));
    const cliente = criarClienteReal(CONFIGURACAO);
    const sinal = cenario.criar.mock.calls[0]?.[0].puppeteer.signal;
    const rejeicao = expect(cliente.encerrar()).rejects.toThrow(
      'O navegador do WhatsApp excedeu o tempo limite de encerramento.',
    );

    await vi.advanceTimersByTimeAsync(9_999);
    expect(sinal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await rejeicao;

    expect(sinal?.aborted).toBe(true);
    expect(cenario.encerrar).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('intervenção humana na sessão nativa', () => {
  function mensagem(id: string, to = '5511999999999@c.us') {
    return {
      fromMe: true,
      from: '5511888888888@c.us',
      to,
      timestamp: 1,
      id: { id, _serialized: `true_${to}_${id}` },
      body: 'Texto pessoal que não deve ser publicado',
    };
  }
  function prepararHumano() {
    const cliente = criarClienteReal(CONFIGURACAO);
    const receber = vi.fn<(mensagem: MensagemHumanaClienteWhatsapp) => Promise<void>>(() =>
      Promise.resolve(),
    );
    const falhar = vi.fn();
    cliente.aoFalhaInterna(falhar);
    cliente.aoEnviarMensagemHumana?.(receber);
    cenario.resolverContato.mockResolvedValue([{ pn: '5511999999999@c.us', lid: '12345678@lid' }]);
    return { cliente, receber, falhar };
  }
  it.each(['5511999999999@c.us', '12345678@lid'])(
    'usa destinatário %s, verifica PN/LID atuais e publica só metadado',
    async (destino) => {
      const { cliente, receber } = prepararHumano();
      cenario.eventos.get('message_create')?.(mensagem('humano', destino));
      await cliente.aguardarIntervencoesHumanas?.();
      expect(receber).toHaveBeenCalledTimes(2);
      expect(receber.mock.calls.map((c) => c[0])).toEqual([
        expect.objectContaining({ destinatario: '5511999999999@c.us' }),
        expect.objectContaining({ destinatario: '12345678@lid' }),
      ]);
      expect(JSON.stringify(receber.mock.calls)).not.toContain('Texto pessoal');
      expect(cenario.resolverContato).toHaveBeenCalledWith([destino]);
    },
  );
  it('SDK echo antes/depois do retorno não é publicado como humano', async () => {
    const { cliente, receber } = prepararHumano();
    cenario.enviar.mockImplementationOnce(() => {
      cenario.eventos.get('message_create')?.(mensagem('bot'));
      return Promise.resolve({ id: { id: 'bot' } });
    });
    expect(
      await cliente.enviarTexto('5511999999999@c.us', 'Menu', {
        linkPreview: false,
        sendSeen: false,
      }),
    ).toBe('bot');
    cenario.eventos.get('message_create')?.(mensagem('bot'));
    await cliente.aguardarIntervencoesHumanas?.();
    expect(receber).not.toHaveBeenCalled();
  });
  it.each(['123@g.us', 'status@broadcast', '5511999999999@newsletter'])(
    'não pausa destino coletivo %s',
    async (to) => {
      const { cliente, receber } = prepararHumano();
      cenario.eventos.get('message_create')?.(mensagem('grupo', to));
      await cliente.aguardarIntervencoesHumanas?.();
      expect(receber).not.toHaveBeenCalled();
      expect(cenario.resolverContato).not.toHaveBeenCalled();
    },
  );
  it('recebida não é intervenção humana da loja', async () => {
    const { cliente, receber } = prepararHumano();
    cenario.eventos.get('message_create')?.({ ...mensagem('cliente'), fromMe: false });
    await cliente.aguardarIntervencoesHumanas?.();
    expect(receber).not.toHaveBeenCalled();
  });
  it.each([
    { pares: [] },
    { pares: [{ pn: '5511777777777@c.us', lid: '22222222@lid' }] },
    {
      pares: [
        { pn: '5511999999999@c.us', lid: '12345678@lid' },
        { pn: '5511999999999@c.us', lid: '87654321@lid' },
      ],
    },
  ])('associação ausente/divergente/ambígua não autoriza enviar depois', async ({ pares }) => {
    const { cliente, receber, falhar } = prepararHumano();
    cenario.resolverContato.mockResolvedValue(pares);
    cenario.eventos.get('message_create')?.(mensagem('humano'));
    await expect(cliente.aguardarIntervencoesHumanas?.()).rejects.toThrow();
    await expect(
      cliente.enviarTexto('5511999999999@c.us', 'Menu', { linkPreview: false, sendSeen: false }),
    ).rejects.toThrow();
    expect(cenario.enviar).not.toHaveBeenCalled();
    expect(receber).not.toHaveBeenCalled();
    expect(falhar).toHaveBeenCalledOnce();
  });
  it('intervenção durante preparo da imagem é registrada antes do gate e bloqueia SDK', async () => {
    const { cliente, receber } = prepararHumano();
    cenario.avaliarPagina.mockImplementationOnce(() => {
      cenario.eventos.get('message_create')?.(mensagem('humano'));
      return Promise.resolve();
    });
    const verificar = vi.fn(() => {
      expect(receber).toHaveBeenCalledTimes(2);
      return Promise.reject(new Error('pausa ativa'));
    });
    await expect(
      cliente.enviarMidia(
        '5511999999999@c.us',
        {
          mime: 'image/png',
          dadosBase64: 'YQ==',
          nomeArquivo: 'sintetico.png',
        },
        'Cardápio',
        { linkPreview: false, sendSeen: false, verificarVigencia: verificar },
      ),
    ).rejects.toThrow('pausa ativa');
    expect(cenario.enviar).not.toHaveBeenCalled();
  });
  it('fallback da mídia reconfere intervenção antes de enviar como documento', async () => {
    const { cliente, receber } = prepararHumano();
    cenario.enviar.mockImplementationOnce(() => {
      cenario.eventos.get('message_create')?.(mensagem('humano'));
      return Promise.reject(new Error('Data passed to getter must include an id property'));
    });
    const verificar = vi.fn(() =>
      receber.mock.calls.length ? Promise.reject(new Error('pausa ativa')) : Promise.resolve(),
    );
    await expect(
      cliente.enviarMidia(
        '5511999999999@c.us',
        {
          mime: 'image/png',
          dadosBase64: 'YQ==',
          nomeArquivo: 'sintetico.png',
        },
        'Cardápio',
        { linkPreview: false, sendSeen: false, verificarVigencia: verificar },
      ),
    ).rejects.toThrow('pausa ativa');
    expect(cenario.enviar).toHaveBeenCalledOnce();
    expect(receber).toHaveBeenCalledTimes(2);
  });
  it('reconfere vigência depois de registrar intervenção, sem vazar callback às opções SDK', async () => {
    const { cliente } = prepararHumano();
    cenario.eventos.get('message_create')?.(mensagem('humano'));
    const verificar = vi.fn(() => Promise.reject(new Error('pausa ativa')));
    await expect(
      cliente.enviarTexto('5511999999999@c.us', 'Menu', {
        linkPreview: false,
        sendSeen: false,
        verificarVigencia: verificar,
      }),
    ).rejects.toThrow('pausa ativa');
    expect(verificar).toHaveBeenCalledOnce();
    expect(cenario.enviar).not.toHaveBeenCalled();
  });
});
