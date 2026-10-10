# Documentação — Painel vHUB

> §28: _"A documentação não será um README decorativo. Ela será parte do sistema."_
> §78: **cada verdade tem exatamente um dono.** Se você encontrar a mesma informação em
> dois lugares, isso é um bug de documentação — corrija apagando a cópia.

## Mapa de propriedade (§78)

| Verdade                                 | Dono único                                                      | Estado                                                                    |
| --------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Arquitetura alvo                        | `02-TARGET-ARCHITECTURE.md`                                     | 🟡 revisão final                                                          |
| Vocabulário de domínio                  | `03-DOMAIN-MODEL.md`                                            | 🟡 revisão final                                                          |
| Fronteiras de módulos                   | `04-MODULE-BOUNDARIES.md`                                       | 🟡 revisão final                                                          |
| Arquitetura de dados                    | `05-DATA-ARCHITECTURE.md`                                       | 🟡 revisão final                                                          |
| Integrações e adapters                  | `06-INTEGRATION-ARCHITECTURE.md`                                | 🟡 revisão final                                                          |
| IA e atendimento                        | `07-AI-ARCHITECTURE.md`                                         | ✅ aceito                                                                 |
| Segurança e privacidade                 | `09-SECURITY-ARCHITECTURE.md`                                   | 🟡 revisão final                                                          |
| Update e distribuição                   | `10-UPDATE-ARCHITECTURE.md`                                     | 🟡 rascunho                                                               |
| Migração por ondas                      | `11-MIGRATION-PLAN.md`                                          | 🟡 revisão final                                                          |
| Decisões                                | `decisions/` (ADR)                                              | ✅ 16 ADRs aceitos                                                        |
| Relações entre decisões, riscos, dívida | `.knowledge/project-graph.jsonl`                                | ✅ ativo                                                                  |
| Regras de negócio por domínio           | `domains/`                                                      | 🟡 inclui atendimento, persistência, campanhas e compatibilidade Consumer |
| Contratos (ports)                       | `contracts/` + o source em `src/contracts/`                     | 🚧 atendimento v1 implementado                                            |
| Fluxos críticos (Mermaid, §71)          | `flows/`                                                        | ⏳ pendente                                                               |
| Banco, schema, migrations               | `database/`                                                     | ⏳ pendente                                                               |
| Integrações externas                    | `integrations/`                                                 | 🚧 validação real assistida                                               |
| Segurança e dados sensíveis             | `security/`                                                     | ⏳ pendente                                                               |
| Build, package, installer               | `deployment/`                                                   | ⏳ pendente                                                               |
| Releases, SBOM, hashes                  | `releases/`                                                     | ⏳ pendente                                                               |
| Runbook operacional                     | [Piloto WhatsApp](operations/piloto-whatsapp-dois-celulares.md) | 🚧 teste assistido com duas contas próprias                               |
| Contexto universal para agentes         | `ai/PROJECT-CONTEXT.md`                                         | ✅ ativo                                                                  |
| Plano de execução retomável             | `ai/EXECUTION-PLAN.md`                                          | ✅ ativo                                                                  |
| Registro de decisões                    | `ai/DECISION-REGISTER.md`                                       | ✅ concluído                                                              |
| Ficha de respostas do proprietário      | `ai/OWNER-DECISION-SHEET.md`                                    | ✅ concluída                                                              |
| Matriz de prontidão                     | `ai/READINESS-MATRIX.md`                                        | ✅ ativo                                                                  |
| Arquitetura de IA                       | `07-AI-ARCHITECTURE.md`                                         | ✅ aceita                                                                 |
| **Discovery do legado e do produto**    | `00-DISCOVERY-REPORT.md`                                        | ✅ completo                                                               |
| **Arquitetura de MCP**                  | `mcp/08-MCP-ARCHITECTURE.md`                                    | ✅ completo                                                               |
| **GitHub MCP e commits**                | `development/github-mcp.md`                                     | ✅ completo                                                               |
| Estratégia de testes                    | `testing/`                                                      | ⏳ pendente                                                               |
| Plano de migração por ondas             | `migration/`                                                    | ⏳ pendente                                                               |
| Troubleshooting                         | `troubleshooting/`                                              | ⏳ pendente                                                               |
| Setup de desenvolvimento                | `development/`                                                  | ⏳ pendente                                                               |
| Fato derivável do código                | **RepoWise** — nunca escrito à mão                              | —                                                                         |

