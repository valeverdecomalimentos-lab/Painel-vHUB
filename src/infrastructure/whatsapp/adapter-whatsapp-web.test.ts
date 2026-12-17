import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AdapterWhatsappWeb,
  FalhaWhatsappWeb,
  type ClienteWhatsappWeb,
  type DependenciasAdapterWhatsappWeb,
} from './adapter-whatsapp-web';
import type { MensagemRecebidaClienteWhatsapp } from './cliente-whatsapp-controlado';
import * as midias from './envio-midia-whatsapp';

class ClienteWhatsappFake implements ClienteWhatsappWeb {
  readonly resolverTelefoneContato = vi
    .fn<(identificador: string) => Promise<string | null>>()
    .mockResolvedValue('5531999999999');
  readonly encerrar = vi.fn(() => Promise.resolve());
  readonly enviarTexto = vi.fn(() => Promise.resolve<string | undefined>('mensagem-externa'));
  readonly enviarMidia = vi.fn(() => Promise.resolve<string | undefined>('midia-externa'));
  readonly inicializar = vi.fn(() => Promise.resolve());
  readonly removerOuvintes = vi.fn();
  readonly resolverNumeroRegistrado = vi.fn(() =>
    Promise.resolve<string | null>('5531999999999@c.us'),
  );
  private observadorAutenticacao: (() => void) | undefined;
  private observadorDesconexao: (() => void) | undefined;
  private observadorFalhaInterna: (() => void) | undefined;
  private observadorMensagem: ((mensagem: MensagemRecebidaClienteWhatsapp) => void) | undefined;
  private observadorPronto: (() => void) | undefined;
  private observadorQr: ((qr: string) => void) | undefined;
  numeroConectado: string | null = null;

  aoQr(observador: (qr: string) => void): void {
    this.observadorQr = observador;
  }

  aoPronto(observador: () => void): void {
    this.observadorPronto = observador;
  }

  aoFalharAutenticacao(observador: () => void): void {
    this.observadorAutenticacao = observador;
  }

  aoDesconectar(observador: () => void): void {
    this.observadorDesconexao = observador;
  }

  aoFalhaInterna(observador: () => void): void {
    this.observadorFalhaInterna = observador;
  }

  aoReceberMensagem(observador: (mensagem: MensagemRecebidaClienteWhatsapp) => void): void {
    this.observadorMensagem = observador;
  }

  obterNumeroConectado(): string | null {
    return this.numeroConectado;
  }

  emitirQr(qr: string): void {
    this.observadorQr?.(qr);
  }

  emitirPronto(): void {
    this.observadorPronto?.();
  }

  emitirFalhaAutenticacao(): void {
    this.observadorAutenticacao?.();
  }

  emitirDesconexao(): void {
    this.observadorDesconexao?.();
  }

  emitirFalhaInterna(): void {
    this.observadorFalhaInterna?.();
  }

  emitirMensagemRecebida(
    mensagem: MensagemRecebidaClienteWhatsapp = {
      corpo: 'Olá',
      correlacao: 'false_5531999999999@c.us_EVENTO1',
      possuiMidia: false,
      recebidaEmSegundos: 1,
      remetente: '5531999999999@c.us',
      tipo: 'chat',
    },
  ): void {
    this.observadorMensagem?.(mensagem);
  }
}

function criarCenario(opcoes?: {
  cliente?: ClienteWhatsappFake;
  gerarQrDataUrl?: (qr: string) => Promise<string>;
  resolverExecutavelNavegador?: () => Promise<string>;
  diretorioMidias?: string;
}) {
  let agora = 1_000;
  const cliente = opcoes?.cliente ?? new ClienteWhatsappFake();
  const criarCliente = vi.fn(() => cliente);
  const dependencias: DependenciasAdapterWhatsappWeb = {
    agora: () => agora,
    criarCliente,
    gerarQrDataUrl:
      opcoes?.gerarQrDataUrl ?? ((qr) => Promise.resolve(`data:image/png;base64,${qr}`)),
    prepararDiretorio: vi.fn(() => Promise.resolve()),
    resolverExecutavelNavegador:
      opcoes?.resolverExecutavelNavegador ?? (() => Promise.resolve('C:/Chrome/chrome.exe')),
  };
  const adapter = new AdapterWhatsappWeb(
    {
      identificadorSessao: 'operacao-ativa',
      ...(opcoes?.diretorioMidias === undefined ? {} : { diretorioMidias: opcoes.diretorioMidias }),
      diretorioSessoes: 'C:/Dados/vhub/whatsapp',
      tempoLimiteInicializacaoMs: 10_000,
      tempoLimiteEnvioMs: 5_000,
    },
    dependencias,
  );
  return {
    adapter,
    cliente,
    criarCliente,
    avancarRelogio: (milissegundos: number) => {
      agora += milissegundos;
    },
  };
}

