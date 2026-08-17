# ADR-0002 — Arquitetura de Ferramentas MCP

- **Status:** Aceito
- **Data:** 2026-08-17
- **Códice:** §22, §23, §24, §78

---

## Context

O §22 exige tratar MCP como **infraestrutura de engenharia**, com finalidade, escopo,
permissões, risco, custo e sobreposição declarados. O §24 proíbe instalação indiscriminada.
O §5 alerta especificamente para a sobreposição entre Serena e Filesystem MCP.

## Problem

Quais servidores MCP este projeto adota, e como garantir que nenhum deles responda a mesma
pergunta que outro?

## Decision

Sete servidores, particionados por **camada de conhecimento** — cada um responde uma classe
de pergunta que nenhum outro responde:

| Servidor        | Camada                                              |
| --------------- | --------------------------------------------------- |
| Serena          | símbolos e edição estrutural                        |
| RepoWise        | fatos derivados do código (grafo, risco, dead code) |
| memory (KG)     | intenção humana: decisões, riscos, dívida           |
| Context7        | verdade externa versionada (bibliotecas)            |
| GitHub MCP      | estado do repositório remoto e releases             |
| chrome-devtools | comportamento observável da UI em runtime           |
| shadcn          | catálogo de componentes de UI                       |

**Especificação completa — incluindo o teste das 8 perguntas, riscos e configuração:
`docs/mcp/08-MCP-ARCHITECTURE.md`.** Aquele documento é a fonte única (§78); este ADR
apenas registra a decisão e sua data.

Duas decisões merecem destaque por serem contraintuitivas:

1. **A memória do Serena está desligada** (`--mode no-memories`). Ela seria um quarto
   depósito de conhecimento ao lado de `docs/`, do KG e do RepoWise. O §78 proíbe.
   Serena aqui é ferramenta de código, não de memória.
2. **RepoWise e memory coexistem sem redundância** porque a fronteira é _derivável vs.
   autoral_: o que um parser consegue extrair é do RepoWise e nunca se escreve à mão;
   o que só um humano sabe (por que decidimos, o que rejeitamos) vive no ADR e é indexado
   no KG.

## Consequences

- Custo de contexto mantido baixo por construção: sete servidores, não vinte.
- Toda instalação futura passa pelo teste do §24 **antes** de tocar `.mcp.json`.
- Versões fixadas em `.mcp.json` (§61 supply chain) — atualizar exige PR revisado.
- Dependência de runtime Python (`uv`) para Serena e RepoWise, isolada do produto.

## Rejected Alternatives

Registrados com justificativa completa na seção 4 de `docs/mcp/08-MCP-ARCHITECTURE.md`:
**Filesystem MCP**, **Git MCP**, **Sequential Thinking**, **Puppeteer MCP**,
**Fetch/Web-search MCP**, **Electron MCP servers**.

O caso do **Git MCP** é o mais importante de lembrar, porque foi pedido explicitamente e
recusado: qualquer Git MCP expõe um subconjunto do `git` gastando ~15 schemas de
ferramenta, enquanto `git` via Bash é a superfície completa. Trocar um superconjunto
gratuito por um subconjunto pago em tokens é regressão.

## Future Revisit Conditions

- A cada onda de migração (§82) e na auditoria arquitetural (§80).
- Se algum servidor rejeitado ganhar capacidade que hoje não existe.
- Se o custo de contexto medido dos sete passar a prejudicar tarefas reais.
