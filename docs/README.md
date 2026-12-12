# Documentação — Painel vHUB

> §28: _"A documentação não será um README decorativo. Ela será parte do sistema."_
> §78: **cada verdade tem exatamente um dono.** Se você encontrar a mesma informação em
> dois lugares, isso é um bug de documentação — corrija apagando a cópia.

## Mapa de propriedade (§78)

| Verdade                                 | Dono único                                                      | Estado                                                             |
| --------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------ |
| Arquitetura alvo                        | `02-TARGET-ARCHITECTURE.md`                                     | 🟡 revisão final                                                   |
| Vocabulário de domínio                  | `03-DOMAIN-MODEL.md`                                            | 🟡 revisão final                                                   |
| Fronteiras de módulos                   | `04-MODULE-BOUNDARIES.md`                                       | 🟡 revisão final                                                   |
| Arquitetura de dados                    | `05-DATA-ARCHITECTURE.md`                                       | 🟡 revisão final                                                   |
| Integrações e adapters                  | `06-INTEGRATION-ARCHITECTURE.md`                                | 🟡 revisão final                                                   |
| IA e atendimento                        | `07-AI-ARCHITECTURE.md`                                         | ✅ aceito                                                          |
| Segurança e privacidade                 | `09-SECURITY-ARCHITECTURE.md`                                   | 🟡 revisão final                                                   |
| Update e distribuição                   | `10-UPDATE-ARCHITECTURE.md`                                     | 🟡 rascunho                                                        |
| Migração por ondas                      | `11-MIGRATION-PLAN.md`                                          | 🟡 revisão final                                                   |
| Decisões                                | `decisions/` (ADR)                                              | ✅ 29 ADRs aceitos                                                 |
| Relações entre decisões, riscos, dívida | `.knowledge/project-graph.jsonl`                                | ✅ ativo                                                           |
| Regras de negócio por domínio           | `domains/`                                                      | 🟡 inclui identidade da loja, atendimento, persistência e Consumer |
| Contratos (ports)                       | `contracts/` + o source em `src/contracts/`                     | 🚧 atendimento v1 implementado                                     |
| Fluxos críticos (Mermaid, §71)          | `flows/`                                                        | ⏳ pendente                                                        |
| Banco, schema, migrations               | `database/`                                                     | ⏳ pendente                                                        |
| Integrações externas                    | `integrations/`                                                 | 🚧 validação real assistida                                        |
| Segurança e dados sensíveis             | `security/`                                                     | ⏳ pendente                                                        |
| Build, package, installer               | `deployment/`                                                   | ⏳ pendente                                                        |
| Releases, SBOM, hashes                  | `releases/`                                                     | ⏳ pendente                                                        |
| Runbook operacional                     | [Piloto WhatsApp](operations/piloto-whatsapp-dois-celulares.md) | 🚧 teste assistido com duas contas próprias                        |
| Contexto universal para agentes         | `ai/PROJECT-CONTEXT.md`                                         | ✅ ativo                                                           |
| Plano de execução retomável             | `ai/EXECUTION-PLAN.md`                                          | ✅ ativo                                                           |
| Registro de decisões                    | `ai/DECISION-REGISTER.md`                                       | ✅ concluído                                                       |
| Ficha de respostas do proprietário      | `ai/OWNER-DECISION-SHEET.md`                                    | ✅ concluída                                                       |
| Matriz de prontidão                     | `ai/READINESS-MATRIX.md`                                        | ✅ ativo                                                           |
| Arquitetura de IA                       | `07-AI-ARCHITECTURE.md`                                         | ✅ aceita                                                          |
| **Discovery do legado e do produto**    | `00-DISCOVERY-REPORT.md`                                        | ✅ completo                                                        |
| **Arquitetura de MCP**                  | `mcp/08-MCP-ARCHITECTURE.md`                                    | ✅ completo                                                        |
| **GitHub MCP e commits**                | `development/github-mcp.md`                                     | ✅ completo                                                        |
| Estratégia de testes                    | `testing/`                                                      | ⏳ pendente                                                        |
| Plano de migração por ondas             | `migration/`                                                    | ⏳ pendente                                                        |
| Troubleshooting                         | `troubleshooting/`                                              | ⏳ pendente                                                        |
| Setup de desenvolvimento                | `development/`                                                  | ⏳ pendente                                                        |
| Fato derivável do código                | **RepoWise** — nunca escrito à mão                              | —                                                                  |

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

