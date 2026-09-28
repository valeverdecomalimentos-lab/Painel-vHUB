# Plano de Execução Retomável — Painel vHUB

> Plano curto para dividir o trabalho em objetivos verificáveis e permitir retomada por outra IA.
> O plano orienta a execução; as decisões continuam nos ADRs e documentos proprietários.

## Checkpoint atual

- Data: 2026-09-28
- Fase: decisões concluídas e arquitetura em revisão final
- Último marco concluído: `docs/01-TECHNOLOGY-DECISION.md`
- Último artefato produzido: contrato v1 e recepção transacional do atendimento
- Objetivo ativo: `O-13J — implementar persistência SQLite do atendimento`
- Próximo objetivo menor: `O-13K — caracterizar e conectar entrada do WhatsApp Web`
- Código de domínio autorizado: sim, de forma incremental e com contratos/fakes antes de adapters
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

| ID     | Objetivo                        | Saída principal                            | Estado                                                                                        |
| ------ | ------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------- |
| O-00   | Preparar contexto e ferramentas | contexto, Serena, RepoWise e MCP portáveis | concluído                                                                                     |
| O-01   | Consolidar Discovery            | `docs/00-DISCOVERY-REPORT.md`              | concluído                                                                                     |
| O-01A  | Registrar tecnologia            | `docs/01-TECHNOLOGY-DECISION.md`           | concluído                                                                                     |
| O-02   | Definir arquitetura alvo        | `docs/02-TARGET-ARCHITECTURE.md`           | concluído                                                                                     |
| O-02A  | Registrar decisões bloqueadoras | `docs/ai/DECISION-REGISTER.md`             | concluído: respostas do proprietário registradas em 2026-09-27                                |
| O-02B  | Consolidar decisões confirmadas | ADRs e grafo                               | concluído: D-01 a D-10 aceitas e ADR-0015 registra o atendimento                              |
| O-02C1 | Caracterizar fonte Consumer     | regras de Drive e fallback Firebird        | concluído: baseline real documentado sem abrir backup ou fixar link de cliente                |
| O-02C2 | Caracterizar retenção           | sinais, evidências e autoridade da IA      | concluído: oportunidades separadas de consentimento e envio                                   |
| O-03   | Definir domínios e linguagem    | `docs/03-DOMAIN-MODEL.md`                  | concluído; autorizado para implementação incremental                                          |
| O-04   | Fechar fronteiras de módulos    | `docs/04-MODULE-BOUNDARIES.md`             | concluído; portas serão versionadas por incremento                                            |
| O-05   | Definir dados e migrations      | `docs/05-DATA-ARCHITECTURE.md`             | concluído para fundação; migrations destrutivas continuam bloqueadas                          |
| O-06   | Definir integrações e adapters  | `docs/06-INTEGRATION-ARCHITECTURE.md`      | concluído para contratos e fakes                                                              |
| O-07   | Definir IA e atendimento        | `docs/07-AI-ARCHITECTURE.md`               | concluído: menu, ferramentas, Gemini/OpenAI, fallback e handoff aceitos                       |
| O-08   | Revisar ferramentas de contexto | `docs/mcp/08-MCP-ARCHITECTURE.md`          | concluído                                                                                     |
| O-09   | Fechar segurança e privacidade  | `docs/09-SECURITY-ARCHITECTURE.md`         | concluído para fundação; runbooks permanecem requisito de produção                            |
| O-10   | Definir update e distribuição   | `docs/10-UPDATE-ARCHITECTURE.md`           | concluído; publicação depende de certificado e endpoint                                       |
| O-11   | Definir migração por ondas      | `docs/11-MIGRATION-PLAN.md`                | concluído para ensaios não produtivos                                                         |
| O-12   | Registrar ADRs faltantes        | `docs/decisions/NNNN-*.md`                 | concluído: decisões D-01 a D-10 e atendimento personalizado registrados                       |
| O-13   | Implementar fundação            | código modular + contratos + testes        | em progresso: kernel, IPC, shell e primeiro domínio puro implementados                        |
| O-13A  | Otimizar qualidade de entrega   | CI Windows sem download redundante         | concluído: E2E lança Electron instalado por `npm ci`                                          |
| O-13B  | Evoluir shell visual            | telas navegáveis sem dados operacionais    | concluído: conteúdo de preparação por área e rodapé vHUB                                      |
| O-13C  | Pré-visualizar identidade       | nome da loja controlado localmente         | concluído: nome reflete no shell sem persistência, segredo ou configuração operacional        |
| O-13D  | Pré-visualizar paleta           | paleta de destaque controlada localmente   | concluído: opções pré-validadas refletem no shell sem persistência ou alteração da marca vHUB |
| O-13E  | Expor preparação operacional    | resumo somente leitura e regras D-01       | concluído: identidade local e limites operacionais visíveis, sem contexto ou troca real       |
| O-13F  | Acessibilidade e E2E atuais     | atalho de conteúdo, foco e bundle fresco   | concluído: navegação por teclado sem dados ou IPC; E2E compila antes de executar              |
| O-13G  | Iniciar atendimento no domínio  | menu, gate, conversa e política de estoque | concluído: opt-out/idempotência precedem menu; estoque exige evidência ativa e vigente        |
| O-13H  | Contratar entrada e persistência | schemas e ports versionados                 | concluído: payload externo validado e nenhum fake integra o código de produção                |
| O-13I  | Orquestrar recepção transacional | reserva, supressão, conversa e outbox       | concluído: fluxo testado com dados sintéticos restritos aos testes                            |

As decisões e documentos exigidos pelo §105 estão concluídos. Implementação segue em fatias verticais:
domínio puro, contratos, fakes, aplicação, infraestrutura e interface, com validação em cada etapa.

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
- alteração do adapter de WhatsApp ou da contingência aceita;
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
