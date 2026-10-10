# Plano de Execução Retomável — Painel vHUB

> Plano curto para dividir o trabalho em objetivos verificáveis e permitir retomada por outra IA.
> O plano orienta a execução; as decisões continuam nos ADRs e documentos proprietários.

## Checkpoint atual

- Data: 2026-10-10
- Fase: implementação incremental de integrações reais assistidas
- Último marco concluído: `docs/01-TECHNOLOGY-DECISION.md`
- Último artefato produzido: retomada individual auditada e complementação persistida de telefones Consumer
- Objetivo ativo: `O-13K — entrada real do WhatsApp e resposta transacional`
- Próximo objetivo menor: ensaiar retomada/menu e financeiro próprio na nova compilação, depois reconciliar resultados contra o legado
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

| ID     | Objetivo                           | Saída principal                            | Estado                                                                                                                                |
| ------ | ---------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| O-00   | Preparar contexto e ferramentas    | contexto, Serena, RepoWise e MCP portáveis | concluído                                                                                                                             |
| O-01   | Consolidar Discovery               | `docs/00-DISCOVERY-REPORT.md`              | concluído                                                                                                                             |
| O-01A  | Registrar tecnologia               | `docs/01-TECHNOLOGY-DECISION.md`           | concluído                                                                                                                             |
| O-02   | Definir arquitetura alvo           | `docs/02-TARGET-ARCHITECTURE.md`           | concluído                                                                                                                             |
| O-02A  | Registrar decisões bloqueadoras    | `docs/ai/DECISION-REGISTER.md`             | concluído: respostas do proprietário registradas em 2026-09-27                                                                        |
| O-02B  | Consolidar decisões confirmadas    | ADRs e grafo                               | concluído: D-01 a D-10 aceitas e ADR-0015 registra o atendimento                                                                      |
| O-02C1 | Caracterizar fonte Consumer        | regras de Drive e fallback Firebird        | concluído: baseline real documentado sem abrir backup ou fixar link de cliente                                                        |
| O-02C2 | Caracterizar retenção              | sinais, evidências e autoridade da IA      | concluído: oportunidades separadas de consentimento e envio                                                                           |
| O-03   | Definir domínios e linguagem       | `docs/03-DOMAIN-MODEL.md`                  | concluído; autorizado para implementação incremental                                                                                  |
| O-04   | Fechar fronteiras de módulos       | `docs/04-MODULE-BOUNDARIES.md`             | concluído; portas serão versionadas por incremento                                                                                    |
| O-05   | Definir dados e migrations         | `docs/05-DATA-ARCHITECTURE.md`             | concluído para fundação; migrations destrutivas continuam bloqueadas                                                                  |
| O-06   | Definir integrações e adapters     | `docs/06-INTEGRATION-ARCHITECTURE.md`      | concluído para contratos e fakes                                                                                                      |
| O-07   | Definir IA e atendimento           | `docs/07-AI-ARCHITECTURE.md`               | concluído: menu, ferramentas, Gemini/OpenAI, fallback e handoff aceitos                                                               |
| O-08   | Revisar ferramentas de contexto    | `docs/mcp/08-MCP-ARCHITECTURE.md`          | concluído                                                                                                                             |
| O-09   | Fechar segurança e privacidade     | `docs/09-SECURITY-ARCHITECTURE.md`         | concluído para fundação; runbooks permanecem requisito de produção                                                                    |
| O-10   | Definir update e distribuição      | `docs/10-UPDATE-ARCHITECTURE.md`           | concluído; publicação depende de certificado e endpoint                                                                               |
| O-11   | Definir migração por ondas         | `docs/11-MIGRATION-PLAN.md`                | concluído para ensaios não produtivos                                                                                                 |
| O-12   | Registrar ADRs faltantes           | `docs/decisions/NNNN-*.md`                 | concluído: decisões D-01 a D-10 e atendimento personalizado registrados                                                               |
| O-13   | Implementar fundação               | código modular + contratos + testes        | em progresso: kernel, IPC, shell e primeiro domínio puro implementados                                                                |
| O-13A  | Otimizar qualidade de entrega      | CI Windows sem download redundante         | concluído: E2E lança Electron instalado por `npm ci`                                                                                  |
| O-13B  | Evoluir shell visual               | telas navegáveis sem dados operacionais    | concluído: conteúdo de preparação por área e rodapé vHUB                                                                              |
| O-13C  | Pré-visualizar identidade          | nome da loja controlado localmente         | concluído: nome reflete no shell sem persistência, segredo ou configuração operacional                                                |
| O-13D  | Pré-visualizar paleta              | paleta de destaque controlada localmente   | concluído: opções pré-validadas refletem no shell sem persistência ou alteração da marca vHUB                                         |
| O-13E  | Expor preparação operacional       | resumo somente leitura e regras D-01       | concluído: identidade local e limites operacionais visíveis, sem contexto ou troca real                                               |
| O-13F  | Acessibilidade e E2E atuais        | atalho de conteúdo, foco e bundle fresco   | concluído: navegação por teclado sem dados ou IPC; E2E compila antes de executar                                                      |
| O-13G  | Iniciar atendimento no domínio     | menu, gate, conversa e política de estoque | concluído: opt-out/idempotência precedem menu; estoque exige evidência ativa e vigente                                                |
| O-13H  | Contratar entrada e persistência   | schemas e ports versionados                | concluído: payload externo validado e nenhum fake integra o código de produção                                                        |
| O-13I  | Orquestrar recepção transacional   | reserva, supressão, conversa e outbox      | concluído: fluxo testado com dados sintéticos restritos aos testes                                                                    |
| O-13I1 | Preferências por finalidade        | opt-out granular e confirmação             | concluído: divulgação, retenção, cobrança cordial ou todas as mensagens proativas                                                     |
| O-13J  | Persistir atendimento e outbox     | SQLite, migration e transação local        | concluído para resposta reativa: schema v2, reserva, comprovante, retenção e recuperação conservadora                                 |
| O-13J1 | Limitar memória e uso de IA        | contexto mínimo, contador e orçamento      | pendente; antecede adapters Gemini/OpenAI e qualquer chamada externa                                                                  |
| O-13K0 | Validar integrações reais          | QR/status/envio manual + diagnóstico fonte | em progresso: pareamento e envio manual aprovados; reset e restauração pendentes                                                      |
| O-13K  | Conectar entrada do WhatsApp       | eventos recebidos no fluxo transacional    | implementado e coberto por testes; aguarda piloto assistido com as duas contas próprias                                               |
| O-13L  | Importar snapshot Consumer         | download, staging e snapshot transacional  | implementados: extração dos 12 grupos, projeção, origem e monitor diário; pendem reconciliação real e agenda de importação automática |
| O-13M  | Empacotar instalador Windows       | `win-unpacked`, NSIS e assinatura          | parcial: NSIS gerado localmente; executável passou E2E e QR real; pendem assinatura e ensaio de instalação                            |
| O-13N  | Configurar credenciais de IA       | cofre local Gemini/OpenAI e interface      | concluído: `safeStorage`, substituição/remoção e estado sem reexibir segredo; adapters reais pendentes                                |
| O-13O  | Corrigir ergonomia da sessão QR    | sessão da loja ativa sem campo de loja     | concluído: QR não depende do renderer; contexto local deriva identidade opaca por loja ativa                                          |
| O-13P  | Caracterizar campanhas do legado   | seleção, teste e confirmação individual    | concluído: promoção preservará wizard; cobrança coletiva permanece rejeitada; implementação depende de outbox                         |
| O-13Q  | Corrigir auditoria de dependências | Electron e transitivas sem alerta alto     | pendente: `npm audit` de 2026-10-04 encontrou 9 alertas altos; exige atualização e regressão em fatia própria                         |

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

