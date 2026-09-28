# Matriz de Prontidão — Painel vHUB

- **Data:** 2026-09-28
- **Dono:** `docs/ai/EXECUTION-PLAN.md`
- **Uso:** orientar retomada e impedir que um rascunho seja confundido com autorização de implementação

## Estado por objetivo

| Objetivo        | Artefato                         | Evidência atual                                                  | Bloqueio para aceitar                    |
| --------------- | -------------------------------- | ---------------------------------------------------------------- | ---------------------------------------- |
| O-00/O-01/O-01A | contexto, Discovery e tecnologia | documentos revisados e ferramentas verificadas                   | nenhum conhecido                         |
| O-02            | arquitetura alvo                 | D-01 a D-10 aceitas e ADR-0015 registrado                        | nenhum                                   |
| O-02A           | registro e ADRs                  | respostas do proprietário registradas em 2026-09-27              | nenhum                                   |
| O-03            | modelo de domínio                | regras de instalação, Consumer, retenção, cobrança e atendimento | nenhum para implementação incremental    |
| O-04            | fronteiras de módulos            | donos, ports e direção de dependências                           | detalhar contrato por incremento         |
| O-05            | dados e migrations               | snapshots, retenção e backup possuem decisões aceitas            | schema e restauração por incremento      |
| O-06            | integrações                      | Drive e adapter web aceitos; baseline operacional documentada    | contratos e fakes antes do adapter real  |
| O-07            | IA e atendimento                 | menu, ferramentas, Gemini/OpenAI, fallback e handoff aceitos     | nenhum decisório                         |
| O-08            | MCP                              | configuração e health checks registrados                         | nenhum conhecido                         |
| O-09            | segurança                        | threat model, retenção e cofre possuem decisões aceitas          | runbooks antes de produção               |
| O-10            | update                           | manifesto HTTPS, assinatura, compatibilidade e rollback          | certificado e endpoint antes de publicar |
| O-11            | migração                         | ondas, staging, cutover e rollback                               | ensaio antes de corte real               |
| O-12            | ADRs faltantes                   | D-01 a D-10 e ADR-0015 aceitos                                   | nenhum conhecido                         |
| O-13            | fundação de código               | kernel, IPC, shell e testes; domínio puro autorizado             | implementar atendimento em fatias        |

## Critério de prontidão para efeitos reais

O domínio puro e os contratos estão autorizados. Conectar dados, contas ou envios reais exige:

1. D-01 a D-10 têm resposta explícita, decisor, data, parâmetros testáveis e consequências aceitas;
2. ADRs aceitos não contradizem a arquitetura e o grafo não tem relações órfãs;
3. modelo de domínio, módulos, dados, integrações, IA e segurança deixam de ser rascunhos;
4. fonte e regras financeiras têm evidência e testes de caracterização aprovados;
5. estratégia de backup, segredos, update, rollback e migração possui runbook mínimo;
6. `npm run verify` e testes de arquitetura continuam verdes após os contratos iniciais.

## Retomada recomendada

O próximo incremento deve implementar o menu de atendimento como domínio puro, com testes para
saudação única, opções, expiração, handoff e fallback. Depois criar contratos e fakes, sem conectar
sessão, chave ou banco real no mesmo incremento.
