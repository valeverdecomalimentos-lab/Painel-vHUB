/**
 * BARREIRAS ARQUITETURAIS — camada 2 (Códice §10).
 *
 * O ESLint dá feedback instantâneo mas só enxerga `import` estático.
 * O dependency-cruiser é o gate de CI: pega import dinâmico, ciclos profundos,
 * arquivos órfãos, dependências não declaradas e as regras de nomenclatura
 * dos §52 e §53 que nenhum linter de tipos cobre.
 *
 * `npm run arch:check`  → falha o build
 * `npm run arch:graph`  → gera o grafo do §62
 */
module.exports = {
  forbidden: [
    // ─── §10 / §57 ─────────────────────────────────────────────────────────
    {
      name: 'no-circular',
      severity: 'error',
      comment:
        '§10: dependência circular. Extraia a abstração comum para src/shared ou src/contracts.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'domain-is-pure',
      severity: 'error',
      comment:
        '§7: o domínio não pode depender de Electron, filesystem, banco, HTTP, IA ou SDK externo. ' +
        'Abstraia atrás de um contrato.',
      from: { path: '^src/domains' },
      to: {
        path: '^(src/(infrastructure|main|preload|renderer|application))|^node_modules',
        pathNot: '^node_modules/(zod)($|/)',
      },
    },
    {
      name: 'application-has-no-adapters',
      severity: 'error',
      comment: '§57: casos de uso falam com ports (src/contracts), nunca com adapters concretos.',
      from: { path: '^src/application' },
      to: { path: '^src/(infrastructure|main|preload|renderer)' },
    },
    {
      name: 'contracts-are-leaves',
      severity: 'error',
      comment: '§12: um contrato só conhece domínio e kernel. Se precisa de mais, não é contrato.',
      from: { path: '^src/contracts' },
      to: { path: '^src/(application|infrastructure|main|preload|renderer)' },
    },
    {
      name: 'renderer-has-no-node',
      severity: 'error',
      comment:
        '§58: o renderer não acessa Node/Electron diretamente. Tudo passa pelo preload via IPC tipado.',
      from: { path: '^src/renderer' },
      to: {
        path: '^(src/(main|infrastructure|application|domains))',
      },
    },
    {
      name: 'renderer-has-no-node-builtins',
      severity: 'error',
      comment: '§58: builtin de Node no renderer. Use a API do preload.',
      from: { path: '^src/renderer' },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'preload-is-thin',
      severity: 'error',
      comment:
        '§17/§58: o preload é ponte mínima. Regra de negócio no preload é vazamento de domínio.',
      from: { path: '^src/preload' },
      to: { path: '^src/(domains|application|infrastructure|main|renderer)' },
    },
    {
      name: 'shared-is-kernel',
      severity: 'error',
      comment: '§52: src/shared é kernel puro — não pode depender de nenhuma outra camada.',
      from: { path: '^src/shared' },
      to: { path: '^src/(?!shared)' },
    },

    // ─── §52 REGRA CONTRA "UTILS" ──────────────────────────────────────────
    {
      name: 'no-generic-utils-files',
      severity: 'error',
      comment:
        '§52: arquivos utils/helpers/common/misc são cheiro arquitetural. ' +
        'A função pertence a um domínio — dê a ela o nome do que ela faz.',
      from: {},
      to: { path: '(^|/)(utils|helpers|common|misc|util|helper)\\.(ts|tsx|js)$' },
    },

    // ─── §61 SUPPLY CHAIN ──────────────────────────────────────────────────
    {
      name: 'not-to-unresolvable',
      severity: 'error',
      comment: 'Import que não resolve.',
      from: {},
      to: { couldNotResolve: true },
    },
    {
      name: 'no-non-package-json',
      severity: 'error',
      comment: '§61: dependência usada mas não declarada no package.json (phantom dependency).',
      from: {},
      to: { dependencyTypes: ['npm-no-pkg', 'npm-unknown'] },
    },
    {
      name: 'not-to-dev-dep',
      severity: 'error',
      comment:
        '§61: código de produção importando devDependency — quebra no installer. ' +
        'Exceção: `electron` é devDependency por definição (o electron-builder empacota ' +
        'o runtime; ele nunca é instalado via npm na máquina do usuário).',
      from: { path: '^src', pathNot: '\\.(test|spec)\\.(ts|tsx)$' },
      to: {
        dependencyTypes: ['npm-dev'],
        pathNot: '^node_modules/electron(/|$)',
      },
    },
    {
      name: 'no-deprecated-core',
      severity: 'error',
      comment: 'Builtin de Node depreciado.',
      from: {},
      to: { dependencyTypes: ['core'], path: '^(punycode|domain|sys|util\\.promisify)$' },
    },

    // ─── §10 DEAD CODE ─────────────────────────────────────────────────────
    {
      name: 'no-orphans',
      severity: 'warn',
      comment: '§10: módulo órfão — ninguém importa e ele não importa ninguém. Dead code?',
      from: {
        orphan: true,
        pathNot: [
          '(^|/)\\.[^/]+\\.(js|cjs|mjs|ts)$',
          '\\.d\\.ts$',
          '(^|/)tsconfig\\.json$',
          '(^|/)src/(main|preload)/index\\.ts$',
          '(^|/)src/renderer/main\\.tsx$',
        ],
      },
      to: {},
    },
  ],

  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)(out|dist|release|coverage)/' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.node.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      mainFields: ['module', 'main', 'types'],
    },
    reporterOptions: {
      dot: {
        collapsePattern: '^src/(shared|contracts|domains|application|infrastructure)/[^/]+',
        theme: {
          graph: { rankdir: 'TD', splines: 'ortho', bgcolor: 'transparent' },
          modules: [
            { criteria: { source: '^src/domains' }, attributes: { fillcolor: '#4ade80' } },
            { criteria: { source: '^src/application' }, attributes: { fillcolor: '#60a5fa' } },
            { criteria: { source: '^src/contracts' }, attributes: { fillcolor: '#c084fc' } },
            { criteria: { source: '^src/infrastructure' }, attributes: { fillcolor: '#fbbf24' } },
            { criteria: { source: '^src/main' }, attributes: { fillcolor: '#f87171' } },
            { criteria: { source: '^src/renderer' }, attributes: { fillcolor: '#38bdf8' } },
          ],
        },
      },
    },
  },
};
