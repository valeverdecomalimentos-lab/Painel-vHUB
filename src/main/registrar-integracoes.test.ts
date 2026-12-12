import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ATENDIMENTO_CONFIGURACAO_OBTER_CHANNEL,
  ATENDIMENTO_CONFIGURACAO_SALVAR_CHANNEL,
} from '@contracts/configuracao-atendimento';
import {
  CONSUMER_CREDENCIAL_OBTER_CHANNEL,
  CONSUMER_CREDENCIAL_SALVAR_CHANNEL,
} from '@contracts/configuracao-consumer';
import {
  CONSUMER_SINCRONIZAR_DRIVE_CHANNEL,
  CONSUMER_VALIDAR_RESTAURACAO_CHANNEL,
  WHATSAPP_DESCONECTAR_CHANNEL,
  WHATSAPP_ENVIAR_TESTE_CHANNEL,
  WHATSAPP_INICIAR_CHANNEL,
} from '@contracts/operacoes-integracoes';
import type { AdapterWhatsappWeb, StatusWhatsappWeb } from '@infrastructure/whatsapp';
import type { MensagemWhatsappRecebida } from '@infrastructure/whatsapp';
import type { MensagemSaidaAtendimento } from '@contracts/index';
import type * as IntegracoesWhatsapp from '@infrastructure/whatsapp';

const cenario = vi.hoisted(() => ({
  handlers: new Map<string, (evento: unknown, valor?: unknown) => unknown>(),
  instancias: [] as AdapterWhatsappWeb[],
  opcoes: [] as ConstructorParameters<typeof AdapterWhatsappWeb>[0][],
  iniciar: vi.fn<() => Promise<StatusWhatsappWeb>>(),
  encerrar: vi.fn<() => Promise<void>>(),
  observar: vi.fn(),
  pararObservacao: vi.fn(),
  pararMensagens: vi.fn(),
  aguardarHumanas: vi.fn<() => Promise<void>>(),
  enviarAtendimento: vi.fn<
    (mensagem: MensagemSaidaAtendimento) => Promise<{
      resultado: 'aceito_pelo_adapter';
      aceitoEmMs: number;
      identificadorExterno?: string;
    }>
  >(),
  receberMensagem: null as null | ((mensagem: MensagemWhatsappRecebida) => void),
  lojaAtiva: 'loja-a',
  diretorioUsuario: '',
  encerrarIntegracoes: null as null | (() => Promise<void>),
}));

vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  safeStorage: {
    decryptString: (valor: Buffer) => valor.toString('utf8'),
    encryptString: (valor: string) => Buffer.from(valor, 'utf8'),
    isEncryptionAvailable: () => true,
  },
  ipcMain: {
    handle: (canal: string, handler: (evento: unknown, valor?: unknown) => unknown) => {
      cenario.handlers.set(canal, handler);
    },
  },
}));

vi.mock('@infrastructure/whatsapp', async (importOriginal) => {
  const real = await importOriginal<typeof IntegracoesWhatsapp>();
  return {
    ...real,
    AdapterWhatsappWeb: class extends real.AdapterWhatsappWeb {
      constructor(opcoes: ConstructorParameters<typeof real.AdapterWhatsappWeb>[0]) {
        super(opcoes);
        cenario.instancias.push(this);
        cenario.opcoes.push(opcoes);
      }

      override iniciar = vi.fn(() => cenario.iniciar());
      override encerrar = vi.fn(() => cenario.encerrar());
      override observarStatus = vi.fn(() => {
        cenario.observar();
        return cenario.pararObservacao;
      });

      override observarMensagens = vi.fn(
        (observador: (mensagem: MensagemWhatsappRecebida) => void) => {
          cenario.receberMensagem = observador;
          return cenario.pararMensagens;
        },
      );

      override enviarMensagemAtendimento = vi.fn((mensagem: MensagemSaidaAtendimento) =>
        cenario.enviarAtendimento(mensagem),
      );
      override aguardarIntervencoesHumanas = () => cenario.aguardarHumanas();
    },
  };
});

