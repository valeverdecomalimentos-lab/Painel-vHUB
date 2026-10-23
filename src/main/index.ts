import { join } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import { APPLICATION_INFO_CHANNEL, type ApplicationInfo } from '@contracts/application-info';
import { encerrarIntegracoes, registrarIntegracoes } from './registrar-integracoes';
import { registrarConfiguracaoIa } from './registrar-configuracao-ia';

const isDev = !app.isPackaged;
let encerramentoIniciado = false;
let integracoesEncerradas = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const janela = BrowserWindow.getAllWindows()[0];
    if (janela?.isMinimized()) janela.restore();
    janela?.focus();
  });

  void app.whenReady().then(() => {
    app.setAppUserModelId('com.valeverde.painelvhub');
    ipcMain.handle(APPLICATION_INFO_CHANNEL, (): ApplicationInfo => ({
      version: app.getVersion(),
    }));
    const diretorioUsuario = app.getPath('userData');
    registrarConfiguracaoIa(diretorioUsuario);
    registrarIntegracoes(diretorioUsuario);
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
  });
}

function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 640,
    icon: isDev
      ? join(app.getAppPath(), 'build', 'icon.png')
      : join(import.meta.dirname, '../renderer/icon.png'),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      // .cjs por exigência do sandbox: preload sandboxado não aceita ESM.
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      experimentalFeatures: false,
    },
  });

  window.on('ready-to-show', () => {
    window.show();
  });

  // §17: nenhuma navegação para fora do app. Link externo vai para o navegador do SO.
  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  const devServerUrl = process.env['ELECTRON_RENDERER_URL'];
  if (isDev && devServerUrl !== undefined) {
    void window.loadURL(devServerUrl);
  } else {
    void window.loadFile(join(import.meta.dirname, '../renderer/index.html'));
  }

  return window;
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', (evento) => {
  if (integracoesEncerradas) return;
  evento.preventDefault();
  if (encerramentoIniciado) return;
  encerramentoIniciado = true;
  void encerrarIntegracoes().then(
    () => {
      integracoesEncerradas = true;
      app.quit();
    },
    () => {
      dialog.showErrorBox(
        'Falha ao encerrar o WhatsApp',
        'O navegador não confirmou o encerramento. Confira os dispositivos conectados no celular antes de reconectar.',
      );
      app.exit(1);
    },
  );
});

// §17: bloqueia navegação e criação de webview a partir de qualquer conteúdo carregado.
app.on('web-contents-created', (_event, contents) => {
  contents.on('will-navigate', (event) => {
    event.preventDefault();
  });
  contents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });
});
