# 08 — MCP TOOLING ARCHITECTURE

> Códice Arquitetural §22, §23, §24 — _"Não instale MCPs indiscriminadamente."_
> Status: **ATIVO** · Última revisão: 2026-09-25

Este documento é a **fonte única de verdade** sobre quais MCPs este projeto usa, por quê,
e — igualmente importante (§72) — **quais foram rejeitados e por quê**.

`.mcp.json` é a implementação compartilhada; `.codex/config.toml` adapta a mesma lista ao Codex.
Este arquivo é a decisão. Nenhum servidor entra nessas configurações sem uma linha aqui.

---

## 0. O teste de admissão (§24)

Todo candidato responde às 8 perguntas antes de ser instalado:

| #   | Pergunta                        |
| --- | ------------------------------- |
| 1   | Qual problema ele resolve?      |
| 2   | Algum MCP existente já resolve? |
| 3   | Qual é a sobreposição?          |
| 4   | Qual é o custo de contexto?     |
| 5   | Qual é o risco?                 |
| 6   | Ele melhora precisão?           |
| 7   | Ele reduz custo?                |
| 8   | Ele reduz complexidade?         |

**Se a resposta não for clara: não instalar.**

O custo de contexto é real e cumulativo: cada servidor injeta os schemas das suas
ferramentas em _toda_ requisição. Um MCP que raramente é usado ainda paga aluguel de
tokens a cada turno. Esse é o motivo pelo qual a lista abaixo é curta de propósito.

---

## 1. Princípio de particionamento

Os servidores admitidos não se sobrepõem porque cada um ocupa uma **camada distinta de
conhecimento**:

```
                 O QUE É                        QUEM RESPONDE
──────────────────────────────────────────────────────────────────────
Símbolos e edição estrutural do código   →  Serena
Fatos DERIVADOS do código (grafo, risco) →  RepoWise      [automático, regenerável]
INTENÇÃO humana (decisões, regras)       →  memory + docs/ [autoral, não derivável]
Verdade externa versionada (libs)        →  Context7
Estado do repositório remoto e releases  →  GitHub MCP
Comportamento observável da UI em runtime→  chrome-devtools
Catálogo de componentes de UI            →  shadcn
```

A regra que mantém isso honesto: **se dois servidores respondem a mesma pergunta, um dos
dois sai.** Não existe "instalar os dois por garantia".

### Custo de contexto medido (handshake em 2026-08-17)

O §24 pergunta "qual é o custo de contexto?". Estes são os números reais, não estimativas:

| Servidor        | Ferramentas |
| --------------- | ----------: |
| chrome-devtools |      **29** |
| serena          |          14 |
| repowise        |          11 |
| memory          |           9 |
| shadcn          |           7 |
| context7        |           2 |
| **Total stdio** |      **72** |

Duas leituras práticas:

1. **`chrome-devtools` sozinho é 40% do custo.** Ele só rende durante trabalho de UI e de
   performance. Em sessões de domínio, importação ou release, **desligue-o** — é o maior
   ganho de contexto disponível por uma única ação.
2. Context7 custa quase nada (2 ferramentas) e evita a classe de erro mais cara do agente:
   escrever código contra uma API que ele lembra errado. Melhor relação custo/benefício da lista.

Reavaliar estes números a cada onda de migração (§82).

---

## 2. TIER 0 — Obrigatórios (instalados)

### 2.1 Serena — `oraios/serena` v1.7.0

| Campo                 | Valor                                                                                            |
| --------------------- | ------------------------------------------------------------------------------------------------ |
| **Finalidade**        | Camada semântica de código: navegação por símbolo, `find_referencing_symbols`, edição estrutural |
| **Escopo**            | Apenas a árvore do projeto ativo                                                                 |
| **Permissões**        | Leitura + escrita em `src/`, `tests/`, `docs/`                                                   |
| **Risco**             | **Médio** — pode editar arquivos. Mitigado por git + `arch:check` no pre-commit                  |
| **Custo de contexto** | Médio. Mitigado pelo contexto `claude-code` (remove ferramentas que o cliente já tem)            |
| **Licença / custo**   | MIT · gratuito · self-hosted                                                                     |
| **Runtime**           | Python 3.12 isolado via `uvx`, com pacote fixado em `serena-agent==1.7.0`                        |