[ADR-0040 — Perfis comportamentais e campanhas manuais](decisions/0040-perfis-comportamentais-e-campanhas-manuais.md): implementação local e fila com teste/confirmação; piloto comercial pendente.

| ADR                                                                 | Assunto                                       | Status |
| ------------------------------------------------------------------- | --------------------------------------------- | ------ |
| [0000](decisions/0000-template.md)                                  | Template                                      | —      |
| [0001](decisions/0001-desktop-runtime.md)                           | Runtime desktop: Electron                     | Aceito |
| [0002](decisions/0002-mcp-tooling-architecture.md)                  | Arquitetura de ferramentas MCP                | Aceito |
| [0003](decisions/0003-renderer-stack.md)                            | Renderer: React + Tailwind + shadcn/ui        | Aceito |
| [0004](decisions/0004-toolchain-and-quality-gates.md)               | Toolchain e quality gates                     | Aceito |
| [0005](decisions/0005-installation-scope.md)                        | Escopo de loja por instalação                 | Aceito |
| [0006](decisions/0006-whatsapp-channel.md)                          | Automação web e adapter substituível          | Aceito |
| [0007](decisions/0007-consumer-source.md)                           | Fonte de dados Consumer/Firebird              | Aceito |
| [0008](decisions/0008-consent-and-suppression.md)                   | Consentimento e supressão                     | Aceito |
| [0009](decisions/0009-ai-provider-governance.md)                    | Provedor de IA e fallback                     | Aceito |
| [0010](decisions/0010-licensing-and-activation.md)                  | Licenciamento e ativação                      | Aceito |
| [0011](decisions/0011-data-governance-retention.md)                 | Governança, retenção e exclusão               | Aceito |
| [0012](decisions/0012-branding-and-white-label.md)                  | Marca vHUB e personalização da loja           | Aceito |
| [0013](decisions/0013-secrets-and-session-backup.md)                | Backup de segredos e sessão                   | Aceito |
| [0014](decisions/0014-assisted-collections.md)                      | Cobrança assistida com confirmação individual | Aceito |
| [0015](decisions/0015-personalized-whatsapp-service.md)             | Atendimento personalizado no WhatsApp         | Aceito |
| [0043](decisions/0043-publicacao-automatica-validada.md)            | Publicação local segura de commits validados  | Aceito |
| [0044](decisions/0044-admissao-limitada-e-protecao-proatividade.md) | Admissão limitada e proteção de proatividade  | Aceito |

**Toda decisão estrutural gera ADR (§30).** Incluindo — especialmente — as rejeitadas (§72).

Complementos aceitos em 2026-10-10:

- [ADR-0016 — validade Consumer e publicação diária](decisions/0016-validade-consumer-e-pedidos-assistidos.md).
- [ADR-0017 — retomada individual e telefones Consumer](decisions/0017-retomada-bot-e-telefones-consumer.md).

Complementos aceitos em 2026-10-11:

- [ADR-0018 — identidade e cardápio por slots](decisions/0018-identidade-loja-e-cardapio-estruturado.md).
- [ADR-0019 — pedido contextual, IA e comanda revisada](decisions/0019-pedidos-contextuais-ia-e-comanda.md).
- [ADR-0020 — identificação e gestão humana de pedidos](decisions/0020-identificacao-e-gestao-humana-pedidos.md).
- Dono do fluxo: [Pedidos assistidos](domains/pedidos-assistidos.md).

Complemento aceito em 2026-10-12:

- [ADR-0021 — comanda de cozinha, endereço e pagamento escolhido](decisions/0021-comanda-cozinha-endereco-e-pagamento.md).
- [ADR-0022 — escolhas dinâmicas e setores restaurante/hortifruti](decisions/0022-pedidos-dinamicos-restaurante-e-hortifruti.md).
- Complemento ADR-0020: encerrar atendimento e retomar o bot na confirmação de conclusão/cancelamento,
  com retomada individual opcional e gravação atômica. Operação no dono de Pedidos assistidos.

