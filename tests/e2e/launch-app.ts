import { join } from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { _electron as electron, type ElectronApplication } from '@playwright/test';

// Perfis temporários pertencem somente à instância E2E que os criou.
const perfis = new WeakMap<ElectronApplication, string>();

export async function launchApp(): Promise<ElectronApplication> {
  const repoRoot = join(import.meta.dirname, '..', '..');
  const perfil = await mkdtemp(join(tmpdir(), 'vhub-e2e-'));
  const executavel = process.env['VHUB_E2E_EXECUTAVEL'];

  // Remove o modo Node herdado do IDE; ver troubleshooting/electron-run-as-node.md.
  const { ELECTRON_RUN_AS_NODE: _ignored, ...cleanEnv } = process.env;

  try {
    const app = await electron.launch({
      ...(executavel === undefined ? {} : { executablePath: executavel }),
      args: [
        ...(executavel === undefined ? [join(repoRoot, 'out/main/index.js')] : []),
        `--user-data-dir=${perfil}`,
      ],
      cwd: repoRoot,
      env: cleanEnv as Record<string, string>,
    });
    perfis.set(app, perfil);
    return app;
  } catch (erro) {
    await rm(perfil, { recursive: true, force: true });
    throw erro;
  }
}

export async function encerrarApp(app: ElectronApplication): Promise<void> {
  await app.close();
  const perfil = perfis.get(app);
  if (perfil !== undefined) {
    await rm(perfil, { recursive: true, force: true, maxRetries: 3 });
    perfis.delete(app);
  }
}