**Quando usar:** antes de qualquer alteração estrutural. É o executor obrigatório das
regras §65 (_read before write_), §66 (_search before create_) e §67 (_impact before change_).
`find_referencing_symbols` é literalmente a implementação do "Find References" do §67.

**Quando NÃO usar:** leitura de um arquivo único e conhecido — as ferramentas nativas do
Claude Code são mais baratas. Serena rende quando a pergunta é _relacional_
("quem chama isso?"), não _posicional_ ("o que tem na linha 40?").

**Configuração e as razões dela:**

```
--context claude-code   # remove ferramentas de filesystem redundantes com o cliente
--mode editing          # habilita edição simbólica
--mode no-onboarding    # não gera relatório de onboarding: CLAUDE.md já é isso
--mode no-memories      # DESLIGA a memória do Serena — ver §3 abaixo
```

`.serena/project.yml` é configuração versionada; caches, logs e estado local continuam ignorados.
Ele aponta o onboarding para `docs/ai/PROJECT-CONTEXT.md` e exclui `botcobrança/`, evitando que a
fotografia do legado contamine o índice semântico do produto alvo.

> ⚠️ **`no-memories` é uma decisão deliberada, não um descuido.** A memória do Serena seria
> um quarto depósito de conhecimento convivendo com `docs/`, o knowledge graph e o RepoWise.
> O §78 (_single source of truth_) proíbe manter a mesma verdade em cinco lugares. Serena
> aqui é **ferramenta de código, não de memória**.

---

### 2.2 RepoWise — `repowise-dev/repowise` v0.43.0

| Campo                 | Valor                                                                                        |
| --------------------- | -------------------------------------------------------------------------------------------- |
| **Finalidade**        | Grafo do código derivado de AST: dependências, hotspots, dead code, change-risk, code health |
| **Escopo**            | Índice local do repositório. Zero chamadas de LLM no indexing                                |
| **Permissões**        | Somente leitura do código; escreve apenas o próprio índice                                   |
| **Risco**             | **Baixo** — não modifica fonte                                                               |
| **Custo de contexto** | Baixo. 10 ferramentas _task-shaped_, não 40 primitivas                                       |
| **Licença / custo**   | AGPL-3.0 · gratuito · self-hosted · sem API key para o índice base                           |
| **Runtime**           | Python 3.12 isolado via `uvx`. Tree-sitter para TS/JS/Svelte entre 19 linguagens             |

**Quando usar:**

- `get_risk()` / `get_change_risk()` → o §67 (_impact before change_) e a §92 (matriz de risco)
- `get_dead_code()` → §10 (dead code) e §14 da limpeza de legado (§94 Fase 14: _"No consumers, no references"_)
- `get_overview()` → onboarding barato de um módulo sem ler o projeto inteiro (§76)
- `get_why()` → recupera decisões arquiteturais com evidência

**Quando NÃO usar:** como substituto de ADR. RepoWise infere _o que o código faz_; ele não
sabe _por que alguém decidiu assim_. Intenção mora em `docs/decisions/`.

> 🚫 **`repowise decision` é PROIBIDO neste projeto.** O RepoWise traz um store próprio de
> ADRs (`decision add/confirm/deprecate/list`). Usá-lo criaria um segundo registro de
> decisões fora do git, invisível em code review e em conflito direto com o §78. A fonte
> única de decisão é `docs/decisions/NNNN-*.md`. A ferramenta `get_why()` continua liberada
> — ela _lê_ evidência, não cria registro paralelo.
>
> Mesma lógica vale para `repowise generate-claude-md`: o `CLAUDE.md` deste projeto é
> autoral (§63/§64), não gerado. **Não sobrescreva.**