## Correção de retomada e telefones — 2026-10-10

Implementada retomada individual com confirmação, auditoria, controle concorrente e bloqueio de
entradas anteriores em fila. Implementada extração dos telefones principal/recados separados do
celular e perfil administrativo por ID. Schema da projeção SQLite Consumer v3 complementa somente os campos omitidos,
sem reescrever registros originais nem renovar a data de backup. O ensaio local reextraiu os doze
grupos da cópia autorizada e confirmou invariância da base e dos metadados. Nenhum dado real de
cliente entrou no repositório ou foi enviado a provedor de IA.

Decisão: [ADR-0017](../decisions/0017-retomada-bot-e-telefones-consumer.md). Reconciliação financeira
com o legado, pedidos estruturados, IA e campanhas continuam pendentes. `dead:check` mantém achados
preexistentes; não declarar `verify` verde enquanto houver esse bloqueio.

Validação: 53 arquivos e 451 testes unitários/integração aprovados; build e 12 testes Electron E2E
aprovados, incluindo retomada pela ponte real sem gerar saída. Formatação, lint, tipos e arquitetura
aprovados. Grafo regenerado; grafo autoral com 101 entidades, 199 relações e zero órfãs.
`verify` para em `dead:check` nos seis exports e nove tipos preexistentes não utilizados.

A retomada foi aplicada somente à conversa de teste autorizada, com auditoria. Outras conversas,
contagens de eventos, preferências e outbox foram preservadas; nenhum envio foi disparado.
O aplicativo já aberto precisa ser reiniciado para carregar a nova interface e os novos leitores.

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
