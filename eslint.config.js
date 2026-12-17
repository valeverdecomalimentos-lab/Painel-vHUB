// @ts-check
/**
 * BARREIRAS ARQUITETURAIS — Códice §10
 *
 *   "Não confie apenas na disciplina do programador ou da IA.
 *    Se uma regra arquitetural é importante, transforme-a em uma regra automatizada."
 *
 * Camada 1 (esta): feedback instantâneo no editor e a cada save.
 * Camada 2: dependency-cruiser (`npm run arch:check`) — pega import dinâmico,
 *           ciclos e arquivos órfãos que o ESLint não vê.
 *
 * A direção de dependência do §57 é lei:
 *
 *        renderer   preload            main
 *             \        |               /
 *              \       |    infrastructure
 *               \      |     /       |
 *                \     |    /   application
 *                 \    |   /       /
 *                    contracts    /
 *                        |       /
 *                     domains
 *                        |
 *                      shared
 */
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import boundaries from 'eslint-plugin-boundaries';
import importX from 'eslint-plugin-import-x';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import reactHooks from 'eslint-plugin-react-hooks';
import prettier from 'eslint-config-prettier';

/** Camadas puras: nunca podem tocar em runtime concreto. */
const FORBIDDEN_IN_PURE_LAYERS = [
  'electron',
  'electron/*',
  'react',
  'react-dom',
  'react/*',
  'node:*',
  'fs',
  'path',
  'os',
  'crypto',
  'child_process',
  'http',
  'https',
  'whatsapp-web.js',
  'puppeteer',
  'xlsx',
  'pdf-parse',
  'googleapis',
  'pino',
];