async function deixarPronto(
  adapter: AdapterWhatsappWeb,
  cliente: ClienteWhatsappFake,
): Promise<void> {
  await adapter.iniciar();
  cliente.emitirPronto();
}

afterEach(() => {
  vi.useRealTimers();
});

describe('AdapterWhatsappWeb', () => {
  it('explica sessão ocupada sem expor a falha bruta do navegador', async () => {
    const cliente = new ClienteWhatsappFake();
    cliente.inicializar.mockRejectedValueOnce(
      Object.assign(new Error('SingletonLock em C:/dados/segredo'), { code: 'EBUSY' }),
    );
    const { adapter } = criarCenario({ cliente });

    await adapter.iniciar();
    await vi.waitFor(() => {
      expect(adapter.consultarStatus().estado).toBe('falhou');
    });

    expect(adapter.consultarStatus().erro).toMatch(/sessão local.*em uso/iu);
    expect(JSON.stringify(adapter.consultarStatus())).not.toContain('segredo');
    await adapter.encerrar();
  });

  it('mostra orientação segura quando a inicialização rejeita erro desconhecido', async () => {
    const cliente = new ClienteWhatsappFake();
    cliente.inicializar.mockRejectedValueOnce(new Error('cookie=segredo-da-sessão'));
    const { adapter } = criarCenario({ cliente });

    await adapter.iniciar();
    await vi.waitFor(() => {
      expect(adapter.consultarStatus().estado).toBe('falhou');
    });

    expect(adapter.consultarStatus().erro).toMatch(/Chrome ou Edge, internet/);
    expect(JSON.stringify(adapter.consultarStatus())).not.toContain('segredo-da-sessão');
    await adapter.encerrar();
  });

  it('reconfere prazo após carregar a imagem e não envia cardápio vencido durante a leitura', async () => {
    const { adapter, cliente, avancarRelogio } = criarCenario();
    await deixarPronto(adapter, cliente);
    const carregar = vi.spyOn(midias, 'carregarMidiaCardapio').mockImplementation(() => {
      avancarRelogio(1001);
      return Promise.resolve({
        mime: 'image/png',
        dadosBase64: 'AA==',
        nomeArquivo: 'cardapio.png',
      });
    });
    try {
      await expect(
        adapter.enviarMensagemAtendimento({
          versao: 1,
          lojaId: 'loja-a',
          contatoId: '5531999999999',
          correlacaoOrigem: 'cardapio-1',
          idempotencia: 'cardapio-1',
          finalidade: 'atendimento_solicitado',
          criadaEmMs: 1000,
          validaAteEmMs: 2000,
          conteudo: {
            tipo: 'imagem',
            arquivoId: '123e4567-e89b-12d3-a456-426614174000.png',
            legenda: 'Hoje',
          },
        }),
      ).rejects.toMatchObject({ codigo: 'MENSAGEM_INVALIDA' });
      expect(carregar).toHaveBeenCalledOnce();
      expect(cliente.enviarMidia).not.toHaveBeenCalled();
    } finally {
      carregar.mockRestore();
      await adapter.encerrar();
    }
  });
  it('não envia uma consulta financeira da geração anterior após reconectar o mesmo adapter', async () => {
    const { adapter, cliente } = criarCenario();
    await deixarPronto(adapter, cliente);
    const sessaoCanalId = adapter.obterIdentificadorSessao();
    expect(await adapter.obterTelefoneVerificado('5531999999999')).toBe('5531999999999');
    cliente.emitirDesconexao();
    await deixarPronto(adapter, cliente);
    expect(adapter.obterIdentificadorSessao()).not.toBe(sessaoCanalId);
    await expect(
      adapter.enviarMensagemAtendimento({
        versao: 1,
        lojaId: 'loja-a',
        contatoId: '5531999999999',
        correlacaoOrigem: 'financeiro-antigo',
        idempotencia: 'financeiro-antigo',
        finalidade: 'atendimento_solicitado',
        criadaEmMs: 1000,
        validaAteEmMs: 10000,
        sessaoCanalId,
        conteudo: { tipo: 'texto', texto: 'Saldo reservado antes da reconexão' },
      }),
    ).rejects.toMatchObject({ codigo: 'CANAL_INDISPONIVEL' });
    expect(cliente.enviarTexto).not.toHaveBeenCalled();
    await adapter.encerrar();
  });
  it('não verifica LID não recebido nem telefone enquanto desconectado', async () => {
    const { adapter, cliente } = criarCenario();
    expect(await adapter.obterTelefoneVerificado('5531999999999')).toBeNull();
    await deixarPronto(adapter, cliente);
    expect(await adapter.obterTelefoneVerificado('123456789@lid')).toBeNull();
    expect(cliente.resolverTelefoneContato).not.toHaveBeenCalled();
    await adapter.encerrar();
  });
  it('verifica LID recebido e rejeita a associação se a sessão mudar durante a consulta', async () => {
    const { adapter, cliente } = criarCenario();
    await deixarPronto(adapter, cliente);
    cliente.emitirMensagemRecebida({
      corpo: 'saldo',
      correlacao: 'lid-1',
      possuiMidia: false,
      recebidaEmSegundos: 1,
      remetente: '123456789@lid',
      tipo: 'chat',
    });
    expect(await adapter.obterTelefoneVerificado('123456789@lid')).toBe('5531999999999');
    let concluir: (valor: string) => void = () => undefined;
    cliente.resolverTelefoneContato.mockImplementation(
      () =>
        new Promise((resolve) => {
          concluir = resolve;
        }),
    );
    const pendente = adapter.obterTelefoneVerificado('123456789@lid');
    await adapter.encerrar();
    concluir('5531999999999');
    expect(await pendente).toBeNull();
  });
  it('reconfere validade após resolver o destinatário e não envia dado que venceu na espera', async () => {
    const { adapter, cliente, avancarRelogio } = criarCenario();
    await deixarPronto(adapter, cliente);
    cliente.resolverNumeroRegistrado.mockImplementation(() => {
      avancarRelogio(1001);
      return Promise.resolve('5531999999999@c.us');
    });
    await expect(
      adapter.enviarMensagemAtendimento({
        versao: 1,
        lojaId: 'loja-a',
        contatoId: '5531999999999',
        correlacaoOrigem: 'financeiro-1',
        idempotencia: 'financeiro-1',
        finalidade: 'atendimento_solicitado',
        criadaEmMs: 1000,
        validaAteEmMs: 2000,
        conteudo: { tipo: 'texto', texto: 'Saldo Consumer' },
      }),
    ).rejects.toMatchObject({ codigo: 'MENSAGEM_INVALIDA' });
    expect(cliente.enviarTexto).not.toHaveBeenCalled();
    await adapter.encerrar();
  });
  it('não aplica o prazo de inicialização enquanto aguarda a leitura do QR válido', async () => {
    vi.useFakeTimers();
    const { adapter, cliente } = criarCenario();
    await adapter.iniciar();
    cliente.emitirQr('codigo-valido');
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(adapter.consultarStatus()).toMatchObject({
      estado: 'aguardando_qr',
      qrDataUrl: 'data:image/png;base64,codigo-valido',
    });
    cliente.emitirPronto();
    expect(adapter.consultarStatus().estado).toBe('pronto');
    await adapter.encerrar();
  });
  it('responde ao chat LID recebido sem tratar seus dígitos como telefone', async () => {
    const { adapter, cliente } = criarCenario();
    const recebidas: unknown[] = [];
    adapter.observarMensagens((mensagem) => recebidas.push(mensagem));
    await deixarPronto(adapter, cliente);
    cliente.emitirMensagemRecebida({
      corpo: 'Olá',
      correlacao: 'entrada-lid',
      possuiMidia: false,
      recebidaEmSegundos: 1,
      remetente: '123456789012345@lid',
      tipo: 'chat',
    });
    expect(recebidas).toEqual([
      {
        contatoId: '123456789012345@lid',
        conteudo: { tipo: 'texto', texto: 'Olá' },
        correlacao: 'entrada-lid',
        recebidaEmMs: 1_000,
      },
    ]);
    await adapter.enviarMensagemAtendimento({
      versao: 1,
      idempotencia: 'menu-lid',
      lojaId: 'loja-a',
      contatoId: '123456789012345@lid',
      correlacaoOrigem: 'entrada-lid',
      finalidade: 'atendimento_solicitado',
      criadaEmMs: 1_000,
      conteudo: { tipo: 'texto', texto: 'Olá! 1 - Cardápio' },
    });
    expect(cliente.resolverNumeroRegistrado).not.toHaveBeenCalled();
    expect(cliente.enviarTexto).toHaveBeenCalledWith('123456789012345@lid', 'Olá! 1 - Cardápio', {
      linkPreview: false,
      sendSeen: false,
      verificarVigencia: expect.any(Function),
    });
  });

  it('bloqueia LID não observado e não o aceita no envio manual', async () => {
    const { adapter, cliente } = criarCenario();
    await deixarPronto(adapter, cliente);
    await expect(
      adapter.enviarMensagemAtendimento({
        versao: 1,
        idempotencia: 'menu-lid',
        lojaId: 'loja-a',
        contatoId: '123456789012@lid',
        correlacaoOrigem: 'entrada-lid',
        finalidade: 'atendimento_solicitado',
        criadaEmMs: 1_000,
        conteudo: { tipo: 'texto', texto: 'Olá' },
      }),
    ).rejects.toMatchObject({ codigo: 'TELEFONE_INVALIDO' });
    await expect(
      adapter.enviarMensagemManual({ telefone: '123456789012@lid', mensagem: 'Olá' }),
    ).rejects.toMatchObject({ codigo: 'TELEFONE_INVALIDO' });
    expect(cliente.enviarTexto).not.toHaveBeenCalled();
    expect(cliente.resolverNumeroRegistrado).not.toHaveBeenCalled();
  });

  it('descarta autorização reativa LID após reconexão', async () => {
    const { adapter, cliente } = criarCenario();
    await deixarPronto(adapter, cliente);
    cliente.emitirMensagemRecebida({
      corpo: 'Olá',
      correlacao: 'entrada-lid',
      possuiMidia: false,
      recebidaEmSegundos: 1,
      remetente: '123456789012@lid',
      tipo: 'chat',
    });
    await adapter.encerrar();
    await deixarPronto(adapter, cliente);
    await expect(
      adapter.enviarMensagemAtendimento({
        versao: 1,
        idempotencia: 'menu-lid',
        lojaId: 'loja-a',
        contatoId: '123456789012@lid',
        correlacaoOrigem: 'entrada-lid',
        finalidade: 'atendimento_solicitado',
        criadaEmMs: 1_000,
        conteudo: { tipo: 'texto', texto: 'Olá' },
      }),
    ).rejects.toMatchObject({ codigo: 'TELEFONE_INVALIDO' });
    expect(cliente.enviarTexto).not.toHaveBeenCalled();
  });
  it('não reinicia o navegador quando iniciar é repetido antes do QR', async () => {
    const { adapter, cliente, criarCliente } = criarCenario();
    await adapter.iniciar();
    await adapter.iniciar();
    expect(criarCliente).toHaveBeenCalledOnce();
    expect(cliente.inicializar).toHaveBeenCalledOnce();
  });

  it('não reexibe QR cuja conversão termina após o pareamento', async () => {
    let concluir: ((valor: string) => void) | undefined;
    const { adapter, cliente } = criarCenario({
      gerarQrDataUrl: () =>
        new Promise((resolve) => {
          concluir = resolve;
        }),
    });
    await adapter.iniciar();
    cliente.emitirQr('primeiro');
    cliente.emitirPronto();

    concluir?.('data:image/png;base64,atrasado');
    await Promise.resolve();

    expect(adapter.consultarStatus().estado).toBe('pronto');
    expect(adapter.consultarStatus()).not.toHaveProperty('qrDataUrl');
  });

  it.each(['sucesso', 'falha'])('ignora %s de conversão de QR substituído', async (resultado) => {
    let concluir: ((valor: string) => void) | undefined;
    let rejeitar: ((erro: Error) => void) | undefined;
    const { adapter, cliente } = criarCenario({
      gerarQrDataUrl: (qr) =>
        qr === 'novo'
          ? Promise.resolve('data:image/png;base64,novo')
          : new Promise((resolve, reject) => {
              concluir = resolve;
              rejeitar = reject;
            }),
    });
    await adapter.iniciar();
    cliente.emitirQr('antigo');
    cliente.emitirQr('novo');
    await Promise.resolve();

    if (resultado === 'sucesso') concluir?.('data:image/png;base64,antigo');
    else rejeitar?.(new Error('conversão expirada'));
    await Promise.resolve();

    expect(adapter.consultarStatus()).toMatchObject({
      estado: 'aguardando_qr',
      qrDataUrl: 'data:image/png;base64,novo',
    });
  });

  it('ignora eventos tardios após timeout até uma reconexão explícita', async () => {
    vi.useFakeTimers();
    const { adapter, cliente } = criarCenario();
    await adapter.iniciar();
    await vi.advanceTimersByTimeAsync(10_000);

    cliente.emitirPronto();
    cliente.emitirMensagemRecebida();
    cliente.emitirQr('tardio');
    await Promise.resolve();

    expect(adapter.consultarStatus()).toMatchObject({ estado: 'falhou', mensagensRecebidas: 0 });
    expect(adapter.consultarStatus()).not.toHaveProperty('qrDataUrl');
    await adapter.iniciar();
    cliente.emitirPronto();
    expect(adapter.consultarStatus().estado).toBe('pronto');
  });

  it('não cria navegador se encerrar durante a descoberta do executável', async () => {
    let concluir: ((valor: string) => void) | undefined;
    const executavel = new Promise<string>((resolve) => {
      concluir = resolve;
    });
    const resolverExecutavel = vi.fn(() => executavel);
    const { adapter, criarCliente } = criarCenario({
      resolverExecutavelNavegador: resolverExecutavel,
    });
    const inicio = adapter.iniciar();
    await vi.waitFor(() => {
      expect(resolverExecutavel).toHaveBeenCalledOnce();
    });

    await adapter.encerrar();
    concluir?.('C:/Chrome/chrome.exe');
    await inicio;

    expect(criarCliente).not.toHaveBeenCalled();
    expect(adapter.consultarStatus().estado).toBe('desconectado');
  });

  it('não envia se a sessão encerrar enquanto valida o destinatário', async () => {
    const { adapter, cliente } = criarCenario();
    let concluir: ((valor: string | null) => void) | undefined;
    const destinatario = new Promise<string | null>((resolve) => {
      concluir = resolve;
    });
    cliente.resolverNumeroRegistrado.mockReturnValueOnce(destinatario);
    await deixarPronto(adapter, cliente);
    const envio = adapter.enviarMensagemManual({ telefone: '31999999999', mensagem: 'Teste' });
    const rejeicao = expect(envio).rejects.toMatchObject({ codigo: 'CANAL_INDISPONIVEL' });

    await adapter.encerrar();
    concluir?.('5531999999999@c.us');

    await rejeicao;
    expect(cliente.enviarTexto).not.toHaveBeenCalled();
  });

  it('isola a sessão por loja e mantém uma única inicialização concorrente', async () => {
    const { adapter, cliente, criarCliente } = criarCenario();

    const [primeiro, segundo] = await Promise.all([adapter.iniciar(), adapter.iniciar()]);

    expect(primeiro.estado).toBe('iniciando');
    expect(segundo.estado).toBe('iniciando');
    expect(cliente.inicializar).toHaveBeenCalledOnce();
    expect(criarCliente).toHaveBeenCalledWith({
      clientId: 'vhub-operacao-ativa',
      diretorioSessoes: resolve('C:/Dados/vhub/whatsapp'),
      executavelNavegador: 'C:/Chrome/chrome.exe',
    });
  });

  it('publica QR como data URL sem expor o valor bruto no status', async () => {
    const { adapter, cliente } = criarCenario();
    const estados: string[] = [];
    adapter.observarStatus((status) => {
      estados.push(status.estado);
    });
    await adapter.iniciar();

    cliente.emitirQr('segredo-do-qr');
    await vi.waitFor(() => {
      expect(adapter.consultarStatus().qrDataUrl).toBeTruthy();
    });

    expect(adapter.consultarStatus()).toMatchObject({
      estado: 'aguardando_qr',
      qrDataUrl: 'data:image/png;base64,segredo-do-qr',
    });
    expect(JSON.stringify(adapter.consultarStatus())).not.toContain('"qr":"segredo-do-qr"');
    expect(estados).toContain('aguardando_qr');
  });

  it('contabiliza entrada sem ler ou publicar conteúdo e contato', async () => {
    const { adapter, cliente, avancarRelogio } = criarCenario();
    await deixarPronto(adapter, cliente);
    avancarRelogio(250);

    cliente.emitirMensagemRecebida();

    expect(adapter.consultarStatus()).toEqual({
      estado: 'pronto',
      mensagensRecebidas: 1,
      ultimaMensagemRecebidaEmMs: 1_250,
      atualizadoEmMs: 1_250,
    });
  });

  it('publica somente a mensagem individual normalizada para o atendimento', async () => {
    const { adapter, cliente } = criarCenario();
    const mensagens: unknown[] = [];
    adapter.observarMensagens((mensagem) => mensagens.push(mensagem));
    await deixarPronto(adapter, cliente);

    cliente.emitirMensagemRecebida();
    cliente.emitirMensagemRecebida({
      corpo: 'não deve entrar',
      correlacao: 'grupo-1',
      possuiMidia: false,
      recebidaEmSegundos: 1,
      remetente: '120363000000000000@g.us',
      tipo: 'chat',
    });

    expect(mensagens).toEqual([
      {
        contatoId: '5531999999999',
        conteudo: { tipo: 'texto', texto: 'Olá' },
        correlacao: 'false_5531999999999@c.us_EVENTO1',
        recebidaEmMs: 1_000,
      },
    ]);
    expect(adapter.consultarStatus().mensagensRecebidas).toBe(1);
  });

  it('publica o número conectado somente após o canal ficar pronto', async () => {
    const { adapter, cliente } = criarCenario();
    cliente.numeroConectado = '+5531999999999';

    await deixarPronto(adapter, cliente);

    expect(adapter.consultarStatus().numeroConectado).toBe('+5531999999999');
  });

  it.each([
    [
      'autenticação',
      (cliente: ClienteWhatsappFake) => {
        cliente.emitirFalhaAutenticacao();
      },
    ],
    [
      'desconexão',
      (cliente: ClienteWhatsappFake) => {
        cliente.emitirDesconexao();
      },
    ],
    [
      'rejeição interna da biblioteca',
      (cliente: ClienteWhatsappFake) => {
        cliente.emitirFalhaInterna();
      },
    ],
  ])('marca falha sanitizada após %s', async (_cenario, emitir) => {
    const { adapter, cliente } = criarCenario();
    await adapter.iniciar();

    emitir(cliente);

    expect(adapter.consultarStatus().estado).toBe('falhou');
    expect(adapter.consultarStatus().erro).toMatch(/WhatsApp/);
    expect(adapter.consultarStatus()).not.toHaveProperty('telefone');
  });

  it('valida registro e envia texto manual com opções seguras', async () => {
    const { adapter, cliente, avancarRelogio } = criarCenario();
    await deixarPronto(adapter, cliente);
    avancarRelogio(500);

    const resultado = await adapter.enviarMensagemManual({
      telefone: '(31) 99999-9999',
      mensagem: ' Mensagem de teste ',
    });

    expect(cliente.resolverNumeroRegistrado).toHaveBeenCalledWith('5531999999999@c.us');
    expect(cliente.enviarTexto).toHaveBeenCalledWith('5531999999999@c.us', 'Mensagem de teste', {
      linkPreview: false,
      sendSeen: false,
      verificarVigencia: expect.any(Function),
    });
    expect(resultado).toEqual({
      resultado: 'aceito_pelo_adapter',
      aceitoEmMs: 1_500,
      identificadorExterno: 'mensagem-externa',
    });
  });

  it.each(['telefone', 'lid'])('envia imagem com legenda ao contato %s', async (tipo) => {
    const diretorioMidias = await mkdtemp(join(tmpdir(), 'vhub-cardapio-'));
    const arquivoId = '123e4567-e89b-12d3-a456-426614174000.png';
    await writeFile(join(diretorioMidias, arquivoId), Buffer.from('imagem'));
    try {
      const { adapter, cliente } = criarCenario({ diretorioMidias });
      await deixarPronto(adapter, cliente);
      const contatoId = tipo === 'lid' ? '123456789012@lid' : '31999999999';
      if (tipo === 'lid')
        cliente.emitirMensagemRecebida({
          corpo: '1',
          correlacao: 'entrada-1',
          possuiMidia: false,
          recebidaEmSegundos: 1,
          remetente: contatoId,
          tipo: 'chat',
        });

      await adapter.enviarMensagemAtendimento({
        versao: 1,
        idempotencia: 'cardapio-1',
        lojaId: 'loja-a',
        contatoId,
        correlacaoOrigem: 'entrada-1',
        finalidade: 'atendimento_solicitado',
        criadaEmMs: 1_000,
        conteudo: { tipo: 'imagem', arquivoId, legenda: 'Cardápio de hoje' },
      });

      expect(cliente.enviarMidia).toHaveBeenCalledWith(
        tipo === 'lid' ? contatoId : '5531999999999@c.us',
        {
          dadosBase64: Buffer.from('imagem').toString('base64'),
          mime: 'image/png',
          nomeArquivo: arquivoId,
        },
        'Cardápio de hoje',
        { linkPreview: false, sendSeen: false, verificarVigencia: expect.any(Function) },
      );
    } finally {
      await rm(diretorioMidias, { recursive: true, force: true });
    }
  });

  it('bloqueia identificador de mídia fora do repositório controlado', async () => {
    const { adapter, cliente } = criarCenario({ diretorioMidias: 'C:/Dados/vhub/cardapio' });
    await deixarPronto(adapter, cliente);

    await expect(
      adapter.enviarMensagemAtendimento({
        versao: 1,
        idempotencia: 'cardapio-2',
        lojaId: 'loja-a',
        contatoId: '31999999999',
        correlacaoOrigem: 'entrada-2',
        finalidade: 'atendimento_solicitado',
        criadaEmMs: 1_000,
        conteudo: { tipo: 'imagem', arquivoId: '../segredo.png' },
      }),
    ).rejects.toMatchObject({ codigo: 'MIDIA_INVALIDA' });
    expect(cliente.enviarMidia).not.toHaveBeenCalled();
  });
  it('reconfere ciclo após carregar imagem e não envia conteúdo anterior ao MENU/Assumir', async () => {
    let liberar!: (midia: Awaited<ReturnType<typeof midias.carregarMidiaCardapio>>) => void;
    vi.spyOn(midias, 'carregarMidiaCardapio').mockImplementationOnce(
      () =>
        new Promise((r) => {
          liberar = r;
        }),
    );
    const { adapter, cliente } = criarCenario({ diretorioMidias: 'C:/Dados/vhub/cardapio' });
    await deixarPronto(adapter, cliente);
    let vigente = true;
    const envio = adapter.enviarMensagemAtendimento(
      {
        versao: 1,
        idempotencia: 'ciclo-velho',
        lojaId: 'loja-a',
        contatoId: '31999999999',
        correlacaoOrigem: 'entrada',
        finalidade: 'atendimento_solicitado',
        criadaEmMs: 1000,
        conteudo: { tipo: 'imagem', arquivoId: '123e4567-e89b-12d3-a456-426614174000.png' },
      },
      () => Promise.resolve(vigente),
    );
    const rejeicao = expect(envio).rejects.toMatchObject({ codigo: 'MENSAGEM_INVALIDA' });
    await vi.waitFor(() => {
      expect(midias.carregarMidiaCardapio).toHaveBeenCalled();
    });
    vigente = false;
    liberar({ dadosBase64: 'aW1hZ2Vt', mime: 'image/png', nomeArquivo: 'cardapio.png' });
    await rejeicao;
    expect(cliente.enviarMidia).not.toHaveBeenCalled();
    expect(cliente.enviarTexto).not.toHaveBeenCalled();
    expect(adapter.consultarStatus().estado).toBe('pronto');
  });

  it('não envia quando o telefone não está registrado', async () => {
    const cliente = new ClienteWhatsappFake();
    cliente.resolverNumeroRegistrado.mockResolvedValueOnce(null);
    const { adapter } = criarCenario({ cliente });
    await deixarPronto(adapter, cliente);

    await expect(
      adapter.enviarMensagemManual({ telefone: '31999999999', mensagem: 'Teste' }),
    ).rejects.toMatchObject({ codigo: 'NUMERO_SEM_WHATSAPP' });
    expect(cliente.enviarTexto).not.toHaveBeenCalled();
  });

  it('classifica falha após a chamada de envio como resultado indeterminado', async () => {
    const cliente = new ClienteWhatsappFake();
    cliente.enviarTexto.mockRejectedValueOnce(new Error('erro com dado externo'));
    const { adapter } = criarCenario({ cliente });
    await deixarPronto(adapter, cliente);

    await expect(
      adapter.enviarMensagemManual({ telefone: '31999999999', mensagem: 'Teste' }),
    ).rejects.toEqual(
      new FalhaWhatsappWeb(
        'RESULTADO_INDETERMINADO',
        'O resultado do envio é indeterminado; não tente novamente automaticamente.',
      ),
    );
    expect(cliente.enviarTexto).toHaveBeenCalledOnce();
  });

  it('limita a validação do destinatário sem chamar o envio', async () => {
    vi.useFakeTimers();
    const cliente = new ClienteWhatsappFake();
    cliente.resolverNumeroRegistrado.mockReturnValueOnce(new Promise(() => undefined));
    const { adapter } = criarCenario({ cliente });
    await deixarPronto(adapter, cliente);
    const envio = adapter.enviarMensagemManual({ telefone: '31999999999', mensagem: 'Teste' });
    const rejeicao = expect(envio).rejects.toMatchObject({
      codigo: 'FALHA_VALIDACAO_DESTINATARIO',
    });

    await vi.advanceTimersByTimeAsync(5_000);

    await rejeicao;
    expect(cliente.enviarTexto).not.toHaveBeenCalled();
    expect(adapter.consultarStatus().estado).toBe('pronto');
  });

  it('marca a sessão como falha quando o envio excede o limite', async () => {
    vi.useFakeTimers();
    const cliente = new ClienteWhatsappFake();
    cliente.enviarTexto.mockReturnValueOnce(new Promise(() => undefined));
    const { adapter } = criarCenario({ cliente });
    await deixarPronto(adapter, cliente);
    const envio = adapter.enviarMensagemManual({ telefone: '31999999999', mensagem: 'Teste' });
    const rejeicao = expect(envio).rejects.toMatchObject({ codigo: 'RESULTADO_INDETERMINADO' });

    await vi.advanceTimersByTimeAsync(5_000);

    await rejeicao;
    expect(adapter.consultarStatus().estado).toBe('falhou');
    await expect(adapter.encerrar()).resolves.toBeUndefined();
    expect(cliente.encerrar).toHaveBeenCalledOnce();
  });

  it('rejeita telefone e mensagem inválidos antes de consultar o canal', async () => {
    const { adapter, cliente } = criarCenario();
    await deixarPronto(adapter, cliente);

    await expect(
      adapter.enviarMensagemManual({ telefone: '123', mensagem: 'Teste' }),
    ).rejects.toMatchObject({ codigo: 'TELEFONE_INVALIDO' });
    await expect(
      adapter.enviarMensagemManual({ telefone: '31999999999', mensagem: '   ' }),
    ).rejects.toMatchObject({ codigo: 'MENSAGEM_INVALIDA' });
    expect(cliente.resolverNumeroRegistrado).not.toHaveBeenCalled();
  });

  it('encerra o navegador sem apagar a sessão', async () => {
    const { adapter, cliente } = criarCenario();
    await deixarPronto(adapter, cliente);

    await adapter.encerrar();

    expect(cliente.removerOuvintes).toHaveBeenCalledOnce();
    expect(cliente.encerrar).toHaveBeenCalledOnce();
    expect(adapter.consultarStatus()).toMatchObject({ estado: 'desconectado' });
  });

  it('ignora QR concluído depois do encerramento', async () => {
    let concluirQr: ((dataUrl: string) => void) | undefined;
    const { adapter, cliente } = criarCenario({
      gerarQrDataUrl: () =>
        new Promise<string>((resolver) => {
          concluirQr = resolver;
        }),
    });
    await adapter.iniciar();
    cliente.emitirQr('qr-atrasado');
    await adapter.encerrar();

    if (concluirQr) concluirQr('data:image/png;base64,atrasado');
    await Promise.resolve();

    expect(adapter.consultarStatus()).toMatchObject({ estado: 'desconectado' });
    expect(adapter.consultarStatus()).not.toHaveProperty('qrDataUrl');
  });

  it('falha de modo sanitizado quando a geração do QR é rejeitada', async () => {
    const { adapter, cliente } = criarCenario({
      gerarQrDataUrl: () => Promise.reject(new Error('QR bruto e conteúdo externo')),
    });
    await adapter.iniciar();

    cliente.emitirQr('segredo-do-qr');
    await vi.waitFor(() => {
      expect(adapter.consultarStatus().estado).toBe('falhou');
    });

    expect(adapter.consultarStatus().erro).toBe('Não foi possível gerar o QR Code.');
    expect(JSON.stringify(adapter.consultarStatus())).not.toContain('segredo-do-qr');
  });

  it('aplica limite de tempo sem reiniciar ou enviar automaticamente', async () => {
    vi.useFakeTimers();
    const { adapter, cliente } = criarCenario();
    await adapter.iniciar();

    await vi.advanceTimersByTimeAsync(10_000);

    expect(adapter.consultarStatus()).toMatchObject({ estado: 'falhou' });
    expect(cliente.inicializar).toHaveBeenCalledOnce();
    expect(cliente.enviarTexto).not.toHaveBeenCalled();
  });
});