const STATUS: StatusWhatsappWeb = {
  estado: 'pronto',
  mensagensRecebidas: 0,
  atualizadoEmMs: 1_000,
};

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  cenario.handlers.clear();
  cenario.instancias.length = 0;
  cenario.opcoes.length = 0;
  cenario.iniciar.mockResolvedValue(STATUS);
  cenario.encerrar.mockResolvedValue();
  cenario.aguardarHumanas.mockReset().mockResolvedValue();
  cenario.enviarAtendimento.mockResolvedValue({
    resultado: 'aceito_pelo_adapter',
    aceitoEmMs: 1_000,
    identificadorExterno: 'saida-teste',
  });
  cenario.receberMensagem = null;
  cenario.lojaAtiva = 'loja-a';
});

afterEach(async () => {
  await cenario.encerrarIntegracoes?.();
  cenario.encerrarIntegracoes = null;
  if (cenario.diretorioUsuario !== '') {
    await rm(cenario.diretorioUsuario, { recursive: true, force: true });
    cenario.diretorioUsuario = '';
  }
});

async function preparar() {
  const integracoes = await import('./registrar-integracoes');
  cenario.diretorioUsuario = await mkdtemp(join(tmpdir(), 'vhub-integracoes-'));
  integracoes.registrarIntegracoes(cenario.diretorioUsuario, {
    obterIdLojaAtiva: () => Promise.resolve(cenario.lojaAtiva),
  });
  cenario.encerrarIntegracoes = integracoes.encerrarIntegracoes;
  return integracoes;
}

async function invocar(canal: string, valor?: unknown): Promise<unknown> {
  const handler = cenario.handlers.get(canal);
  if (handler === undefined) throw new Error('Handler não registrado.');
  return await handler(undefined, valor);
}

