# Plano de Execução Retomável — Painel vHUB

> Plano curto para dividir o trabalho em objetivos verificáveis e permitir retomada por outra IA.
> O plano orienta a execução; as decisões continuam nos ADRs e documentos proprietários.

## Checkpoint atual

- Data: 2026-09-25
- Fase: pós-Discovery, pré-arquitetura alvo
- Último marco concluído: `docs/01-TECHNOLOGY-DECISION.md`
- Último artefato produzido: `src/renderer/components/painel-shell.tsx`
- Objetivo ativo: `O-02A — decisões bloqueadoras (aguardando proprietário)`
- Próximo objetivo menor: `O-02B — aplicar respostas confirmadas de D-01 a D-10 e fechar arquitetura`
- Código de domínio autorizado: não
- Legado externo: somente leitura
- Grafo autoral: `.knowledge/project-graph.jsonl`

## Como retomar

1. Ler `AGENTS.md`, `CLAUDE.md` e `docs/ai/PROJECT-CONTEXT.md`.
2. Ler este checkpoint e verificar o status do Git antes de editar.
3. Ler o documento proprietário do objetivo ativo e seus insumos.
4. Procurar artefato equivalente antes de criar outro.
5. Executar o objetivo menor mais próximo que não tenha gatilho do §98.
6. Validar o artefato, atualizar este checkpoint e o grafo.
7. Parar ao concluir o objetivo menor; não acumular mudanças sem checkpoint.

## Objetivos pequenos

| ID    | Objetivo                        | Saída principal                            | Estado                                                                               |
| ----- | ------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------ |
| O-00  | Preparar contexto e ferramentas | contexto, Serena, RepoWise e MCP portáveis | concluído                                                                            |
| O-01  | Consolidar Discovery            | `docs/00-DISCOVERY-REPORT.md`              | concluído                                                                            |
| O-01A | Registrar tecnologia            | `docs/01-TECHNOLOGY-DECISION.md`           | concluído                                                                            |
| O-02  | Definir arquitetura alvo        | `docs/02-TARGET-ARCHITECTURE.md`           | revisão                                                                              |
| O-02A | Registrar decisões bloqueadoras | `docs/ai/DECISION-REGISTER.md`             | ADRs D-01 a D-08, D-10 e ficha de resposta preparados; D-09 aguarda fonte financeira |
| O-03  | Definir domínios e linguagem    | `docs/03-DOMAIN-MODEL.md`                  | rascunho não normativo; revisão bloqueada por decisões                               |
| O-04  | Fechar fronteiras de módulos    | `docs/04-MODULE-BOUNDARIES.md`             | rascunho não normativo; revisão bloqueada por decisões                               |
| O-05  | Definir dados e migrations      | `docs/05-DATA-ARCHITECTURE.md`             | rascunho não normativo; revisão bloqueada por decisões                               |
| O-06  | Definir integrações e adapters  | `docs/06-INTEGRATION-ARCHITECTURE.md`      | rascunho não normativo; revisão bloqueada por decisões                               |
| O-07  | Definir IA e atendimento        | `docs/07-AI-ARCHITECTURE.md`               | rascunho não normativo; revisão bloqueada por decisões                               |
| O-08  | Revisar ferramentas de contexto | `docs/mcp/08-MCP-ARCHITECTURE.md`          | concluído                                                                            |
| O-09  | Fechar segurança e privacidade  | `docs/09-SECURITY-ARCHITECTURE.md`         | rascunho não normativo; revisão bloqueada por decisões                               |
| O-10  | Definir update e distribuição   | `docs/10-UPDATE-ARCHITECTURE.md`           | rascunho não normativo; revisão bloqueada por decisões                               |
| O-11  | Definir migração por ondas      | `docs/11-MIGRATION-PLAN.md`                | rascunho não normativo; revisão bloqueada por decisões                               |
| O-12  | Registrar ADRs faltantes        | `docs/decisions/NNNN-*.md`                 | D-09 aguardando fonte financeira; demais ADRs estruturais preparados                 |
| O-13  | Implementar fundação            | código modular + contratos + testes        | em progresso: kernel, IPC, shell visual acessível e testes; domínio ainda bloqueado  |

`O-02` só passa de `revisão` para `concluído` após confirmação do proprietário sobre as decisões
bloqueadoras listadas no documento. A implementação continua bloqueada.

## Critério de conclusão de cada objetivo

Um objetivo só muda para `concluído` quando possui:

- escopo e não escopo claros;
- entradas rastreáveis e dono documental único;
- alternativas e consequências quando houver decisão;
- fluxos, contratos ou limites testáveis;
- riscos e lacunas explícitos;
- referência no grafo autoral;
- validação proporcional e `git diff --check` limpo.

## Gatilhos de parada

Parar e registrar `aguardando proprietário` em vez de inventar uma resposta quando houver:

- mudança de política financeira ou de envio;
- escolha entre uma loja e várias lojas por instalação;
- acesso ao Firebird de produção;
- decisão sobre WhatsApp oficial ou automação web;
- armazenamento, exportação ou rotação de credenciais;
- perda, migração destrutiva ou retenção de dados;
- licenciamento, ativação, cobrança do produto ou funcionamento offline;
- breaking change em contrato público.

## Formato do próximo checkpoint

Ao terminar um objetivo menor, atualize somente estes campos:

```text
Data:
Objetivo concluído:
Evidências:
Validações:
Decisões abertas:
Próximo objetivo menor:
Arquivos alterados:
```

Não registre segredos, dados reais, sessões WhatsApp, backups ou conteúdo de clientes neste plano.
