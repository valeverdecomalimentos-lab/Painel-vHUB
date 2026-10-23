import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { expect, test, type ElectronApplication } from '@playwright/test';
import type { AxeResults } from 'axe-core';
import { encerrarApp, launchApp } from './launch-app';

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

let app: ElectronApplication;

test.beforeAll(async () => {
  app = await launchApp();
});

test.afterAll(async () => {
  await encerrarApp(app);
});

async function verificarAcessibilidade(): Promise<void> {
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
}
test(
  'a janela principal não tem violação de acessibilidade séria ou crítica',
  verificarAcessibilidade,
);

test('perfil, aparência e slots do cardápio não têm violação séria ou crítica', async () => {
  const window = await app.firstWindow();
  await window.getByRole('button', { name: 'Configurações', exact: true }).click();
  await expect(window.getByLabel('Nome da loja', { exact: true })).toBeVisible();
  await verificarAcessibilidade();
  await window.getByRole('button', { name: 'Aparência', exact: true }).click();
  await verificarAcessibilidade();
  await window.getByRole('button', { name: 'Cardápio', exact: true }).click();
  await window.getByRole('button', { name: 'Adicionar prato' }).click();
  await verificarAcessibilidade();
});
