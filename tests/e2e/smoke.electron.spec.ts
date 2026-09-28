import { expect, test, type ElectronApplication } from '@playwright/test';
import { launchApp } from './launch-app';

/**
 * §43 SMOKE — o app sobe, a janela renderiza e a fronteira do §58 está de pé.
 *
 * Este teste é a prova de que a cadeia inteira funciona:
 * electron-vite → main ESM → preload CJS sandboxado → contextBridge → React.
 * Se ele quebrar, nada mais importa.
 */

let app: ElectronApplication;

test.beforeAll(async () => {
  app = await launchApp();
});

test.afterAll(async () => {
  await app.close();
});

test('a janela principal abre e renderiza o app', async () => {
  const window = await app.firstWindow();
  await expect(window.locator('#root')).not.toBeEmpty();
  await expect(window.getByRole('heading', { level: 1, name: 'Visão geral' })).toBeVisible();
});

test('§58 — o renderer não tem acesso a Node', async () => {
  const window = await app.firstWindow();

  const nodeGlobals = await window.evaluate(() => ({
    require: typeof (globalThis as Record<string, unknown>)['require'],
    process: typeof (globalThis as Record<string, unknown>)['process'],
    module: typeof (globalThis as Record<string, unknown>)['module'],
  }));

  expect(nodeGlobals).toEqual({
    require: 'undefined',
    process: 'undefined',
    module: 'undefined',
  });
});

test('§59 — a ponte do preload expõe apenas a API contratada', async () => {
  const window = await app.firstWindow();

  const bridge = await window.evaluate(() => {
    const api = (globalThis as Record<string, unknown>)['painel'];
    return {
      exists: api !== undefined,
      keys: api === undefined ? [] : Object.keys(api as object).sort(),
    };
  });

  expect(bridge.exists).toBe(true);
  // Se esta lista crescer, é porque alguém expôs algo sem contrato (§59).
  expect(bridge.keys).toEqual(['applicationInfo']);
});

test('§17 — o preload sandboxado carregou de fato', async () => {
  /*
   * O Electron 43 não expõe API pública para ler de volta as webPreferences,
   * então a asserção aqui é comportamental — e prova mais que ler config:
   *
   *  - `window.painel` só existe se o contextBridge rodou;
   *  - o contextBridge só roda se contextIsolation estiver ligado;
   *  - o preload só carrega sob `sandbox: true` se for CommonJS (.cjs).
   *
   * Ou seja: se este teste passa, a cadeia inteira do §17/§58 está de pé.
   * Se alguém quebrar o formato do preload, ele fica vermelho aqui.
   */
  const window = await app.firstWindow();

  const applicationInfo = await window.evaluate(async () => {
    const api = (globalThis as Record<string, unknown>)['painel'] as
      { applicationInfo?: () => Promise<unknown> } | undefined;
    return api?.applicationInfo?.();
  });

  expect(applicationInfo).toEqual({ version: expect.any(String) });

  const windowCount = await app.evaluate(
    ({ BrowserWindow }) => BrowserWindow.getAllWindows().length,
  );
  expect(windowCount).toBe(1);
});

test('a navegação por teclado direciona o foco para o conteúdo selecionado', async () => {
  const window = await app.firstWindow();
  const botaoAtendimento = window.getByRole('button', { name: 'Atendimento' });

  await botaoAtendimento.focus();
  await botaoAtendimento.press('Enter');

  await expect(window.getByRole('heading', { level: 1, name: 'Atendimento' })).toBeFocused();
  await expect(botaoAtendimento).toHaveAttribute('aria-current', 'page');
  const atalhoConteudo = window.getByRole('link', { name: 'Pular para o conteúdo principal' });

  await expect(atalhoConteudo).toHaveAttribute('href', '#conteudo-principal');
  await atalhoConteudo.focus();
  await atalhoConteudo.press('Enter');

  await expect(window.getByRole('main')).toBeFocused();
});