**Por que não é redundante com Serena:** Serena responde "onde está X e quem o referencia".
RepoWise responde "qual o raio de impacto de mexer em X, e isso está morto?". Serena é
pontual e exato; RepoWise é agregado e estatístico (inclui analytics de git — co-change,
hotspots — que Serena não tem).

> ⚠️ **AGPL-3.0.** Relevante apenas se o RepoWise fosse _distribuído_ ou embutido no produto.
> Como ferramenta de desenvolvimento local que não é linkada ao Painel vHUB, não contamina
> a licença do aplicativo. **Não empacote RepoWise no installer.**

O servidor parte de `uvx --from repowise==0.43.0`, e o índice inicial é gerado sem modelo por
`repowise init --no-prose -x botcobrança/`. `.repowise/` é derivável e permanece fora do Git.

---

### 2.3 Memory / Knowledge Graph — `@modelcontextprotocol/server-memory` v2026.7.4

| Campo                 | Valor                                                          |
| --------------------- | -------------------------------------------------------------- |
| **Finalidade**        | Grafo de conhecimento do §25: entidades, relações, observações |
| **Escopo**            | `.knowledge/project-graph.jsonl` — **versionado em git**       |
| **Permissões**        | Leitura/escrita de um único arquivo JSONL                      |
| **Risco**             | **Baixo**. Arquivo em git ⇒ toda mutação é revisável em diff   |
| **Custo de contexto** | Baixo (9 ferramentas)                                          |
| **Licença / custo**   | MIT · gratuito · implementação de referência oficial do MCP    |
| **Runtime**           | Node (npx)                                                     |

**Quando usar:** exclusivamente para o que **não é derivável do código** — o §25 pede
justamente as relações que nenhum parser encontra:

```
SUPERSEDES · CONFLICTS_WITH · BLOCKS · DUPLICATES · REPLACED_BY · REQUIRES
```

Entidades esperadas: `ADR`, `Decision`, `RejectedDecision`, `Risk`, `TechnicalDebt`,
`Requirement`, `BusinessRule`, `MigrationWave`, `FeatureFlag`.

**Quando NÃO usar:** para registrar `File`, `Function`, `Module` ou `Dependency`. Isso é
trabalho do RepoWise, é derivável, e mantê-lo à mão garante que ficará desatualizado.

> O grafo é **índice**, não conteúdo. O texto da decisão vive no ADR em `docs/decisions/`.
> O grafo guarda o _nó_ e as _arestas_ que o ligam a riscos, módulos e decisões rejeitadas.

`MEMORY_FILE_PATH` usa `.knowledge/project-graph.jsonl` relativo à raiz do projeto. Caminho
absoluto de uma estação não pode entrar na configuração compartilhada.

---

### 2.4 Context7 — `@upstash/context7-mcp` v4.0.2

| Campo                 | Valor                                                                                  |
| --------------------- | -------------------------------------------------------------------------------------- |
| **Finalidade**        | Documentação oficial e versionada de bibliotecas, injetada sob demanda                 |
| **Escopo**            | Somente leitura, rede                                                                  |
| **Risco**             | **Baixo** — mas é conteúdo de terceiros entrando no contexto; trate como não confiável |
| **Custo de contexto** | Baixo (2 ferramentas)                                                                  |
| **Licença / custo**   | MIT · gratuito · self-hostável · 20k+ bibliotecas                                      |

**Por que é obrigatório aqui e não "nice to have":** o cutoff de conhecimento do agente é
maio/2026. Este projeto depende de superfícies que se movem rápido e onde errar é caro —
`electron-updater` (§14), `node:sqlite` (ainda marcado como instável), Electron 43 security
defaults (§17), Tailwind v4, React 19, `whatsapp-web.js`. Codificar de memória nessas APIs
produz exatamente o tipo de bug que o §45 chama de _regressão silenciosa_.