export default tseslint.config(
  {
    ignores: [
      'node_modules/**',
      'out/**',
      'dist/**',
      'release/**',
      'coverage/**',
      'playwright-report/**',
      'teste/**',
      'botcobrança/**',
      '.knowledge/**',
      'docs/**',
      '*.config.js',
      '.dependency-cruiser.cjs',
      'src/renderer/components/ui/**', // código do registry shadcn — revisado no PR
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,

  {
    languageOptions: {
      parserOptions: {
        // Projetos explícitos em vez de `projectService`: o tsconfig raiz é só
        // um arquivo de referências (files: []), e o service não resolve os
        // specs de E2E através dele.
        project: ['./tsconfig.node.json', './tsconfig.web.json', './tsconfig.e2e.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      boundaries,
      'import-x': importX,
    },
    settings: {
      'boundaries/include': ['src/**/*'],
      // Camadas modulares (§9): cada subpasta é um módulo com fronteira própria.
      // Camadas planas: a pasta inteira é um elemento só.
      'boundaries/elements': [
        { type: 'domains', pattern: 'src/domains/*' },
        { type: 'application', pattern: 'src/application/*' },
        { type: 'infrastructure', pattern: 'src/infrastructure/*' },
        { type: 'contracts', pattern: 'src/contracts' },
        { type: 'shared', pattern: 'src/shared' },
        { type: 'main', pattern: 'src/main' },
        { type: 'preload', pattern: 'src/preload' },
        { type: 'renderer', pattern: 'src/renderer' },
      ],
      // import-x v4: interface de resolver nova (`resolver-next`).
      'import-x/resolver-next': [
        createTypeScriptImportResolver({
          alwaysTryTypes: true,
          project: ['tsconfig.node.json', 'tsconfig.web.json', 'tsconfig.e2e.json'],
          noWarnOnMultipleProjects: true,
        }),
      ],
    },
    rules: {
      // ─── §57 DEPENDENCY DIRECTION + §7 EXTERNOS PROIBIDOS ────────────────
      // API v7: uma única regra `dependencies` substitui element-types,
      // external, no-private e entry-point. Políticas: a ÚLTIMA que casa vence.
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          checkAllOrigins: true,
          message:
            '§57 violado: {{from.element.type}} não pode depender de {{target.element.type}}.',
          policies: [
            // Base: pacotes npm e builtins de Node liberados; o cerco vem depois.
            {
              allow: [
                { to: { module: { origin: 'external' } } },
                { to: { module: { origin: 'core' } } },
              ],
            },

            // ── Direção de dependência entre camadas (§57) ──
            {
              from: { element: { type: 'shared' } },
              allow: [{ to: { element: { type: 'shared' } } }],
            },
            {
              from: { element: { type: 'domains' } },
              allow: [{ to: { element: { type: ['shared', 'domains'] } } }],
            },
            {
              from: { element: { type: 'contracts' } },
              allow: [{ to: { element: { type: ['shared', 'domains', 'contracts'] } } }],
            },
            {
              from: { element: { type: 'application' } },
              allow: [
                { to: { element: { type: ['shared', 'domains', 'contracts', 'application'] } } },
              ],
            },
            {
              from: { element: { type: 'infrastructure' } },
              allow: [
                {
                  to: { element: { type: ['shared', 'domains', 'contracts', 'infrastructure'] } },
                },
              ],
            },
            // Composition root: vê tudo menos a UI.
            {
              from: { element: { type: 'main' } },
              allow: [
                {
                  to: {
                    element: {
                      type: [
                        'shared',
                        'domains',
                        'contracts',
                        'application',
                        'infrastructure',
                        'main',
                      ],
                    },
                  },
                },
              ],
            },
            // §58: a ponte só transporta contratos.
            {
              from: { element: { type: 'preload' } },
              allow: [{ to: { element: { type: ['shared', 'contracts', 'preload'] } } }],
            },
            // §58: renderer não enxerga domínio, caso de uso nem infraestrutura.
            {
              from: { element: { type: 'renderer' } },
              allow: [{ to: { element: { type: ['shared', 'contracts', 'renderer'] } } }],
            },

            // ── §56: nas camadas modulares, entra-se pela porta da frente ──
            {
              disallow: [
                { to: { element: { type: ['domains', 'application', 'infrastructure'] } } },
              ],
              message:
                '§56 violado: importe pelo entrypoint público (index.ts) do módulo, ' +
                'não por caminho interno.',
            },
            {
              allow: [
                {
                  to: {
                    element: {
                      type: ['domains', 'application', 'infrastructure'],
                      fileInternalPath: 'index.ts',
                    },
                  },
                },
              ],
            },

            // ── §7: o cerco final. Camada pura não toca runtime concreto ──
            {
              from: { element: { type: ['shared', 'domains', 'contracts', 'application'] } },
              disallow: FORBIDDEN_IN_PURE_LAYERS.map((source) => ({
                to: { module: { source } },
              })),
              message:
                '§7 violado: camada pura (domains/application/contracts/shared) não pode ' +
                'importar runtime concreto. Abstraia atrás de um contrato em src/contracts/ ' +
                'e implemente o adapter em src/infrastructure/.',
            },
            // §58: renderer sem Node/Electron.
            {
              from: { element: { type: 'renderer' } },
              disallow: [
                { to: { module: { origin: 'core' } } },
                { to: { module: { origin: 'external', source: 'electron' } } },
              ],
              message:
                '§58 violado: o renderer não tem acesso ao Node/Electron. ' +
                'Use a API exposta pelo preload.',
            },
          ],
        },
      ],

      // ─── §11 TIPAGEM ─────────────────────────────────────────────────────
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unsafe-assignment': 'error',
      '@typescript-eslint/no-unsafe-member-access': 'error',
      '@typescript-eslint/no-unsafe-call': 'error',
      '@typescript-eslint/no-unsafe-return': 'error',
      '@typescript-eslint/no-unsafe-argument': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      // Prefixo `_` marca descarte intencional (ex.: omitir chave em destructuring).
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],

      // ─── §40 ERROS: proibido engolir exception ───────────────────────────
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/only-throw-error': 'error',
      'no-empty': ['error', { allowEmptyCatch: false }],

      // ─── §54 GOD OBJECT ──────────────────────────────────────────────────
      'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
      'max-depth': ['error', 4],
      'max-params': ['error', 4],
      complexity: ['error', 12],

      // ─── §10 CICLOS E IMPORTS ────────────────────────────────────────────
      'import-x/no-cycle': ['error', { maxDepth: Infinity }],
      'import-x/no-self-import': 'error',
      'import-x/no-useless-path-segments': 'error',

      // ─── §68 NO SILENT DEBT: TODO sem registro é erro ────────────────────
      // `location: 'start'` é obrigatório aqui: o código é comentado em português,
      // e "todo/toda/todos" aparece em texto normal o tempo inteiro. Com
      // 'anywhere', a regra acusaria "afeta todo o módulo" e seria desligada em
      // uma semana — e aí o §68 deixaria de ser aplicado de verdade.
      'no-warning-comments': [
        'error',
        { terms: ['todo:', 'todo ', 'fixme', 'hack', 'xxx'], location: 'start' },
      ],

      // ─── §17 SEGURANÇA ───────────────────────────────────────────────────
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-console': 'error', // §38: use o logger estruturado, não console
    },
  },

  // Scripts de tooling (.mjs) ficam fora dos projetos TS de propósito: são
  // utilitários de build/hook, não código do produto. Linta sem type-checking.
  {
    files: ['**/*.mjs'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        URL: 'readonly',
      },
    },
    rules: {
      'no-console': 'off',
      'max-lines-per-function': 'off',
    },
  },

  // Renderer: React.
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
    },
  },

  // Testes: relaxamentos justificados (§11 "salvo exceção formalmente justificada").
  {
    files: ['tests/**/*.ts', '**/*.test.ts', '**/*.spec.ts'],
    rules: {
      'max-lines': 'off',
      'max-lines-per-function': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      'boundaries/element-types': 'off',
    },
  },

  // Camada de composição: precisa de console antes do logger existir.
  {
    files: ['src/main/index.ts'],
    rules: { 'no-console': 'off' },
  },

  prettier,
);
