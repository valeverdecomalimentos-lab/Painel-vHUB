import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';
import type { AxeResults } from 'axe-core';

/**
 * §51 UI + §91 requisitos não funcionais.
 *
 * Acessibilidade como quality gate, não como boa intenção. O ADR-0003 escolheu
 * shadcn/ui em parte porque ele herda acessibilidade do Radix — este teste é o
 * que impede essa justificativa de virar promessa vazia.
 *
 * Nota de implementação: `@axe-core/playwright` NÃO funciona aqui — ele chama
 * `browserContext.newPage()`, que o Electron não suporta ("Protocol error
 * (Target.createTarget): Not supported"). A saída é injetar o `axe-core` puro
 * na página e rodá-lo lá dentro.
 */

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve('axe-core'), 'utf8');
const repoRoot = join(import.meta.dirname, '..', '..');

let app: ElectronApplication;

test.beforeAll(async () => {
  // Ver docs/troubleshooting/electron-run-as-node.md.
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

test('a janela principal não tem violação de acessibilidade séria ou crítica', async () => {
  const window = await app.firstWindow();
  await window.waitForSelector('#root');

  await window.evaluate(axeSource);

  const results = (await window.evaluate(async () => {
    const axe = (globalThis as { axe?: { run: (ctx: unknown, opts: unknown) => Promise<unknown> } })
      .axe;
    if (axe === undefined) throw new Error('axe-core não foi injetado na página');
    return await axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
  })) as AxeResults;

  const blocking = results.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );

  // Sem isto, o relatório de falha vira um blob de JSON ilegível.
  const report = blocking
    .map(
      (v) => `  [${String(v.impact)}] ${v.id}: ${v.help} — ${String(v.nodes.length)} elemento(s)`,
    )
    .join('\n');

  expect(blocking, `Violações de acessibilidade:\n${report}`).toHaveLength(0);
});
