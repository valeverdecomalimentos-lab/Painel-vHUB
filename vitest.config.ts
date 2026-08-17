import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

/**
 * §43 PIRÂMIDE DE TESTES — este config cobre Unit, Integration e Contract.
 * E2E é Playwright (`npm run test:e2e`), fora daqui.
 *
 * Thresholds de cobertura NÃO são globais de propósito (§81: "não perseguir
 * métricas por vaidade"). A exigência é alta onde o §43 manda testar — regra
 * de negócio — e ausente na camada de composição, onde cobertura mede pouco.
 */
export default defineConfig({
  resolve: {
    alias: {
      '@shared': resolve('src/shared'),
      '@contracts': resolve('src/contracts'),
      '@domains': resolve('src/domains'),
      '@application': resolve('src/application'),
      '@infrastructure': resolve('src/infrastructure'),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts', 'src/**/*.test.ts'],
    exclude: ['tests/e2e/**', 'node_modules/**', 'out/**'],
    clearMocks: true,
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html'],
      reportsDirectory: 'coverage',
      include: ['src/**/*.ts'],
      exclude: ['src/main/**', 'src/preload/**', 'src/renderer/**', '**/index.ts', '**/*.d.ts'],
      thresholds: {
        'src/domains/**': { statements: 90, branches: 85, functions: 90, lines: 90 },
        'src/application/**': { statements: 80, branches: 75, functions: 80, lines: 80 },
      },
    },
  },
});