Complemento validado em 2026-10-13:

- [ADR-0023 — MENU do cliente e uma ajuda após cinco minutos](decisions/0023-reinicio-menu-e-continuidade-ia.md).
- [ADR-0024 — retomada segura de rascunho interrompido](decisions/0024-retomada-segura-rascunho-abandonado.md).
- [ADR-0025 — hortifruti simplificado sem IA](decisions/0025-hortifruti-simplificado-sem-ia.md).
- [ADR-0026 — pedido livre no hortifruti e menos perguntas](decisions/0026-pedido-livre-hortifruti-e-menos-perguntas.md).
- [ADR-0027 — IA tradutora de pedidos](decisions/0027-ia-tradutora-de-pedidos.md).
- [ADR-0028 — pausa por mensagem do atendente](decisions/0028-pausa-por-mensagem-do-atendente.md).
- [ADR-0029 — impressora salva por loja](decisions/0029-impressora-salva-por-loja.md).
- Donos: Atendimento personalizado, Pedidos assistidos e Persistência. Assumir no painel pausa
  ajuda/IA; MENU conserva pedidos confirmados e histórico.

Complemento aceito em 2026-10-16:

- [ADR-0030 — consulta financeira própria e origem do backup manual](decisions/0030-consulta-financeira-e-origem-backup-manual.md).
- Donos: Atendimento personalizado e Fonte Consumer; até dez compras, telefone verificado e único,
  validade de origem preservada.

Complemento de seleção financeira:
[ADR-0031 — cadastro ativo mais recente](decisions/0031-cadastro-ativo-mais-recente-no-financeiro.md).
Ignorar excluídos e usar criação comprovada em duplicados; demais critérios de consulta preservados.

Complemento aceito em 2026-10-17:
[ADR-0032 — liberação manual de pedido e escolhas agrupadas](decisions/0032-liberacao-manual-de-pedido-e-escolhas-agrupadas.md).

[ADR-0033 — quentinha, entrega/retirada e troco](decisions/0033-quentinha-delivery-e-troco.md).
Operação e limites no dono de Pedidos assistidos.

Complementos aceitos em 2026-10-19 e 2026-10-20:

- [ADR-0034 — atualização Consumer, endereço e rascunho impresso](decisions/0034-atualizacao-automatica-consumer-e-rascunho.md).
- [ADR-0035 — continuação configurável após confirmação](decisions/0035-continuacao-configuravel-apos-confirmacao.md).
- [ADR-0036 — prévia recebida, produção e operação compacta](decisions/0036-previa-recebida-producao-e-operacao-compacta.md).
- [ADR-0037 — cozinha após montagem e várias quentinhas](decisions/0037-cozinha-apos-montagem-e-varias-quentinhas.md).
- [ADR-0038 — IA em dúvidas e pedidos sem duplicação](decisions/0038-ia-em-duvidas-e-pedidos-sem-duplicacao.md).
- [ADR-0039 — pedido natural incremental e pagamento na retirada](decisions/0039-pedido-natural-incremental-e-pagamento-na-retirada.md).
- Donos: Pedidos assistidos, Atendimento personalizado e Persistência; alerta local e cartões
  compactos acompanham o fluxo de impressão manual.

Complemento do atendimento e cozinha:
[ADR-0042 — pedidos individuais, conversa adaptativa e impressão automática](decisions/0042-pedidos-individuais-conversa-e-impressao-automatica.md).
Operação e limites atuais pertencem a [Pedidos assistidos](domains/pedidos-assistidos.md).

## Documentação gerada por máquina (§62)

| Artefato                             | Comando                                                    |
| ------------------------------------ | ---------------------------------------------------------- |
| Grafo de dependências                | `npm run arch:graph` → `architecture/dependency-graph.dot` |
| Cobertura de testes                  | `npm run test:coverage` → `coverage/`                      |
| SBOM                                 | `npm run sbom` → `releases/sbom.json`                      |
| Saúde do código, hotspots, dead code | RepoWise (`get_health`, `get_risk`, `get_dead_code`)       |

Artefato gerado **não se edita à mão** e não é fonte de verdade — é derivado.