## Entregáveis do Códice (§101–§104), em ordem

| #   | Documento                            | Status                     |
| --- | ------------------------------------ | -------------------------- |
| 00  | `00-DISCOVERY-REPORT.md` — 25 seções | ✅ concluído em 2026-09-25 |
| 01  | `01-TECHNOLOGY-DECISION.md`          | ✅ concluído em 2026-09-25 |
| 02  | `02-TARGET-ARCHITECTURE.md`          | 🟡 rascunho para revisão   |
| 03  | `03-DOMAIN-MODEL.md`                 | 🟡 rascunho para revisão   |
| 04  | `04-MODULE-BOUNDARIES.md`            | 🟡 rascunho para revisão   |
| 05  | `05-DATA-ARCHITECTURE.md`            | 🟡 rascunho para revisão   |
| 06  | `06-INTEGRATION-ARCHITECTURE.md`     | 🟡 rascunho para revisão   |
| 07  | `07-AI-ARCHITECTURE.md`              | 🟡 rascunho para revisão   |
| 08  | `mcp/08-MCP-ARCHITECTURE.md`         | ✅                         |
| 09  | `09-SECURITY-ARCHITECTURE.md`        | 🟡 rascunho para revisão   |
| 10  | `10-UPDATE-ARCHITECTURE.md`          | 🟡 rascunho para revisão   |
| 11  | `11-MIGRATION-PLAN.md`               | 🟡 rascunho para revisão   |

## ADRs

| ADR                                                     | Assunto                                       | Status |
| ------------------------------------------------------- | --------------------------------------------- | ------ |
| [0000](decisions/0000-template.md)                      | Template                                      | —      |
| [0001](decisions/0001-desktop-runtime.md)               | Runtime desktop: Electron                     | Aceito |
| [0002](decisions/0002-mcp-tooling-architecture.md)      | Arquitetura de ferramentas MCP                | Aceito |
| [0003](decisions/0003-renderer-stack.md)                | Renderer: React + Tailwind + shadcn/ui        | Aceito |
| [0004](decisions/0004-toolchain-and-quality-gates.md)   | Toolchain e quality gates                     | Aceito |
| [0005](decisions/0005-installation-scope.md)            | Escopo de loja por instalação                 | Aceito |
| [0006](decisions/0006-whatsapp-channel.md)              | Automação web e adapter substituível          | Aceito |
| [0007](decisions/0007-consumer-source.md)               | Fonte de dados Consumer/Firebird              | Aceito |
| [0008](decisions/0008-consent-and-suppression.md)       | Consentimento e supressão                     | Aceito |
| [0009](decisions/0009-ai-provider-governance.md)        | Provedor de IA e fallback                     | Aceito |
| [0010](decisions/0010-licensing-and-activation.md)      | Licenciamento e ativação                      | Aceito |
| [0011](decisions/0011-data-governance-retention.md)     | Governança, retenção e exclusão               | Aceito |
| [0012](decisions/0012-branding-and-white-label.md)      | Marca vHUB e personalização da loja           | Aceito |
| [0013](decisions/0013-secrets-and-session-backup.md)    | Backup de segredos e sessão                   | Aceito |
| [0014](decisions/0014-assisted-collections.md)          | Cobrança assistida com confirmação individual | Aceito |
| [0015](decisions/0015-personalized-whatsapp-service.md) | Atendimento personalizado no WhatsApp         | Aceito |

**Toda decisão estrutural gera ADR (§30).** Incluindo — especialmente — as rejeitadas (§72).

Complementos aceitos em 2026-10-10:

- [ADR-0016 — validade Consumer e publicação diária](decisions/0016-validade-consumer-e-pedidos-assistidos.md).
- [ADR-0017 — retomada individual e telefones Consumer](decisions/0017-retomada-bot-e-telefones-consumer.md).

## Documentação gerada por máquina (§62)

| Artefato                             | Comando                                                    |
| ------------------------------------ | ---------------------------------------------------------- |
| Grafo de dependências                | `npm run arch:graph` → `architecture/dependency-graph.dot` |
| Cobertura de testes                  | `npm run test:coverage` → `coverage/`                      |
| SBOM                                 | `npm run sbom` → `releases/sbom.json`                      |
| Saúde do código, hotspots, dead code | RepoWise (`get_health`, `get_risk`, `get_dead_code`)       |

Artefato gerado **não se edita à mão** e não é fonte de verdade — é derivado.
