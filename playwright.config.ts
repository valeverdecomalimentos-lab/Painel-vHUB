import { defineConfig } from '@playwright/test';

/**
 * §43 E2E + Smoke. Dirige o app Electron empacotado via `_electron` do Playwright.
 * §45: aqui também moram os testes de caracterização do legado — o "antes"
 * contra o qual o comportamento novo é comparado.
 */
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: '**/*.electron.spec.ts',
  fullyParallel: false, // um único app desktop; paralelismo aqui gera flake
  workers: 1,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env['CI']
    ? [['github'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
});
