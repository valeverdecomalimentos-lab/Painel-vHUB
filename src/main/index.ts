import { join } from 'node:path';
import { app, BrowserWindow, shell } from 'electron';

/**
 * Composition root do processo main.
 *
 * ESTE ARQUIVO É O SECURITY BASELINE DO §17 + §58, em forma executável.
 * Ele não contém regra de negócio e não deve conter — Fase 1 é Discovery (§101).
 *
 * Cada flag abaixo é um requisito do Códice, não uma preferência:
 *   contextIsolation: true   → §17 context isolation
 *   sandbox: true            → §17 sandbox
 *   nodeIntegration: false   → §58 "o renderer não deve ter acesso irrestrito ao Node"
 *   webSecurity: true        → §17 CSP
 *
 * Nenhuma dessas linhas pode ser afrouxada sem um ADR.
 */

const isDev = !app.isPackaged;

function createMainWindow(): BrowserWindow {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 640,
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

void app.whenReady().then(() => {
  createMainWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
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