describe('exclusão de comandos WhatsApp no processo principal', () => {
  it('guarda a credencial Consumer apenas no cofre da loja ativa', async () => {
    await preparar();

    expect(await invocar(CONSUMER_CREDENCIAL_OBTER_CHANNEL)).toMatchObject({
      ok: true,
      valor: { principalConfigurada: false },
    });
    expect(
      await invocar(CONSUMER_CREDENCIAL_SALVAR_CHANNEL, {
        fallback: { senha: 'senha-fallback', usuario: 'SYSDBA' },
        principal: { senha: 'senha-principal', usuario: 'SYSDBA' },
      }),
    ).toMatchObject({
      ok: true,
      valor: { fallbackConfigurado: true, principalConfigurada: true },
    });
  });

  it('persiste a configuração do menu somente para a loja ativa', async () => {
    await preparar();

    expect(await invocar(ATENDIMENTO_CONFIGURACAO_OBTER_CHANNEL)).toEqual({
      ok: true,
      valor: {
        cardapioImagem: null,
        cardapioTexto: '',
        publicacaoCardapio: null,
        configurada: false,
        nomeLoja: null,
      },
    });
    expect(
      await invocar(ATENDIMENTO_CONFIGURACAO_SALVAR_CHANNEL, { nomeLoja: 'Loja Real' }),
    ).toEqual({
      ok: true,
      valor: { configurada: true, nomeLoja: 'Loja Real' },
    });
    expect(await invocar(ATENDIMENTO_CONFIGURACAO_OBTER_CHANNEL)).toEqual({
      ok: true,
      valor: {
        cardapioImagem: null,
        cardapioTexto: '',
        publicacaoCardapio: null,
        configurada: true,
        nomeLoja: 'Loja Real',
      },
    });
  });

  it('rejeita duas conexões concorrentes sem criar outro adapter ou observador', async () => {
    let concluir: ((status: StatusWhatsappWeb) => void) | undefined;
    cenario.iniciar.mockReturnValue(
      new Promise((resolve) => {
        concluir = resolve;
      }),
    );
    await preparar();

    const primeira = invocar(WHATSAPP_INICIAR_CHANNEL, 'loja-a');
    await vi.waitFor(() => {
      expect(cenario.iniciar).toHaveBeenCalledOnce();
    });
    const segunda = await invocar(WHATSAPP_INICIAR_CHANNEL, 'loja-b');

    expect(segunda).toMatchObject({ ok: false, erro: { codigo: 'CANAL_INDISPONIVEL' } });
    expect(cenario.instancias).toHaveLength(1);
    expect(cenario.observar).toHaveBeenCalledOnce();
    expect(await invocar(WHATSAPP_DESCONECTAR_CHANNEL)).toMatchObject({ ok: false });
    expect(cenario.encerrar).not.toHaveBeenCalled();
    concluir?.(STATUS);
    expect(await primeira).toMatchObject({ ok: true });
  });

  it('não inicia outra conexão enquanto a desconexão aguarda o navegador', async () => {
    await preparar();
    await invocar(WHATSAPP_INICIAR_CHANNEL, 'loja-a');
    let concluir: (() => void) | undefined;
    cenario.encerrar.mockReturnValue(
      new Promise((resolve) => {
        concluir = resolve;
      }),
    );

    const desconexao = invocar(WHATSAPP_DESCONECTAR_CHANNEL);
    const inicio = await invocar(WHATSAPP_INICIAR_CHANNEL, 'loja-b');

    expect(inicio).toMatchObject({ ok: false });
    expect(cenario.instancias).toHaveLength(1);
    concluir?.();
    expect(await desconexao).toMatchObject({ ok: true });
    expect(cenario.encerrar).toHaveBeenCalledOnce();
  });

  it('aguarda operação em andamento ao fechar e recusa novos comandos', async () => {
    let concluir: ((status: StatusWhatsappWeb) => void) | undefined;
    cenario.iniciar.mockReturnValue(
      new Promise((resolve) => {
        concluir = resolve;
      }),
    );
    const integracoes = await preparar();
    const inicio = invocar(WHATSAPP_INICIAR_CHANNEL, 'loja-a');
    await vi.waitFor(() => {
      expect(cenario.iniciar).toHaveBeenCalledOnce();
    });

    const fim = integracoes.encerrarIntegracoes();
    expect(integracoes.encerrarIntegracoes()).toBe(fim);
    expect(cenario.encerrar).not.toHaveBeenCalled();
    for (const canal of [
      WHATSAPP_INICIAR_CHANNEL,
      WHATSAPP_DESCONECTAR_CHANNEL,
      WHATSAPP_ENVIAR_TESTE_CHANNEL,
    ]) {
      expect(await invocar(canal, 'loja-b')).toMatchObject({
        ok: false,
        erro: { mensagem: 'O aplicativo está encerrando.' },
      });
    }
    concluir?.(STATUS);
    await inicio;
    await fim;

    expect(cenario.encerrar).toHaveBeenCalledOnce();
    expect(cenario.pararObservacao).toHaveBeenCalledOnce();
  });

  it('drena a resposta aceita antes de encerrar o adapter e fechar o banco', async () => {
    let concluirEnvio:
      | ((valor: {
          resultado: 'aceito_pelo_adapter';
          aceitoEmMs: number;
          identificadorExterno: string;
        }) => void)
      | undefined;
    cenario.enviarAtendimento.mockReturnValueOnce(
      new Promise((resolve) => {
        concluirEnvio = resolve;
      }),
    );
    const integracoes = await preparar();
    await invocar(ATENDIMENTO_CONFIGURACAO_SALVAR_CHANNEL, { nomeLoja: 'Loja Real' });
    await invocar(WHATSAPP_INICIAR_CHANNEL);

    cenario.receberMensagem?.({
      contatoId: '5531999999999',
      conteudo: { tipo: 'texto', texto: 'Olá' },
      correlacao: 'entrada-encerramento',
      recebidaEmMs: 1_700_000_000_000,
    });
    await vi.waitFor(() => {
      expect(cenario.enviarAtendimento).toHaveBeenCalledOnce();
    });

    const encerramento = integracoes.encerrarIntegracoes();
    await Promise.resolve();
    expect(cenario.encerrar).not.toHaveBeenCalled();

    concluirEnvio?.({
      resultado: 'aceito_pelo_adapter',
      aceitoEmMs: 2_000,
      identificadorExterno: 'saida-final',
    });
    await encerramento;

    expect(cenario.pararMensagens).toHaveBeenCalledOnce();
    expect(cenario.encerrar).toHaveBeenCalledOnce();
  });

  it('falha da barreira humana ainda encerra navegador e propaga erro no fechamento', async () => {
    const integracoes = await preparar();
    await invocar(WHATSAPP_INICIAR_CHANNEL);
    cenario.aguardarHumanas.mockRejectedValue(new Error('falha sintética de registro'));
    await expect(integracoes.encerrarIntegracoes()).rejects.toThrow();
    expect(cenario.encerrar).toHaveBeenCalledOnce();
    cenario.encerrarIntegracoes = null;
  });
  it('falha da barreira humana não impede desconectar e tentar nova sessão manual', async () => {
    await preparar();
    await invocar(WHATSAPP_INICIAR_CHANNEL);
    cenario.aguardarHumanas.mockRejectedValueOnce(new Error('falha sintética de registro'));
    expect(await invocar(WHATSAPP_DESCONECTAR_CHANNEL)).toMatchObject({ ok: false });
    expect(cenario.encerrar).toHaveBeenCalledOnce();
    expect(await invocar(WHATSAPP_INICIAR_CHANNEL)).toMatchObject({ ok: true });
    expect(cenario.iniciar).toHaveBeenCalledTimes(2);
  });
  it('usa a loja ativa persistida e ignora identificador vindo do renderer', async () => {
    await preparar();
    expect(await invocar(WHATSAPP_INICIAR_CHANNEL, '../invalida')).toMatchObject({ ok: true });

    expect(cenario.encerrar).not.toHaveBeenCalled();
    expect(cenario.pararObservacao).not.toHaveBeenCalled();
    expect(cenario.instancias).toHaveLength(1);
    expect(cenario.opcoes).toEqual([
      {
        diretorioMidias: join(cenario.diretorioUsuario, 'midias-cardapio'),
        identificadorSessao: 'loja-a',
        diretorioSessoes: join(cenario.diretorioUsuario, 'sessoes-whatsapp'),
      },
    ]);
  });

  it('encerra a sessão anterior antes de trocar para outra loja ativa', async () => {
    await preparar();
    await invocar(WHATSAPP_INICIAR_CHANNEL);
    cenario.lojaAtiva = 'loja-b';

    expect(await invocar(WHATSAPP_INICIAR_CHANNEL)).toMatchObject({ ok: true });
    expect(cenario.encerrar).toHaveBeenCalledOnce();
    expect(cenario.instancias).toHaveLength(2);
    expect(cenario.opcoes.map((opcoes) => opcoes.identificadorSessao)).toEqual([
      'loja-a',
      'loja-b',
    ]);
  });

  it('libera exclusão após falha para permitir uma nova ação manual', async () => {
    await preparar();
    cenario.iniciar.mockRejectedValueOnce(new Error('Falha controlada'));

    expect(await invocar(WHATSAPP_INICIAR_CHANNEL, 'loja-a')).toMatchObject({
      ok: false,
      erro: { codigo: 'FALHA_INICIALIZACAO', mensagem: 'Não foi possível iniciar o WhatsApp.' },
    });
    expect(await invocar(WHATSAPP_INICIAR_CHANNEL, 'loja-a')).toMatchObject({ ok: true });

    expect(cenario.iniciar).toHaveBeenCalledTimes(2);
    expect(cenario.instancias).toHaveLength(1);
  });

  it('reutiliza o adapter da sessão operacional ao solicitar conexão novamente', async () => {
    await preparar();
    await invocar(WHATSAPP_INICIAR_CHANNEL);

    expect(await invocar(WHATSAPP_INICIAR_CHANNEL)).toMatchObject({ ok: true });
    expect(cenario.iniciar).toHaveBeenCalledTimes(2);
    expect(cenario.instancias).toHaveLength(1);
    expect(cenario.encerrar).not.toHaveBeenCalled();
  });
});

describe('contrato do snapshot Consumer', () => {
  it('registra o canal de snapshot e recusa entrada inválida antes de baixar', async () => {
    await preparar();

    expect(await invocar(CONSUMER_SINCRONIZAR_DRIVE_CHANNEL, '')).toMatchObject({
      ok: false,
      erro: { codigo: 'FALHA_SNAPSHOT_DRIVE' },
    });
  });

  it('recusa restauração sem snapshot local preparado', async () => {
    await preparar();

    expect(await invocar(CONSUMER_VALIDAR_RESTAURACAO_CHANNEL)).toMatchObject({
      ok: false,
      erro: { codigo: 'FALHA_RESTAURACAO_CONSUMER' },
    });
  });
});
