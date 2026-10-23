import { resolve } from 'node:path';
import { defineConfig, externalizeDepsPlugin } from 'electron-vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * §58 ELECTRON BOUNDARY — três bundles separados, três conjuntos de regras.
 * O renderer nunca recebe `nodeIntegration`; tudo passa pelo preload (§59).
 */
export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@shared': resolve('src/shared'),
        '@contracts': resolve('src/contracts'),
        '@domains': resolve('src/domains'),
        '@application': resolve('src/application'),
        '@infrastructure': resolve('src/infrastructure'),
      },
    },
    build: {
      sourcemap: true,
      rollupOptions: { input: { index: resolve('src/main/index.ts') } },
    },
  },

  preload: {
    plugins: [externalizeDepsPlugin({ exclude: ['zod'] })],
    resolve: {
      alias: {
        '@shared': resolve('src/shared'),
        '@contracts': resolve('src/contracts'),
      },
    },
    build: {
      sourcemap: true,
      rollupOptions: {
        input: { index: resolve('src/preload/index.ts') },
        // Preload em `sandbox: true` NÃO suporta ESM (limitação do Electron).
        // Como o package.json é `"type": "module"`, o formato CJS precisa da
        // extensão .cjs explícita — senão o Electron carrega como ESM e falha.
        output: { format: 'cjs', entryFileNames: '[name].cjs' },
      },
    },
  },

  renderer: {
    root: resolve('src/renderer'),
    publicDir: resolve('build'),
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': resolve('src/renderer'),
        '@contracts': resolve('src/contracts'),
        '@shared': resolve('src/shared'),
      },
    },
    build: {
      sourcemap: true,
      rollupOptions: { input: { index: resolve('src/renderer/index.html') } },
    },
    server: { port: 5173, strictPort: true },
  },
});
