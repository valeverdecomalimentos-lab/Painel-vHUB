# ADR-0004 — Toolchain e Quality Gates

- **Status:** Aceito
- **Data:** 2026-08-17
- **Códice:** §10, §11, §15, §43, §61, §94-Fase 6

---

## Context

O §10 exige que regras arquiteturais sejam **verificáveis automaticamente**, e o §15 exige
pipeline com gates que bloqueiam release. A escolha de ferramentas aqui determina se a
arquitetura sobrevive ao terceiro mês.

## Decision

| Necessidade (§)           | Ferramenta                                                                          | Por quê esta                                                                                                                    |
| ------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Bundle Electron (§58)     | **electron-vite**                                                                   | Separa main/preload/renderer por construção; HMR                                                                                |
| Tipagem (§11)             | **TypeScript strict** + `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`    | Dois `tsconfig` separados: o renderer **não recebe `@types/node`**, então acesso a Node vira erro de compilação, não só de lint |
| Validação runtime (§11)   | **Zod**                                                                             | O §11 distingue segurança de compilação de validação de dado externo. Todo IPC, config e importação valida em runtime           |
| Lint + fronteiras (§10)   | **ESLint 9** + `typescript-eslint` strict-type-checked + `eslint-plugin-boundaries` | Feedback instantâneo no editor                                                                                                  |
| Fronteiras camada 2 (§10) | **dependency-cruiser**                                                              | Pega import dinâmico, ciclos profundos, órfãos e phantom deps que o ESLint não vê. Também gera o grafo do §62                   |
| Dead code (§10, §61)      | **knip**                                                                            | Código e dependências não usadas                                                                                                |
| Busca estrutural (§47)    | **ast-grep**                                                                        | Codemod na migração strangler                                                                                                   |
| Testes (§43)              | **Vitest** (unit/integration/contract) + **Playwright `_electron`** (E2E)           | Playwright já é o que o legado usa em E2E — continuidade real                                                                   |
| Logs (§38)                | **pino**                                                                            | JSON estruturado com redaction nativa — o §38 exige "não registrar secrets"                                                     |
| Hooks (§69, §97)          | **lefthook**                                                                        | Binário único, paralelo, rápido. Hook lento é hook contornado                                                                   |
| Commits (§96)             | **commitlint**                                                                      | Tipos do Códice, incluindo `security` e `arch`                                                                                  |
| Supply chain (§61)        | **npm audit** + **Dependabot** + **CycloneDX SBOM**                                 | Todos gratuitos                                                                                                                 |
| Secret scanning (§17)     | **GitHub push protection** + regex no pre-commit                                    | Rede dupla                                                                                                                      |

### Divisão de responsabilidade entre os gates

`lefthook` roda **rápido** (só arquivos staged) no pre-commit; `typecheck`, `arch:check` e
testes ficam no pre-push; o gate completo é o CI. Essa separação é deliberada: um hook lento
produz `--no-verify`, e um gate contornado não é gate.

## Consequences

- `npm run verify` cobre os gates locais de formatação, código, arquitetura e testes unitários;
  a CI acrescenta cobertura, supply chain e E2E.
- `npm run test:e2e` sempre compila o bundle atual antes de iniciar o Playwright; assim, o comando
  não pode validar um diretório `out/` ausente ou desatualizado.
- Os E2E no Windows lançam o binário Electron instalado pelo `npm ci`; não baixam Chromium do
  Playwright, reduzindo tempo e tráfego sem diminuir cobertura do aplicativo desktop.
- Violar a arquitetura passa a ser **difícil de fazer e impossível de passar despercebido**,
  que é literalmente o objetivo declarado no §0 do Códice.
- Custo: a primeira semana escrevendo código sob `strict-type-checked` + boundaries é mais
  lenta. É o preço de o mês seis ser previsível.

## Rejected Alternatives

**pnpm — rejeitado.** É mais rápido e tem `node_modules` estrito (evita phantom dependency).
Rejeitado mesmo assim: o projeto é um pacote único, sem monorepo, e `pnpm` exige
`node-linker=hoisted` para o electron-builder empacotar corretamente — o que anula justamente
a vantagem do linker estrito. Trocar determinismo do installer por velocidade de instalação
é péssimo negócio num app cuja falha mais cara é "o cliente não consegue instalar".
`npm ci` + lockfile v3 + `npm audit` já cobrem o §61. **Revisitar se o projeto virar monorepo.**

**Biome (em vez de ESLint + Prettier) — rejeitado.** É dramaticamente mais rápido e unifica
format + lint. Rejeitado porque **não existe equivalente a `eslint-plugin-boundaries` em
Biome**, e as regras de fronteira do §10 são a coluna vertebral desta arquitetura. Perder
feedback instantâneo de fronteira para ganhar segundos de lint é inverter a prioridade.
**Revisitar se Biome ganhar regras de arquitetura por camada.**

**Sheriff (em vez de eslint-plugin-boundaries) — rejeitado.** Bom modelo de modularidade,
mas não integra com ESLint, então exigiria uma terceira ferramenta na cadeia sem cobrir
nada que a dupla ESLint + dependency-cruiser já não cubra.

**`node --test` (o que o legado usa) — rejeitado.** Funciona, mas não tem cobertura por
caminho, mocking ergonômico nem watch. Vitest compartilha a config do Vite já necessária
para o renderer — uma ferramenta a menos.

**Storybook — rejeitado por ora.** Valor real para um design system, peso alto para nove
telas internas. Reavaliar se a UI passar de ~30 componentes.

## Future Revisit Conditions

- Monorepo → reabrir pnpm.
- Biome com regras de fronteira por camada → reabrir Biome.
- `npm run verify` passando de 5 minutos → repensar a distribuição entre hooks e CI.
