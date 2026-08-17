# Documentação — Painel vHUB

> §28: _"A documentação não será um README decorativo. Ela será parte do sistema."_
> §78: **cada verdade tem exatamente um dono.** Se você encontrar a mesma informação em
> dois lugares, isso é um bug de documentação — corrija apagando a cópia.

## Mapa de propriedade (§78)

| Verdade                                 | Dono único                                  | Estado      |
| --------------------------------------- | ------------------------------------------- | ----------- |
| Arquitetura alvo                        | `architecture/`                             | ⏳ pendente |
| Decisões                                | `decisions/` (ADR)                          | ✅ 4 ADRs   |
| Relações entre decisões, riscos, dívida | `.knowledge/project-graph.jsonl`            | ⏳ vazio    |
| Regras de negócio por domínio           | `domains/`                                  | ⏳ pendente |
| Contratos (ports)                       | `contracts/` + o source em `src/contracts/` | ⏳ pendente |
| Fluxos críticos (Mermaid, §71)          | `flows/`                                    | ⏳ pendente |
| Banco, schema, migrations               | `database/`                                 | ⏳ pendente |
| Integrações externas                    | `integrations/`                             | ⏳ pendente |
| Segurança e dados sensíveis             | `security/`                                 | ⏳ pendente |
| Build, package, installer               | `deployment/`                               | ⏳ pendente |
| Releases, SBOM, hashes                  | `releases/`                                 | ⏳ pendente |
| Runbook operacional                     | `operations/`                               | ⏳ pendente |
| Arquitetura de IA                       | `ai/`                                       | ⏳ pendente |
| **Arquitetura de MCP**                  | `mcp/08-MCP-ARCHITECTURE.md`                | ✅ completo |
| Estratégia de testes                    | `testing/`                                  | ⏳ pendente |
| Plano de migração por ondas             | `migration/`                                | ⏳ pendente |
| Troubleshooting                         | `troubleshooting/`                          | ⏳ pendente |
| Setup de desenvolvimento                | `development/`                              | ⏳ pendente |
| Fato derivável do código                | **RepoWise** — nunca escrito à mão          | —           |

## Entregáveis do Códice (§101–§104), em ordem

| #   | Documento                            | Status                                 |
| --- | ------------------------------------ | -------------------------------------- |
| 00  | `00-DISCOVERY-REPORT.md` — 25 seções | ⏳ **próximo**                         |
| 01  | `01-TECHNOLOGY-DECISION.md`          | ⏳ (parcialmente coberto por ADR-0001) |
| 02  | `02-TARGET-ARCHITECTURE.md`          | ⏳                                     |
| 03  | `03-DOMAIN-MODEL.md`                 | ⏳                                     |
| 04  | `04-MODULE-BOUNDARIES.md`            | ⏳                                     |
| 05  | `05-DATA-ARCHITECTURE.md`            | ⏳                                     |
| 06  | `06-INTEGRATION-ARCHITECTURE.md`     | ⏳                                     |
| 07  | `07-AI-ARCHITECTURE.md`              | ⏳                                     |
| 08  | `mcp/08-MCP-ARCHITECTURE.md`         | ✅                                     |
| 09  | `09-SECURITY-ARCHITECTURE.md`        | ⏳                                     |
| 10  | `10-UPDATE-ARCHITECTURE.md`          | ⏳                                     |
| 11  | `11-MIGRATION-PLAN.md`               | ⏳                                     |

## ADRs

| ADR                                                   | Assunto                                | Status |
| ----------------------------------------------------- | -------------------------------------- | ------ |
| [0000](decisions/0000-template.md)                    | Template                               | —      |
| [0001](decisions/0001-desktop-runtime.md)             | Runtime desktop: Electron              | Aceito |
| [0002](decisions/0002-mcp-tooling-architecture.md)    | Arquitetura de ferramentas MCP         | Aceito |
| [0003](decisions/0003-renderer-stack.md)              | Renderer: React + Tailwind + shadcn/ui | Aceito |
| [0004](decisions/0004-toolchain-and-quality-gates.md) | Toolchain e quality gates              | Aceito |

**Toda decisão estrutural gera ADR (§30).** Incluindo — especialmente — as rejeitadas (§72).

## Documentação gerada por máquina (§62)

| Artefato                             | Comando                                                    |
| ------------------------------------ | ---------------------------------------------------------- |
| Grafo de dependências                | `npm run arch:graph` → `architecture/dependency-graph.dot` |
| Cobertura de testes                  | `npm run test:coverage` → `coverage/`                      |
| SBOM                                 | `npm run sbom` → `releases/sbom.json`                      |
| Saúde do código, hotspots, dead code | RepoWise (`get_health`, `get_risk`, `get_dead_code`)       |

Artefato gerado **não se edita à mão** e não é fonte de verdade — é derivado.
