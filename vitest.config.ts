import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * §43 PIRÂMIDE DE TESTES — Unit, Integration e Contract. E2E é Playwright.
 *
 * Dois projetos, porque a barreira do §58 vale também para os testes: teste de
 * camada pura roda em `node` e não enxerga DOM; teste de componente roda em
 * `jsdom`. Um ambiente único deixaria um teste de domínio usar `document` sem
 * ninguém perceber.
 *
 * Thresholds NÃO são globais de propósito (§81: "não perseguir métricas por
 * vaidade"). Exigência alta onde o §43 manda testar — regra de negócio — e
 * ausente na camada de composição, onde cobertura mede pouco.
 */

const alias = {
  '@': resolve('src/renderer'),
  '@shared': resolve('src/shared'),
  '@contracts': resolve('src/contracts'),
  '@domains': resolve('src/domains'),
  '@application': resolve('src/application'),
  '@infrastructure': resolve('src/infrastructure'),
};

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: 'node',
          environment: 'node',
          include: ['tests/**/*.test.ts', 'src/**/*.test.ts', 'scripts/**/*.test.mjs'],
          exclude: ['tests/e2e/**', 'src/renderer/**', 'node_modules/**', 'out/**'],
          clearMocks: true,
          restoreMocks: true,
        },
      },
      {
        plugins: [react()],
        resolve: { alias },
        test: {
          name: 'renderer',
          environment: 'jsdom',
          include: ['src/renderer/**/*.test.{ts,tsx}'],
          setupFiles: ['./tests/setup-renderer.ts'],
          clearMocks: true,
          restoreMocks: true,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html'],
      reportsDirectory: 'coverage',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/main/**',
        'src/preload/**',
        'src/renderer/components/ui/**',
        '**/index.ts',
        '**/*.d.ts',
      ],
      thresholds: {
        'src/domains/**': { statements: 90, branches: 85, functions: 90, lines: 90 },
        'src/application/**': { statements: 80, branches: 75, functions: 80, lines: 80 },
      },
    },
  },
});
