# ADR-0001 — Runtime Desktop: Electron

- **Status:** Aceito
- **Data:** 2026-08-17
- **Decisores:** proprietário do projeto (decisão explícita)
- **Códice:** §13, §94-Fase 4, §102

---

## Context

O §13 do Códice exige que esta decisão **não** seja tomada previamente e que nasça de
análise comparativa. **Ela foi tomada previamente pelo proprietário**, que optou por
JavaScript + TypeScript + Electron antes do Discovery.

Este ADR registra isso com honestidade e faz a análise que o §13 pede — não para
teatralizar uma decisão já tomada, mas porque o Códice também exige saber o **custo** do
que se escolheu e sob quais condições reabrir (§74, §73).

Conclusão antecipada: **a evidência técnica encontrada no legado sustenta a escolha.**
Ela não seria diferente se a análise viesse antes.

## Problem

Qual runtime desktop suporta, pelos próximos anos, um app Windows que orquestra binários
Firebird nativos, automação de navegador para WhatsApp, importação de planilhas/PDF e
auto-update remoto — ao menor custo total de engenharia?

## Options

- **A — Electron** (status quo do legado)
- **B — Tauri 2** (Rust + WebView2) com sidecar Node
- **C — .NET / WPF ou Avalonia** (nativo Windows)

## Evaluation

Três achados do Discovery preliminar dominam a matriz:

1. **Firebird é orquestração de processo, não biblioteca.**
   `core/consumer-extractor.js:286` implementa `findFirebirdTools()` e dá `spawn` em
   `gbak`/`isql` do Firebird instalado na máquina. Não há driver, não há binding nativo.
   O trabalho é: achar o binário, restaurar backup em base temporária, rodar SQL, parsear
   saída. Isso é I/O de subprocesso — barato em qualquer runtime, mas **já implementado e
   testado em Node**.

2. **WhatsApp exige o ecossistema Node.** `whatsapp-web.js` + `puppeteer` dirigem um
   Chromium real. Não existe equivalente maduro em Rust ou .NET. Qualquer runtime
   não-Node **precisa** de um processo Node ao lado.

3. **A superfície de valor é lógica de negócio, não renderização.** Nada aqui é gargalo de
   GPU ou de RAM. O que dói é regra de cobrança errada, importação duplicada e sessão de
   WhatsApp perdida — problemas de arquitetura, não de runtime.

| Critério (§13)                 | Peso  | **A: Electron**                  | B: Tauri + sidecar Node        | C: .NET nativo           |
| ------------------------------ | ----- | -------------------------------- | ------------------------------ | ------------------------ |
| Compatibilidade Windows        | Alta  | ✅                               | ✅                             | ✅                       |
| Ecossistema WhatsApp/Node      | Alta  | ✅ nativo                        | ⚠️ exige sidecar Node          | ❌ reescrever ou sidecar |
| Firebird / Consumer            | Alta  | ✅ `child_process` já pronto     | ✅ mas reimplementar           | ✅ mas reimplementar     |
| Integrações locais (xlsx, pdf) | Alta  | ✅                               | ⚠️ via sidecar                 | ❌ trocar toda a stack   |
| Auto-update                    | Alta  | ✅ `electron-updater` maduro     | ✅ updater do Tauri            | ⚠️ ClickOnce/Squirrel    |
| Segurança                      | Alta  | ⚠️ exige disciplina (§17, §58)   | ✅ melhor por padrão           | ✅                       |
| Consumo de RAM                 | Média | ❌ ~150–250 MB                   | ✅ ~40–80 MB                   | ✅                       |
| Tamanho do instalador          | Média | ❌ ~90–150 MB                    | ✅ ~10 MB                      | ✅                       |
| Performance                    | Média | ✅ suficiente                    | ✅                             | ✅                       |
| DX                             | Alta  | ✅ uma linguagem em toda a stack | ❌ TS + Rust + IPC de sidecar  | ❌ duas stacks           |
| Manutenção (1 mantenedor)      | Alta  | ✅                               | ❌ Rust é custo real           | ❌                       |
| Ecossistema                    | Alta  | ✅                               | ⚠️                             | ⚠️                       |
| IPC                            | Alta  | ✅ contextBridge                 | ⚠️ 2 saltos: WebView→Rust→Node | ✅                       |
| Acesso filesystem              | Alta  | ✅                               | ✅                             | ✅                       |
| Assinatura de código           | Alta  | =                                | =                              | =                        |
| Rollback                       | Alta  | ✅                               | ✅                             | ⚠️                       |
| Complexidade operacional       | Alta  | ✅ 1 processo + renderer         | ❌ 3 runtimes no installer     | ⚠️                       |
| Migração do legado             | —     | ✅ incremental (§47)             | ❌ big-bang de facto (§99)     | ❌ big-bang              |

