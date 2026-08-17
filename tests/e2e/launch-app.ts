import { join } from 'node:path';
import { _electron as electron, type ElectronApplication } from '@playwright/test';

/**
 * Sobe o app empacotado para os testes E2E.
 *
 * Existe para não repetir o preparo do ambiente em cada spec: a remoção de
 * `ELECTRON_RUN_AS_NODE` é uma correção de segurança do ambiente, e correção
 * duplicada é correção que um dia diverge (§64).
 *
 * Ver `docs/troubleshooting/electron-run-as-node.md`.
 */
export async function launchApp(): Promise<ElectronApplication> {
  const repoRoot = join(import.meta.dirname, '..', '..');

  // `ELECTRON_RUN_AS_NODE` faz o binário do Electron rodar como Node puro — sem
  // app, sem janela, com o módulo `electron` vazio. A extensão do VS Code
  // exporta essa variável nos terminais integrados. Limpar é obrigatório.
  const { ELECTRON_RUN_AS_NODE: _ignored, ...cleanEnv } = process.env;

  return await electron.launch({
    args: [join(repoRoot, 'out/main/index.js')],
    cwd: repoRoot,
    env: cleanEnv as Record<string, string>,
  });
}
