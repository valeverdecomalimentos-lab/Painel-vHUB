#!/usr/bin/env node
/**
 * Lançador do electron-vite que remove `ELECTRON_RUN_AS_NODE` do ambiente.
 *
 * Ver `docs/troubleshooting/electron-run-as-node.md`. Resumo: a extensão do
 * VS Code exporta essa variável nos terminais integrados, e com ela o binário
 * do Electron roda como Node puro — sem `app`, sem janela, e com o módulo
 * `electron` resolvendo vazio. O erro que aparece fala de export do módulo
 * `electron`, ou seja, aponta para o lugar errado.
 *
 * Sem este lançador, `npm run dev` falha para qualquer pessoa com o VS Code
 * aberto. O E2E já se protegia disso; o dev não — e o dev é o primeiro comando
 * que alguém roda no projeto.
 *
 * Uso: node scripts/electron-vite.mjs <dev|preview|build> [args...]
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BIN = join(PROJECT_ROOT, 'node_modules/electron-vite/bin/electron-vite.js');

if (!existsSync(BIN)) {
  console.error('electron-vite nao encontrado em node_modules. Rode `npm ci`.');
  process.exit(1);
}

const { ELECTRON_RUN_AS_NODE: removida, ...env } = process.env;

if (removida !== undefined) {
  console.log(
    '[electron-vite] ELECTRON_RUN_AS_NODE=%s removida do ambiente ' +
      '(ver docs/troubleshooting/electron-run-as-node.md)',
    removida,
  );
}

const child = spawn(process.execPath, [BIN, ...process.argv.slice(2)], {
  cwd: PROJECT_ROOT,
  env,
  stdio: 'inherit',
});

child.on('exit', (code, signal) => {
  // Propaga o sinal como o shell faria, para Ctrl+C encerrar de verdade.
  if (signal !== null) process.kill(process.pid, signal);
  process.exit(code ?? 0);
});