O §13 manda decidir pelo **custo total de engenharia nos próximos anos**, não pelo tamanho
do executável. Tauri ganha em RAM e instalador — os dois critérios de peso **Média**. Perde
em ecossistema, DX, manutenção, IPC, complexidade operacional e migração — critérios de
peso **Alta**.

## Decision

**Electron**, com as contrapartidas tratadas como requisitos, não como aceitação passiva:

- Segurança do Electron vira barreira automatizada, não disciplina (§10, §17, §58):
  `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, CSP estrita,
  allowlist de IPC com schema Zod em cada canal (§59).
- Consumo de RAM entra como **budget medido** (§60), não como fatalidade.
- O domínio fica isolado do Electron (§7). Se o runtime for trocado no futuro,
  `src/domains` e `src/application` migram sem alteração.

## Consequences

**Positivas**

- Uma única linguagem em toda a stack; o mesmo `.ts` roda em teste, main e domínio.
- `whatsapp-web.js`, `puppeteer`, `xlsx`, `pdf-parse` continuam funcionando sem ponte.
- Migração incremental de verdade (§47/§48 strangler), sem big-bang.
- `electron-updater` cobre o §14 com canais e pacote diferencial desde o dia um.

**Negativas — declaradas, não escondidas (§68)**

- Instalador de ~90–150 MB e ~150–250 MB de RAM em repouso.
- Electron é o maior vetor de superfície de ataque do projeto: cada release do Chromium
  é um evento de segurança. Por isso o Dependabot isola `electron` em grupo próprio.
- `contextIsolation`/`sandbox` exigem que **toda** capacidade nativa passe por IPC
  explícito. Isso é trabalho recorrente — e é exatamente o que o §59 quer.

## Rejected Alternatives

**Tauri 2 — rejeitado.** Não pelo mérito: Tauri é superior em consumo e em segurança por
padrão. Rejeitado porque `whatsapp-web.js` obrigaria um **sidecar Node** empacotado junto,
resultando em três runtimes no installer (WebView2 + Rust + Node), IPC de dois saltos e
uma segunda linguagem para um único mantenedor. O próprio §13 antecipa este caso:
_"Se Tauri exigir arquitetura de sidecar Node que aumente drasticamente a complexidade,
isso deve aparecer explicitamente na decisão."_ Aparece: o ganho de 100 MB de RAM não paga
uma stack Rust.

**.NET / WPF / Avalonia — rejeitado.** Exigiria reescrever integralmente WhatsApp,
importadores e IA fora do ecossistema onde já funcionam. É big-bang rewrite, proibido pelo
§99 sem justificativa forte — e não há.

**PWA / web puro — rejeitado.** O produto exige `spawn` de binários Firebird locais,
leitura de arquivos de backup no disco e sessão persistente do WhatsApp. Incompatível com
sandbox de navegador.

## Migration Impact

Nenhum imediato — o legado já é Electron. A migração real é de **estrutura** (§47), não de
runtime: Electron 43 CommonJS + scripts soltos → Electron 43 ESM + electron-vite + camadas.

Isso é o que torna a decisão barata: o strangler pode rodar domínio por domínio com o app
funcionando o tempo todo.

## Future Revisit Conditions

Reabrir se, e somente se, **qualquer uma** ocorrer:

1. `whatsapp-web.js` (e equivalentes Node) for descontinuado ou substituído por uma API
   oficial acessível via HTTP — cai a razão nº 1 de ficar em Node.
2. O consumo de RAM em produção passar de **400 MB** em uso normal e virar reclamação real
   do usuário, e o perfilamento apontar o runtime — não o nosso código.
3. O tamanho do instalador virar bloqueio operacional de distribuição.
4. O projeto ganhar mantenedor com Rust em produção, zerando o custo de DX do Tauri.

Enquanto nenhuma ocorrer, esta decisão **não deve ser reaberta** — reabri-la sem gatilho é
exatamente o retrabalho que o §72 existe para impedir.
