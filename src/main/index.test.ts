import { beforeEach, describe, expect, it, vi } from 'vitest';

const cenario = vi.hoisted(() => ({
  eventos: new Map<string, (...args: unknown[]) => void>(),
  encerrar: vi.fn<() => Promise<void>>(),
  quit: vi.fn(),
  exit: vi.fn(),
  adquirirLock: vi.fn(() => true),
  whenReady: vi.fn(() => new Promise<void>(() => undefined)),
  mostrarErro: vi.fn(),
  janela: { isMinimized: vi.fn(() => true), restore: vi.fn(), focus: vi.fn() },
}));

vi.mock('electron', () => ({
  app: {
    isPackaged: true,
    requestSingleInstanceLock: cenario.adquirirLock,
    whenReady: cenario.whenReady,
    quit: cenario.quit,
    exit: cenario.exit,
    on: (nome: string, callback: (...args: unknown[]) => void) => {
      cenario.eventos.set(nome, callback);
    },
  },
  BrowserWindow: { getAllWindows: () => [cenario.janela] },
  dialog: { showErrorBox: cenario.mostrarErro },
  ipcMain: {},
  shell: {},
}));

vi.mock('./registrar-integracoes', () => ({
  encerrarIntegracoes: cenario.encerrar,
  registrarIntegracoes: vi.fn(),
}));

vi.mock('./registrar-configuracao-ia', () => ({ registrarConfiguracaoIa: vi.fn() }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  cenario.eventos.clear();
  cenario.adquirirLock.mockReturnValue(true);
  cenario.encerrar.mockResolvedValue();
});

describe('ciclo de vida do aplicativo', () => {
  it('aguarda encerrar integrações e impede dois encerramentos concorrentes', async () => {
    let concluir: (() => void) | undefined;
    const encerramento = new Promise<void>((resolve) => {
      concluir = resolve;
    });
    cenario.encerrar.mockReturnValue(encerramento);
    await import('./index');
    const evento = { preventDefault: vi.fn() };

    cenario.eventos.get('before-quit')?.(evento);
    cenario.eventos.get('before-quit')?.(evento);

    expect(evento.preventDefault).toHaveBeenCalledTimes(2);
    expect(cenario.encerrar).toHaveBeenCalledOnce();
    expect(cenario.quit).not.toHaveBeenCalled();
    concluir?.();
    await vi.waitFor(() => {
      expect(cenario.quit).toHaveBeenCalledOnce();
    });

    cenario.eventos.get('before-quit')?.(evento);
    expect(evento.preventDefault).toHaveBeenCalledTimes(2);
  });

  it('informa falha de encerramento sem expor dados da sessão', async () => {
    cenario.encerrar.mockRejectedValue(new Error('conteúdo privado da sessão'));
    await import('./index');

    cenario.eventos.get('before-quit')?.({ preventDefault: vi.fn() });

    await vi.waitFor(() => {
      expect(cenario.exit).toHaveBeenCalledWith(1);
    });
    expect(cenario.mostrarErro).toHaveBeenCalledOnce();
    expect(JSON.stringify(cenario.mostrarErro.mock.calls)).not.toContain('conteúdo privado');
  });

  it('não inicializa outra instância usando o mesmo perfil', async () => {
    cenario.adquirirLock.mockReturnValue(false);

    await import('./index');

    expect(cenario.quit).toHaveBeenCalledOnce();
    expect(cenario.whenReady).not.toHaveBeenCalled();
  });

  it('restaura e foca a janela ao abrir novamente o aplicativo', async () => {
    await import('./index');

    cenario.eventos.get('second-instance')?.();

    expect(cenario.janela.restore).toHaveBeenCalledOnce();
    expect(cenario.janela.focus).toHaveBeenCalledOnce();
  });
});
