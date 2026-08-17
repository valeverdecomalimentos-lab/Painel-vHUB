import { join } from 'node:path';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';

/**
 * §43 SMOKE — o app sobe, a janela renderiza e a fronteira do §58 está de pé.
 *
 * Este teste é a prova de que a cadeia inteira funciona:
 * electron-vite → main ESM → preload CJS sandboxado → contextBridge → React.
 * Se ele quebrar, nada mais importa.
 */

const repoRoot = join(import.meta.dirname, '..', '..');

let app: ElectronApplication;

test.beforeAll(async () => {
  /*
   * `ELECTRON_RUN_AS_NODE` faz o binário do Electron rodar como Node puro — sem
   * app, sem janela, com o módulo `electron` vazio. Alguns ambientes de editor
   * (a extensão do VS Code, por exemplo) exportam essa variável, o que faz o E2E
   * falhar com erros enganosos sobre exports do módulo `electron`.
   * Limpar aqui é obrigatório, não conveniência.
   */
  const { ELECTRON_RUN_AS_NODE: _ignored, ...cleanEnv } = process.env;

  app = await electron.launch({
    args: [join(repoRoot, 'out/main/index.js')],
    cwd: repoRoot,
    env: cleanEnv as Record<string, string>,
  });
});

test.afterAll(async () => {
  await app.close();
});

test('a janela principal abre e renderiza o app', async () => {
  const window = await app.firstWindow();
  await expect(window.locator('#root')).not.toBeEmpty();
  await expect(window.getByRole('heading', { name: 'Painel vHUB' })).toBeVisible();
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
  expect(bridge.keys).toEqual(['version']);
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

  const version = await window.evaluate(() => {
    const api = (globalThis as Record<string, unknown>)['painel'] as
      { version?: unknown } | undefined;
    return api?.version;
  });

  expect(typeof version).toBe('string');

  const windowCount = await app.evaluate(
    ({ BrowserWindow }) => BrowserWindow.getAllWindows().length,
  );
  expect(windowCount).toBe(1);
});
