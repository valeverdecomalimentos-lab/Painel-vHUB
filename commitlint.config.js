/**
 * §96 COMMITS — os tipos são exatamente os que o Códice nomeia.
 * `security` e `arch` não são convencionais por padrão, mas este projeto
 * trata os dois como categorias de primeira classe (§17, §10).
 */
export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      [
        'feat',
        'fix',
        'refactor',
        'test',
        'docs',
        'build',
        'ci',
        'perf',
        'security',
        'arch',
        'chore',
        'revert',
      ],
    ],
    'scope-empty': [1, 'never'],
    'subject-case': [2, 'never', ['upper-case', 'pascal-case', 'start-case']],
    'body-max-line-length': [0],
    'header-max-length': [2, 'always', 100],
  },
};
