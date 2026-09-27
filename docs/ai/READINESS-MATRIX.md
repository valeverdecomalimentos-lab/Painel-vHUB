# Matriz de Prontidão — Painel vHUB

- **Data:** 2026-09-25
- **Dono:** `docs/ai/EXECUTION-PLAN.md`
- **Uso:** orientar retomada e impedir que um rascunho seja confundido com autorização de implementação

## Estado por objetivo

| Objetivo        | Artefato                         | Evidência atual                                                       | Bloqueio para aceitar                                  |
| --------------- | -------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------ |
| O-00/O-01/O-01A | contexto, Discovery e tecnologia | documentos revisados e ferramentas verificadas                        | nenhum conhecido                                       |
| O-02            | arquitetura alvo                 | topologia, camadas e fluxos documentados                              | decisões D-01 a D-10                                   |
| O-02A           | registro e ADRs                  | D-01 a D-08, D-10 com ADR; D-09 sem ADR                               | respostas do proprietário                              |
| O-03            | modelo de domínio                | vocabulário e invariantes provisórios                                 | decisões de escopo, consentimento, dados e finanças    |
| O-04            | fronteiras de módulos            | donos, ports e direção de dependências                                | O-03 e decisões de integração                          |
| O-05            | dados e migrations               | compartimentos, snapshots e restauração                               | Consumer, retenção, finanças e segredos                |
| O-06            | integrações                      | adapters, retries e falhas classificadas                              | canal, Consumer, IA, licença e segredos                |
| O-07            | IA e atendimento                 | ferramentas, contexto mínimo e fallback                               | consentimento, IA, retenção e finanças                 |
| O-08            | MCP                              | configuração e health checks registrados                              | nenhum conhecido                                       |
| O-09            | segurança                        | threat model, IPC e resposta a incidentes                             | isolamento, retenção, finanças e segredos              |
| O-10            | update                           | assinatura, canais, compatibilidade e rollback                        | licença, backup e distribuição                         |
| O-11            | migração                         | ondas, staging, cutover e rollback                                    | fonte Consumer, consentimento, retenção e finanças     |
| O-12            | ADRs faltantes                   | D-09 ainda sem ADR por gatilho financeiro                             | confirmação da fonte financeira                        |
| O-13            | fundação de código               | kernel, IPC somente leitura, shell visual acessível e testes iniciais | domínio, schema e adapters reais dependem das decisões |

## Critério de prontidão para O-13

O código de domínio só pode começar quando:

1. D-01 a D-10 têm resposta explícita, decisor, data e consequências aceitas;
2. ADRs aceitos não contradizem a arquitetura e o grafo não tem relações órfãs;
3. modelo de domínio, módulos, dados, integrações, IA e segurança deixam de ser rascunhos;
4. fonte e regras financeiras têm evidência e testes de caracterização aprovados;
5. estratégia de backup, segredos, update, rollback e migração possui runbook mínimo;
6. `npm run verify` e testes de arquitetura continuam verdes após os contratos iniciais.

## Retomada recomendada

O próximo agente deve solicitar ou registrar respostas na [ficha do proprietário](OWNER-DECISION-SHEET.md).
Enquanto elas não existirem, pode melhorar documentação, testes de ferramentas e rastreabilidade,
mas não deve criar schema, ports de produção, migrations, adapters reais ou campanhas.