**Quando NÃO usar:** para o código deste repositório. Context7 conhece bibliotecas públicas,
não o Painel vHUB.

---

### 2.5 GitHub MCP — servidor remoto oficial

| Campo                 | Valor                                                                         |
| --------------------- | ----------------------------------------------------------------------------- |
| **Finalidade**        | §23 — repositório, commits, branches, issues, PRs, releases, CI/CD, histórico |
| **Escopo**            | Endpoint remoto `https://api.githubcopilot.com/mcp/`, OAuth ou PAT local      |
| **Permissões**        | Herda o escopo concedido. **Comece com acesso mínimo**                        |
| **Risco**             | **Alto se irrestrito** — escreve no repositório remoto                        |
| **Custo de contexto** | Alto se todos os toolsets ligarem. Habilite por toolset                       |
| **Licença / custo**   | Open-source, mantido pelo GitHub · gratuito                                   |

**Ganho decisivo além do óbvio:** o toolset `secret_protection` (GA desde maio/2026) varre
segredos expostos **antes do commit** — implementa diretamente o §17 (_"Nunca coloque API
keys, tokens, senhas, credenciais, cookies, sessões WhatsApp no Git"_) num projeto que hoje
manipula credenciais de IA e sessão do WhatsApp.

**Autenticação e escopo:** há duas integrações deliberadamente separadas:

1. `.mcp.json` mantém somente o endpoint público e versionável. Clientes que suportam OAuth
   podem autenticar por sua interface, sem criar token.
2. O Codex usa `.codex/config.toml`, com `bearer_token_env_var = "GITHUB_MCP_PAT"`. O valor
   permanece apenas na variável do usuário; nunca em configuração, `.env`, terminal, chat ou Git.

O GitHub MCP atua no repositório **remoto** (issues, PRs, releases e operações de API). O
commit local continua sendo feito por `git` e passa pelos hooks de qualidade. A configuração,
o escopo mínimo e o procedimento de revogação estão em
[`docs/development/github-mcp.md`](../development/github-mcp.md).

---

### 2.6 chrome-devtools-mcp — Google v1.7.0

| Campo                 | Valor                                                                                         |
| --------------------- | --------------------------------------------------------------------------------------------- |
| **Finalidade**        | Inspeção viva do renderer Electron via CDP: DOM, rede, console, performance trace, Web Vitals |
| **Escopo**            | Instância de navegador/renderer local                                                         |
| **Risco**             | **Médio** — pode navegar e executar script na página                                          |
| **Custo de contexto** | Médio                                                                                         |
| **Licença / custo**   | Apache-2.0 · gratuito                                                                         |

**Quando usar:** o loop de verificação visual e de performance do §60 (medir startup, tempo
de resposta da UI) e a validação de que uma tela realmente funciona — não apenas compila.
O renderer do Electron é Chromium, então o CDP se aplica diretamente.

**Quando NÃO usar:** como suíte de testes. Asserção repetível é Playwright em `tests/e2e/`.

**Por que não é redundante com Playwright MCP:** Playwright _age_ (dirige um usuário,
promove fluxos a testes de CI); chrome-devtools _observa_ (é o único com performance trace
e Web Vitals nativos). Aqui o Playwright já entra como **biblioteca de teste**, não como MCP
— o legado já usa `_electron` do Playwright em `tests/e2e/*.electron.spec.js`. Instalar
Playwright MCP **além** disso seria pagar contexto por uma capacidade que já temos em CI.

---

### 2.7 shadcn MCP — oficial v4.18.0

| Campo                 | Valor                                                                                   |
| --------------------- | --------------------------------------------------------------------------------------- |
| **Finalidade**        | Acesso ao vivo ao registry shadcn/ui: listar, buscar, ler source e instalar componentes |
| **Escopo**            | Registry público + `components.json` do projeto                                         |
| **Risco**             | **Médio** — instala código de terceiros no projeto. Revise o diff                       |
| **Custo de contexto** | Baixo                                                                                   |
| **Licença / custo**   | MIT · gratuito                                                                          |

**Por que este é o único MCP de UI que se paga:** ele elimina a falha mais comum de agente
em UI — inventar props e variantes que não existem. Ele lê o registry real. Componentes
shadcn são _copiados para o repositório_, não são dependência: ficam sob nosso lint,
nossos boundaries e nosso code review.

**Quando NÃO usar:** para decisões de design. Ele entrega estrutura de componente, não
hierarquia visual, não acessibilidade, não fluxo. Isso continua sendo trabalho de projeto,
documentado em `docs/architecture/`.

---

## 3. TIER 1 — Avaliados, adiados (não instalar ainda)

| Servidor                     | Por que faz sentido                                      | Por que ainda não                                                                                  |
| ---------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| **Figma Dev Mode MCP**       | Design-to-code a partir de arquivos reais                | O tier gratuito dá ~6 chamadas/mês — inútil na prática. E não existem arquivos Figma neste projeto |
| **Framelink Figma Context**  | Alternativa gratuita via PAT, funciona em qualquer plano | Só faz sentido se o design migrar para Figma. Hoje o design vive em `tokens.css`                   |
| **Playwright MCP**           | Automação cross-browser                                  | Playwright já entra como biblioteca de teste. Como MCP seria contexto duplicado                    |
| **Sentry / observabilidade** | §38 observabilidade                                      | Prematuro: não há telemetria implementada. Reavaliar na Fase 12                                    |

---

## 4. TIER 2 — REJEITADOS (§72 — decisões negativas)

> Registrado para que ninguém reinstale daqui a seis meses aquilo que já foi rejeitado.

### 4.1 Filesystem MCP — **REJEITADO**

O §5 do Códice já sinaliza a sobreposição. As ferramentas nativas do Claude Code
(Read/Write/Edit/Glob/Grep) cobrem 100% do que o Filesystem MCP faz, e o Serena cobre a
parte semântica por cima. Instalá-lo é **custo de contexto puro sem capacidade nova**, e
ainda cria ambiguidade sobre qual ferramenta o agente deve escolher — o que degrada
precisão. **Não instalar.**

### 4.2 Git MCP — **REJEITADO**

Foi pedido explicitamente, e a recomendação é contrária. Motivo: qualquer Git MCP expõe um
**subconjunto** do `git` (tipicamente status/diff/log/commit/branch) gastando ~15 schemas de
ferramenta, enquanto o `git` via Bash é a superfície completa — `rebase`, `bisect`,
`worktree`, `reflog`, `diff --check` (exigido nominalmente pelo §97), `log -S`. Trocar um
superconjunto gratuito por um subconjunto pago em tokens é regressão.

Além disso, o §97 (Git Safety) exige `git status` → `git diff` → `git diff --check` como
ritual. Isso é uma sequência de shell, não uma ferramenta.

**O que preenche o papel:** `git` via Bash (local) + GitHub MCP (remoto, PRs, releases).
**Condição de revisão:** se um Git MCP passar a oferecer operação semântica que o CLI não
tem, reavaliar.

### 4.3 Sequential Thinking MCP — **REJEITADO**

Raciocínio estruturado é capacidade nativa do modelo. O servidor reimplementa em tool calls
o que já acontece internamente, adicionando latência e tokens sem ganho de qualidade.

### 4.4 Puppeteer MCP — **REJEITADO**

Superseded por `chrome-devtools-mcp`, que usa CDP com muito mais profundidade
(trace de performance, Web Vitals, Lighthouse).

### 4.5 Fetch / Web-search MCP — **REJEITADO**

`WebFetch` e `WebSearch` são nativos do Claude Code.

### 4.6 Electron MCP servers (`laststance`, `mduncs`, `kanishka-namdeo`) — **REJEITADOS por ora**

Foram avaliados. `laststance/electron-mcp-server` expõe ~40 ferramentas `electron_*` —
custo de contexto alto e forte sobreposição com chrome-devtools-mcp (ambos são CDP).
`mduncs/electron-mcp` é voltado a _engenharia reversa_ de apps Electron (extração de ASAR,
function hooking): ferramenta de análise de binário alheio, não de desenvolvimento do
próprio app. **Condição de revisão:** se o debug do processo _main_ (não do renderer) virar
gargalo recorrente, reavaliar `laststance` com toolset restrito.

---

## 5. Riscos operacionais dos MCPs

| Risco                                                                        | Probabilidade | Impacto     | Mitigação                                                                                             |
| ---------------------------------------------------------------------------- | ------------- | ----------- | ----------------------------------------------------------------------------------------------------- |
| Servidor MCP comprometido em atualização (supply chain)                      | Baixa         | Alto        | Versões **fixadas** em `.mcp.json`; atualização só por PR revisado                                    |
| Conteúdo de terceiros (Context7, GitHub issues) carregando injeção de prompt | Média         | Médio       | Tratar saída de MCP como **dado não confiável**, nunca como instrução                                 |
| GitHub MCP com token de escrita amplo                                        | Média         | Alto        | OAuth, escopo mínimo, começar read-only                                                               |
| Vazamento de dado sensível (PII/financeiro) para servidor remoto             | Baixa         | **Crítico** | Nenhum MCP remoto recebe conteúdo de `data/`, `logs/` ou sessão WhatsApp (§18, §20 — _least context_) |
| Serena editando arquivo fora do escopo                                       | Baixa         | Médio       | Escopo do projeto + `git diff` obrigatório antes do commit (§97)                                      |
| Drift entre grafo e código                                                   | Alta          | Médio       | RepoWise é regenerável; `memory` é revisado em diff no git (§79)                                      |

---

## 6. Runtime — nota sobre linguagem

Serena e RepoWise são Python; os demais são Node. **Isso não afeta a coerência de linguagem
do Painel vHUB.** Servidores MCP são processos externos que se comunicam por JSON-RPC sobre
stdio — não são dependências do produto, não entram no `package.json`, não entram no
installer. O Python está isolado via `uv tool` e pip user-site.

O que importa para escolher um MCP é o que ele **entende**, não em que ele foi escrito:
Serena analisa TS/JS por language server; RepoWise faz AST de TS/JS/Svelte por tree-sitter.

---

## 7. Ferramentas que **não** são MCP (e por que isso é certo)

Nem toda capacidade merece virar servidor MCP. Estas rodam como script npm e entram no
CI como _quality gate_, o que é mais barato e mais confiável do que expor ao agente:

| Capacidade                                | Ferramenta                                        | Script               |
| ----------------------------------------- | ------------------------------------------------- | -------------------- |
| Regras de fronteira arquitetural (§10)    | `dependency-cruiser` + `eslint-plugin-boundaries` | `npm run arch:check` |
| Grafo de dependências para doc (§62)      | `dependency-cruiser`                              | `npm run arch:graph` |
| Dead code / deps não usadas (§10, §61)    | `knip`                                            | `npm run dead:check` |
| Busca e codemod estrutural (migração §47) | `ast-grep`                                        | `npx ast-grep`       |
| SBOM (§61)                                | `@cyclonedx/cyclonedx-npm`                        | `npm run sbom`       |
| Vulnerabilidades (§61)                    | `npm audit` + Dependabot                          | `npm run audit:deps` |

Regra: **se pode ser um gate determinístico no CI, não deve ser uma ferramenta de agente.**
Um gate falha o build; uma ferramenta o agente pode esquecer de chamar.

---

## 8. Manutenção deste documento

- Adicionar um MCP ⇒ preencher a tabela de 8 perguntas do §0 **antes** de tocar `.mcp.json`.
- Remover um MCP ⇒ mover para a seção 4 com a razão. Nunca apagar a linha.
- Revisão obrigatória a cada onda de migração (§82) e na auditoria arquitetural (§80).
