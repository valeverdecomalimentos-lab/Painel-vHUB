# ADR-0003 — Stack do Renderer: React + TypeScript + Tailwind + shadcn/ui

- **Status:** Aceito
- **Data:** 2026-08-17
- **Decisores:** proprietário do projeto
- **Códice:** §51, §58, §76

---

## Context

O renderer do legado é JavaScript vanilla: roteador próprio (`dashboard/js/nucleo/roteador.js`),
estado próprio (`estado.js`), nove telas em `dashboard/js/telas/`, e CSS artesanal —
`layout.css` com **4514 linhas** e `tokens.css` com 433 linhas de design tokens já
estabelecidos.

O CSS de 4514 linhas é o maior arquivo do projeto e o sintoma mais visível do §54
(god object). Os tokens, por outro lado, são ativo real: representam decisões visuais já
tomadas e validadas em produção.

## Problem

Qual stack de renderer sustenta a reconstrução da UI com melhor testabilidade, melhor
ferramental de agente e menor risco de regressão visual?

## Options

- **A — React 19 + TypeScript + Tailwind v4 + shadcn/ui**
- **B — TypeScript vanilla** (tipar o que já existe, preservar telas e CSS)
- **C — Svelte 5 + TypeScript**

## Evaluation

| Critério                         | A: React+shadcn                     | B: TS vanilla                    | C: Svelte 5        |
| -------------------------------- | ----------------------------------- | -------------------------------- | ------------------ |
| Custo de reescrita               | Alto (9 telas)                      | **Baixo**                        | Alto (9 telas)     |
| Testabilidade de componente      | ✅ maduro                           | ❌ DOM manual                    | ✅                 |
| Ferramental de agente (MCP)      | ✅ shadcn MCP lê o registry ao vivo | ❌ nenhum ajuda                  | ⚠️ registry pobre  |
| Risco de alucinação de API       | **Baixo** (registry real)           | Médio                            | Alto               |
| Bundle / runtime                 | ⚠️ maior                            | ✅ mínimo                        | ✅ menor que React |
| Acessibilidade pronta            | ✅ Radix embaixo do shadcn          | ❌ do zero                       | ⚠️                 |
| Tamanho de arquivo (§76)         | ✅ componente por arquivo           | ❌ perpetua o CSS de 4514 linhas | ✅                 |
| Ecossistema / contratação futura | ✅                                  | ⚠️                               | ⚠️                 |

O fator decisivo não é preferência estética: é o §76 (**custo de contexto da IA**). Uma UI
componentizada permite que um agente compreenda uma tela sem ingerir 4514 linhas de CSS
global. A opção B mantém esse custo para sempre.

O segundo fator é a alucinação. Componentes shadcn são lidos do registry real pelo shadcn
MCP — o agente não inventa props. Em vanilla, cada elemento de UI é convenção implícita
que nada valida.

## Decision

**React 19 + TypeScript + Tailwind v4 + shadcn/ui**, com três condições:

1. **`tokens.css` é insumo, não descarte.** Os tokens existentes migram para CSS variables
   consumidas pelo tema do Tailwind. As decisões visuais de produção são preservadas.
2. **Componentes shadcn são copiados para o repositório**, não são dependência. Ficam sob
   nosso ESLint, nossos boundaries e nosso code review.
3. **O alias `utils` do shadcn foi renomeado para `@/lib/cn`** em `components.json`. O
   padrão do shadcn é `@/lib/utils`, o que violaria o §52 e seria reprovado por
   `npm run arch:check`. A função se chama `cn` — o arquivo passa a se chamar pelo que faz.

O renderer permanece sob o §58: sem `nodeIntegration`, sem acesso a Electron, comunicando
só por IPC tipado. Isso é verificado por `tsconfig.web.json` (sem `@types/node`), pelo
ESLint (`boundaries/external`) e pelo dependency-cruiser.

## Consequences

**Positivas:** componentes testáveis isoladamente; acessibilidade herdada do Radix; arquivos
pequenos (§76); shadcn MCP elimina alucinação de props; Tailwind v4 sem arquivo de config.

**Negativas — declaradas (§68):** as nove telas precisam ser reescritas, o que é a maior
fatia de esforço da Wave 5 (§82). Cada tela reescrita exige teste de caracterização (§45)
comparando comportamento antigo e novo — a reescrita **não** pode perder função silenciosamente
(§4: _"Nenhuma funcionalidade existente pode desaparecer simplesmente porque não está documentada"_).
React adiciona ~45 KB gzip ao bundle do renderer; irrelevante em app desktop local.

## Rejected Alternatives

**B — TypeScript vanilla.** Era a opção de menor risco e menor esforço, e foi rejeitada
conscientemente. Motivo: preserva o `layout.css` de 4514 linhas e o acoplamento das telas,
ou seja, congela justamente o problema que o Códice existe para resolver. Tipar um god
object continua sendo um god object.

**C — Svelte 5.** Tecnicamente excelente e mais leve que React. Rejeitado porque o custo de
reescrita é o mesmo do React, sem os ganhos de ecossistema: não há equivalente ao registry
shadcn com MCP oficial, então o agente voltaria a inventar componentes — que é exatamente o
custo que a opção A elimina.

## Migration Impact

Wave 5 (§82). A UI nova consome os contratos IPC tipados (§59), não o `electron-main.js`
legado. Enquanto a Wave 5 não conclui, o app legado continua servindo produção intocado
(§83) — as duas UIs nunca coexistem no mesmo binário.

## Future Revisit Conditions

- Se o bundle do renderer passar de 2 MB e virar problema medido de startup (§60).
- Se o shadcn MCP for descontinuado, removendo a principal vantagem sobre a opção C.
