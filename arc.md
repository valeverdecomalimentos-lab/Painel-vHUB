Sim. O seu exemplo já tem a direção correta, mas ainda trata a arquitetura principalmente como **uma boa implementação**. O que você realmente está buscando é algo mais rigoroso: um **sistema de engenharia do próprio projeto**, onde arquitetura, documentação, conhecimento, IA, MCPs, CI/CD, segurança, atualização, testes, migração e evolução futura formem uma única estrutura.

Também validei o repositório atual. Ele já revela exatamente o problema que você descreveu: o projeto possui `core`, `dashboard`, `templates`, `tests`, Electron, preload, importadores, IA, WhatsApp, persistência, Firebird/Consumer, Google Drive e vários scripts de execução/build. Ou seja, ele funciona, mas já existem vários domínios diferentes convivendo no mesmo organismo. O novo prompt abaixo força a IA a **entender esse organismo antes de decidir como reconstruí-lo**, sem simplesmente aplicar Clean Architecture de maneira dogmática.

Um ponto importante que incorporei: **Serena e Filesystem MCP não devem ser tratados como obrigatórios simultaneamente só porque ambos parecem úteis**. A própria documentação do Serena alerta para sobreposição/conflito com Filesystem MCP e mostra que Serena já oferece operações semânticas de filesystem, símbolos, referências e memória. ([GitHub][1]) Portanto, o prompt passa a exigir uma **arquitetura de ferramentas**, e não uma coleção indiscriminada de MCPs.

Abaixo está a versão que eu usaria como **Master Prompt / Códice Arquitetural definitivo**.

# 🏛️ CÓDICE ARQUITETURAL

## VALE VERDE BOT DE COBRANÇAS

### Especificação Magna para Reconstrução, Arquitetura, Documentação, IA, Automação e Evolução do Sistema

---

# 0. DIRETIVA ABSOLUTA

Você não está sendo contratado para simplesmente "melhorar um código".

Você está sendo encarregado de transformar um **protótipo funcional em produção, evoluído organicamente ao longo do tempo**, em uma **plataforma de software sistematicamente projetada**.

O repositório atual é funcional e possui valor real.

Ele NÃO deve ser tratado como lixo.

Ele deve ser tratado como:

> **Sistema Legado Vivo + Fonte de Regras de Negócio + Evidência Operacional + Material de Migração.**

O objetivo não é destruir o que funciona.

O objetivo é:

> **extrair o que existe de correto, identificar tudo que está acoplado, implícito, redundante, frágil ou perigoso e reconstruir a fundação para que o crescimento futuro seja previsível.**

O projeto deve deixar de depender de memória humana, conhecimento tácito, convenções informais ou decisões espalhadas pelo código.

A arquitetura final deve tornar:

**o caminho correto = o caminho mais fácil**

e

**o caminho incorreto = difícil de implementar, fácil de detectar e impossível de passar despercebido.**

---

# 1. IDENTIDADE DO PROJETO

Projeto:

`valeverdecomalimentos-lab/Bot-cobrancas`

Nome funcional:

**Vale Verde Bot de Cobranças**

Contexto atual conhecido:

- aplicação desktop Windows;
- Electron;
- Node.js;
- dashboard;
- automação WhatsApp;
- importação de dados;
- arquivos PDF;
- planilhas;
- backups Consumer;
- Firebird;
- Google Drive;
- campanhas;
- templates;
- clientes;
- produtos;
- histórico;
- persistência local;
- relatórios;
- IA;
- testes unitários;
- testes E2E;
- build/installer.

O repositório atual deve ser analisado diretamente antes de qualquer decisão.

Não presuma que README, nomes de arquivos ou comentários estejam corretos.

A implementação existente é a fonte primária de comportamento observável.

---

# 2. PRINCÍPIO FUNDAMENTAL

## NÃO CODIFIQUE PRIMEIRO.

Antes de escrever ou modificar código:

1. observar;
2. mapear;
3. compreender;
4. modelar;
5. documentar;
6. questionar;
7. decidir;
8. validar;
9. só então implementar.

Nunca faça:

> "Vi um problema → criei uma classe."

Faça:

> "Vi um problema → descobri sua origem → determinei seu domínio → identifiquei dependências → verifiquei se já existe solução → atualizei o grafo → defini o contrato → defini testes → então implementei."

---

# 3. MISSÃO PRINCIPAL

Transformar o sistema atual em uma plataforma:

- modular;
- tipada;
- testável;
- observável;
- segura;
- auditável;
- atualizável remotamente;
- resiliente;
- documentada;
- extensível;
- preparada para IA;
- preparada para novos canais;
- preparada para novos bancos/fontes de dados;
- preparada para novas formas de cobrança;
- preparada para evolução do domínio;
- resistente à duplicação;
- resistente a acoplamento;
- resistente a regressões;
- resistente a "gambiarras".

---

# 4. PRIMEIRA REGRA: PRESERVAR O QUE FUNCIONA

Não reescreva o sistema inteiro por estética.

Para cada componente existente, classifique-o como:

- `KEEP`
- `REFACTOR`
- `EXTRACT`
- `REPLACE`
- `DEPRECATE`
- `REMOVE`
- `UNKNOWN`

Cada decisão precisa possuir justificativa.

Nenhuma funcionalidade existente pode desaparecer simplesmente porque não está documentada.

Antes de remover qualquer comportamento, determine:

- quem utiliza;
- por que existe;
- qual problema resolve;
- se existe dependência implícita;
- se existe dependência externa;
- se é regra de negócio;
- se é workaround;
- se é legado;
- se é redundante;
- se é bug;
- se existe cobertura de teste;
- se existe comportamento que usuários dependem.

---

# 5. FASE ZERO — CONGELAMENTO FORENSE DO SISTEMA ATUAL

Antes de qualquer refatoração:

crie uma fotografia completa do estado atual.

Documente:

```text
CURRENT_SYSTEM_SNAPSHOT
```

Inclua:

- árvore do projeto;
- dependências;
- scripts;
- entrypoints;
- processos;
- IPC;
- preload;
- renderer;
- main process;
- serviços;
- módulos;
- bancos;
- arquivos;
- integrações;
- APIs;
- automações;
- jobs;
- eventos;
- configurações;
- variáveis de ambiente;
- credenciais;
- armazenamento local;
- arquivos temporários;
- importadores;
- exportadores;
- relatórios;
- IA;
- WhatsApp;
- Google Drive;
- Firebird;
- Consumer;
- testes;
- build;
- installer;
- scripts PowerShell/BAT;
- comportamento de inicialização;
- comportamento de encerramento;
- tratamento de erros;
- logs;
- mecanismos de recuperação.

Crie também:

```text
BEHAVIORAL_BASELINE
```

O objetivo é registrar:

> "Como o sistema realmente funciona hoje?"

Não:

> "Como acreditamos que ele funciona."

---

# 6. MAPA DE DOMÍNIO

Identifique todos os domínios existentes.

Exemplo inicial, a ser VALIDADO e não assumido:

```text
Customer
Product
Debt
Payment
Billing
Campaign
Message
Template
WhatsApp
Import
Export
Consumer
Firebird
GoogleDrive
Report
AI
Configuration
Authentication
Persistence
Notification
Audit
Update
Application
```

Para cada domínio determine:

- responsabilidade;
- entidades;
- value objects;
- comandos;
- queries;
- eventos;
- invariantes;
- políticas;
- serviços;
- dependências;
- fontes externas;
- persistência;
- fronteiras;
- testes.

---

# 7. MAPA DE DEPENDÊNCIAS

Construa um grafo:

```text
Domain
  ↓
Application
  ↓
Ports
  ↓
Infrastructure
  ↓
External Systems
```

Nenhum domínio deve depender diretamente de:

- Electron;
- DOM;
- filesystem;
- banco;
- WhatsApp;
- Google Drive;
- Firebird;
- HTTP;
- IA;
- SDK externo.

Essas dependências devem ser abstraídas atrás de contratos apropriados.

---

# 8. ARQUITETURA ALVO

Avalie objetivamente:

- Clean Architecture;
- Hexagonal Architecture;
- Modular Monolith;
- Domain-Driven Design;
- Vertical Slices;
- Ports & Adapters;
- CQRS onde realmente fizer sentido;
- Event-driven architecture onde realmente fizer sentido.

Não aplique padrões apenas porque parecem sofisticados.

A arquitetura deve ser:

> **a menor arquitetura capaz de suportar corretamente os requisitos presentes e futuros conhecidos.**

Evite:

- microserviços prematuros;
- abstrações artificiais;
- interfaces sem necessidade;
- factories inúteis;
- repositories genéricos demais;
- "Service" como classe Deus;
- utilitários globais;
- singleton indiscriminado;
- eventos para tudo;
- CQRS por moda.

---

# 9. PRINCÍPIO DE MODULARIDADE

Cada módulo deve possuir:

```text
module/
├── domain/
├── application/
├── infrastructure/
├── contracts/
├── tests/
└── index.ts
```

A estrutura exata pode mudar após análise.

Porém, cada módulo precisa ter:

- fronteira;
- API pública;
- dependências permitidas;
- dependências proibidas;
- responsabilidade;
- ownership;
- testes;
- documentação.

---

# 10. BARREIRAS ARQUITETURAIS

Não confie apenas na disciplina do programador ou da IA.

A arquitetura deve ser verificável automaticamente.

Configure ferramentas capazes de detectar:

- imports proibidos;
- dependências circulares;
- acesso direto à infraestrutura;
- acesso indevido ao filesystem;
- acesso direto ao Electron;
- acesso direto ao banco;
- uso indevido de APIs externas;
- duplicação;
- dead code;
- módulos gigantes;
- funções gigantes;
- complexidade excessiva;
- tipos fracos;
- `any`;
- casts perigosos;
- dependências não utilizadas.

A regra é:

> **Se uma regra arquitetural é importante, transforme-a em uma regra automatizada.**

---

# 11. TYPESCRIPT / TIPAGEM

Se TypeScript for escolhido:

usar strict mode.

Evitar:

```ts
any;
```

salvo exceção formalmente justificada.

Também avaliar:

- `unknown`;
- discriminated unions;
- branded types;
- schemas runtime;
- validação de entrada;
- contratos tipados;
- geração de tipos;
- validação de configuração;
- serialização segura.

Não confundir:

> TypeScript = segurança em compilação

com:

> TypeScript = validação de dados externos.

Dados externos precisam de validação em runtime.

---

# 12. CONTRATOS

Todo limite importante deve possuir contrato explícito.

Exemplos:

```text
WhatsAppGateway
CustomerRepository
BillingRepository
ConsumerImporter
FirebirdGateway
GoogleDriveGateway
MessageSender
TemplateRenderer
AIProvider
ReportGenerator
UpdateService
FileStorage
AuditLogger
```

Os nomes finais devem ser determinados após análise.

Cada contrato deve possuir:

- entrada;
- saída;
- erros;
- invariantes;
- timeout;
- retry;
- idempotência;
- observabilidade;
- testes.

---

# 13. ELECTRON VS TAURI VS ALTERNATIVAS

Esta decisão NÃO deve ser tomada previamente.

Faça uma análise técnica comparativa entre pelo menos:

### Electron

### Tauri

### Alternativas relevantes

Avalie:

| Critério                  |  Peso |
| ------------------------- | ----: |
| Compatibilidade Windows   |  Alta |
| WhatsApp / Node ecosystem |  Alta |
| Firebird / Consumer       |  Alta |
| Integrações locais        |  Alta |
| Auto-update               |  Alta |
| Segurança                 |  Alta |
| Consumo de RAM            | Média |
| Tamanho do instalador     | Média |
| Performance               | Média |
| DX                        |  Alta |
| Manutenção                |  Alta |
| Ecossistema               |  Alta |
| IA local                  | Média |
| IPC                       |  Alta |
| Acesso filesystem         |  Alta |
| Distribuição              |  Alta |
| Assinatura de código      |  Alta |
| Rollback                  |  Alta |
| Complexidade operacional  |  Alta |

Não escolha pelo tamanho do executável.

Não escolha porque "Tauri é moderno".

Não escolha porque "Electron já está funcionando".

Escolha pelo:

> **custo total de engenharia durante os próximos anos.**

Especialmente investigue:

- compatibilidade com bibliotecas Node;
- whatsapp-web.js ou equivalente existente;
- processos auxiliares;
- Firebird;
- leitura de backups;
- subprocessos;
- filesystem;
- impressão;
- PowerShell;
- integração Windows;
- atualizações;
- assinatura;
- crash recovery;
- suporte futuro.

Se Tauri exigir arquitetura de sidecar Node que aumente drasticamente a complexidade, isso deve aparecer explicitamente na decisão.

Se Electron for a melhor escolha apesar do overhead, diga isso.

Se Tauri for superior, diga isso.

Se uma terceira alternativa for melhor, apresente-a.

A decisão precisa gerar um:

```text
ADR-0001-desktop-runtime.md
```

---

# 14. ATUALIZAÇÃO REMOTA

O sistema deve ser concebido desde o início para:

> instalar uma nova versão sem acesso físico ao computador do usuário.

Defina:

- canais;
- versionamento;
- release;
- artefatos;
- assinatura;
- verificação de integridade;
- endpoint;
- manifesto;
- download;
- instalação;
- reinicialização;
- rollback;
- falha durante update;
- versão mínima;
- atualização obrigatória;
- atualização opcional;
- atualização silenciosa;
- janela de manutenção;
- telemetria do update;
- recuperação.

Avalie:

```text
stable
beta
canary
```

Defina também:

```text
currentVersion
availableVersion
minimumSupportedVersion
updateRequired
updateBlocked
rollbackVersion
```

Nunca permita que uma atualização corrompida deixe o cliente inutilizável.

---

# 15. CI/CD

O projeto deve possuir pipeline automatizado.

Pipeline mínimo:

```text
commit
 ↓
lint
 ↓
typecheck
 ↓
unit tests
 ↓
integration tests
 ↓
E2E
 ↓
architecture checks
 ↓
security checks
 ↓
build
 ↓
package
 ↓
sign
 ↓
publish
 ↓
release
 ↓
update channel
```

Uma release não pode ser publicada se os quality gates falharem.

---

# 16. RELEASE ENGINEERING

Defina:

- Semantic Versioning;
- changelog;
- release notes;
- artefatos;
- hashes;
- assinatura;
- provenance;
- build reproducibility quando viável;
- rollback;
- canais;
- hotfix;
- release candidate.

Toda versão deve ser rastreável:

```text
Source Commit
      ↓
Build
      ↓
Artifact
      ↓
Signature
      ↓
Release
      ↓
Installed Version
```

---

# 17. SEGURANÇA

Trate segurança como requisito estrutural.

Avalie:

- Electron security;
- context isolation;
- sandbox;
- preload mínimo;
- IPC allowlist;
- CSP;
- validação de mensagens;
- secrets;
- tokens;
- credenciais;
- arquivos locais;
- permissões;
- logs;
- backups;
- criptografia;
- armazenamento seguro;
- atualização assinada;
- supply-chain;
- dependências;
- vulnerabilidades;
- exposição da IA.

Nunca coloque:

- API keys;
- tokens;
- senhas;
- credenciais;
- cookies;
- sessões WhatsApp;

no Git.

---

# 18. DADOS SENSÍVEIS

O projeto trabalha com dados potencialmente sensíveis.

Mapeie:

```text
PII
Financial Data
Customer Data
WhatsApp Session
Credentials
Backups
PDFs
Spreadsheets
Database
Logs
Reports
AI Context
```

Para cada tipo determine:

- onde nasce;
- onde é armazenado;
- onde trafega;
- quem acessa;
- quanto tempo permanece;
- como é apagado;
- como é protegido;
- se aparece em logs;
- se pode chegar à IA.

---

# 19. IA COMO SUBSISTEMA

A IA não deve ser apenas:

```text
prompt → resposta
```

Ela deve ser tratada como arquitetura.

Defina:

```text
AI
├── Providers
├── Models
├── Context
├── Memory
├── Tools
├── Policies
├── Guardrails
├── Prompt Registry
├── Evaluation
├── Cost Control
├── Audit
└── Observability
```

A IA deve possuir limites explícitos.

Ela não pode:

- executar ações críticas sem autorização;
- acessar dados indiscriminadamente;
- inventar informações;
- alterar regras de negócio;
- enviar mensagens arbitrárias;
- modificar banco sem contrato;
- ignorar políticas de segurança.

---

# 20. IA CONTROLADA POR CONTEXTO

Separar:

```text
System Context
Project Context
Domain Context
User Context
Customer Context
Campaign Context
Runtime Context
```

A IA deve receber somente o contexto necessário.

Aplicar:

> Least Context Principle.

Não envie todo o banco para cada chamada.

Não envie todo o projeto para cada chamada.

Não permita que contexto irrelevante contamine decisões.

---

# 21. PROMPT ENGINEERING COMO CÓDIGO

Prompts importantes devem ser versionados.

Estrutura possível:

```text
prompts/
├── system/
├── domain/
├── campaigns/
├── extraction/
├── classification/
├── support/
└── evaluation/
```

Cada prompt deve possuir:

- versão;
- finalidade;
- input;
- output;
- schema;
- exemplos;
- limitações;
- testes;
- métricas.

---

# 22. MCP COMO INFRAESTRUTURA DE ENGENHARIA

Não instale MCPs indiscriminadamente.

Crie uma:

```text
MCP TOOLING ARCHITECTURE
```

Cada MCP deve possuir:

- finalidade;
- escopo;
- permissões;
- risco;
- custo;
- sobreposição;
- dependências;
- quando utilizar;
- quando NÃO utilizar.

---

# 23. MCPs PRIORITÁRIOS

Avalie especialmente:

### GitHub MCP

Para:

- repositório;
- commits;
- branches;
- issues;
- PRs;
- releases;
- CI/CD;
- histórico.

### Serena

Para:

- análise semântica;
- símbolos;
- referências;
- edição estrutural;
- onboarding;
- memória de projeto.

Serena deve ser avaliado como ferramenta semântica de código, e não simplesmente como outro filesystem.

### Filesystem MCP

Só utilizar se houver capacidade que não seja melhor atendida pelo Serena ou ferramentas nativas do agente.

Evitar duplicidade de ferramentas.

### Memory / Knowledge Graph

Utilizar para:

- decisões;
- arquitetura;
- entidades;
- dependências;
- regras;
- relações;
- histórico;
- decisões rejeitadas;
- contexto de longo prazo.

### Busca / Documentation MCP

Utilizar para documentação oficial e atualizada.

---

# 24. REGRA CONTRA MCP REDUNDANTE

Antes de instalar qualquer MCP:

pergunte:

```text
1. Qual problema ele resolve?
2. Algum MCP existente já resolve?
3. Qual é a sobreposição?
4. Qual é o custo de contexto?
5. Qual é o risco?
6. Ele melhora precisão?
7. Ele reduz custo?
8. Ele reduz complexidade?
```

Se a resposta não for clara:

> não instalar.

---

# 25. GRAFO DO PROJETO

Crie um Knowledge Graph contendo pelo menos:

```text
Repository
Module
Domain
Entity
UseCase
Service
Function
File
Database
Table
API
ExternalSystem
Event
Command
Query
Configuration
EnvironmentVariable
Test
Prompt
MCP
ADR
Requirement
Bug
Risk
Dependency
```

Relações:

```text
USES
DEPENDS_ON
IMPLEMENTS
CALLS
REFERENCES
OWNS
PERSISTS
EMITS
CONSUMES
TESTED_BY
CONFIGURED_BY
REPLACED_BY
SUPERSEDES
CONFLICTS_WITH
DUPLICATES
BLOCKS
REQUIRES
```

---

# 26. REGRA DE DUPLICAÇÃO

Antes de criar:

- arquivo;
- função;
- serviço;
- repository;
- hook;
- componente;
- adapter;
- schema;
- prompt;
- tabela;
- evento;

a IA deve procurar se algo equivalente já existe.

Fluxo obrigatório:

```text
SEARCH
 ↓
COMPARE
 ↓
REUSE?
 ↓
EXTEND?
 ↓
REFACTOR?
 ↓
ONLY THEN CREATE
```

Criar algo novo sem essa verificação é considerado erro arquitetural.

---

# 27. REGRA DE CONFLITO

Antes de alterar qualquer módulo:

verificar:

- quem depende dele;
- quem chama suas funções;
- quem implementa seus contratos;
- quais testes dependem dele;
- quais eventos produz;
- quais eventos consome;
- quais dados altera;
- quais módulos podem ser afetados.

Nenhuma alteração estrutural deve ser feita sem análise de impacto.

---

# 28. DOCUMENTAÇÃO COMO PARTE DO CÓDIGO

A documentação não será um README decorativo.

Ela será parte do sistema.

Criar uma documentação viva:

```text
docs/
├── architecture/
├── decisions/
├── domains/
├── contracts/
├── flows/
├── database/
├── integrations/
├── security/
├── deployment/
├── releases/
├── operations/
├── ai/
├── mcp/
├── testing/
├── migration/
├── troubleshooting/
└── development/
```

---

# 29. DOCUMENTAÇÃO OBRIGATÓRIA

Criar:

```text
ARCHITECTURE.md
DOMAIN.md
SYSTEM-MAP.md
DEPENDENCY-MAP.md
DATA-FLOW.md
SECURITY.md
AI-ARCHITECTURE.md
MCP-ARCHITECTURE.md
TESTING.md
DEPLOYMENT.md
RELEASE.md
UPDATES.md
MIGRATION.md
OPERATIONS.md
TROUBLESHOOTING.md
CONTRIBUTING.md
```

E ADRs para decisões importantes.

---

# 30. ADR — ARCHITECTURE DECISION RECORD

Toda decisão estrutural relevante deve gerar ADR.

Formato:

```text
Context
Problem
Options
Evaluation
Decision
Consequences
Rejected Alternatives
Migration Impact
Future Revisit Conditions
```

Exemplos:

```text
ADR-0001 Desktop Runtime
ADR-0002 Persistence
ADR-0003 WhatsApp Adapter
ADR-0004 AI Provider Architecture
ADR-0005 Update Architecture
ADR-0006 Module Boundaries
ADR-0007 Data Import Architecture
```

---

# 31. BANCO E PERSISTÊNCIA

Mapear completamente:

- banco atual;
- schemas;
- tabelas;
- índices;
- relacionamentos;
- queries;
- migrações;
- concorrência;
- locks;
- backups;
- restauração;
- corrupção;
- versionamento.

Separar:

```text
Domain
Persistence Model
Database Adapter
Migration
Backup
Recovery
```

Não permitir que entidades de domínio sejam simples reflexos acidentais das tabelas.

---

# 32. IMPORTAÇÃO DE DADOS

Importadores devem possuir arquitetura extensível.

Exemplo:

```text
Importer
├── Consumer
├── Firebird
├── CSV
├── XLS
├── XLSX
├── PDF
└── Future
```

Todo importador deve possuir:

- detecção;
- validação;
- parsing;
- normalização;
- transformação;
- validação semântica;
- persistência;
- relatório;
- erros;
- recuperação;
- idempotência.

---

# 33. PIPELINE DE IMPORTAÇÃO

Separar:

```text
RAW
 ↓
PARSED
 ↓
NORMALIZED
 ↓
VALIDATED
 ↓
TRANSFORMED
 ↓
IMPORTED
 ↓
AUDITED
```

Nunca misture parsing com persistência.

---

# 34. WHATSAPP

Tratar WhatsApp como integração externa.

Criar um adapter.

A regra de negócio nunca deve conhecer detalhes da biblioteca utilizada.

Separar:

```text
Message
Campaign
Recipient
Transport
WhatsAppProvider
Delivery
Retry
RateLimit
Session
Connection
```

Definir:

- retry;
- timeout;
- rate limit;
- reconexão;
- sessão;
- QR;
- desconexão;
- falhas;
- mensagens duplicadas;
- idempotência;
- status;
- auditoria.

---

# 35. CAMPANHAS

Modelar campanhas como domínio.

Separar:

```text
Campaign
CampaignAudience
CampaignMessage
CampaignExecution
CampaignDelivery
CampaignResult
```

A execução deve ser rastreável.

Exemplo:

```text
Campaign Created
 ↓
Audience Prepared
 ↓
Validated
 ↓
Queued
 ↓
Sending
 ↓
Delivered / Failed
 ↓
Completed
```

---

# 36. TEMPLATES

Templates devem ser determinísticos.

Definir:

- schema;
- placeholders;
- validação;
- escaping;
- missing variables;
- preview;
- versionamento;
- testes.

Um template não pode ser silenciosamente alterado pela IA.

---

# 37. IA + CAMPANHAS

Se IA for utilizada para gerar mensagens:

ela deve produzir uma estrutura validável.

Exemplo:

```json
{
  "message": "...",
  "variables": [],
  "reason": "...",
  "confidence": 0.0
}
```

A IA nunca deve ter autorização implícita para disparar.

Fluxo:

```text
AI
 ↓
Validation
 ↓
Policy
 ↓
Preview
 ↓
Approval
 ↓
Send
```

---

# 38. OBSERVABILIDADE

Criar observabilidade desde o início.

Logs estruturados:

```json
{
  "timestamp": "...",
  "level": "info",
  "module": "...",
  "operation": "...",
  "correlationId": "...",
  "durationMs": 0,
  "result": "success"
}
```

Não registrar secrets.

---

# 39. CORRELATION ID

Toda operação importante deve poder ser rastreada.

Exemplo:

```text
Import
 ↓
Normalization
 ↓
Persistence
 ↓
Campaign
 ↓
WhatsApp
```

Todos devem compartilhar um contexto de correlação.

---

# 40. ERROS

Criar taxonomia explícita:

```text
DomainError
ValidationError
InfrastructureError
IntegrationError
ConfigurationError
PersistenceError
ImportError
AuthenticationError
AuthorizationError
UpdateError
AIError
```

Erro precisa ser:

- identificável;
- rastreável;
- serializável;
- apresentável ao usuário;
- logável;
- testável.

---

# 41. RESILIÊNCIA

Para integrações externas avaliar:

- timeout;
- retry;
- exponential backoff;
- circuit breaker;
- rate limiting;
- idempotência;
- dead letter;
- fallback;
- cache;
- offline mode.

Não aplicar todos automaticamente.

Cada mecanismo precisa de justificativa.

---

# 42. OFFLINE-FIRST

Como a aplicação é desktop:

definir claramente o comportamento quando:

- internet cai;
- Google Drive cai;
- WhatsApp desconecta;
- IA fica indisponível;
- atualização falha;
- banco está indisponível;
- arquivo está corrompido.

O aplicativo deve diferenciar:

```text
Offline
Unavailable
Invalid
Unauthorized
Failed
Retryable
Fatal
```

---

# 43. TESTES

Pirâmide:

```text
Unit
 ↓
Integration
 ↓
Contract
 ↓
E2E
 ↓
Smoke
 ↓
Release Validation
```

Testar principalmente:

- regras de negócio;
- importadores;
- templates;
- campanhas;
- persistência;
- integrações;
- atualização;
- recuperação;
- segurança.

---

# 44. TESTES DE CONTRATO

Cada adapter externo deve possuir testes de contrato.

Exemplo:

```text
WhatsAppAdapter
GoogleDriveAdapter
FirebirdAdapter
AIProvider
UpdateProvider
```

Trocar implementação não pode alterar o domínio.

---

# 45. TESTES DE REGRESSÃO

Antes de substituir comportamento legado:

criar testes caracterizando o comportamento atual.

Depois:

comparar:

```text
Legacy Behavior
vs
New Behavior
```

Qualquer diferença precisa ser classificada:

```text
Expected Improvement
Bug Fix
Breaking Change
Regression
Unknown
```

---

# 46. TESTES DE PROPRIEDADE

Para regras críticas, avaliar property-based testing.

Exemplos:

- valores;
- datas;
- parcelas;
- normalização;
- placeholders;
- importação;
- deduplicação.

---

# 47. MIGRAÇÃO

A migração deve ser incremental.

Não fazer:

```text
Legacy → Big Bang Rewrite
```

Preferir:

```text
Legacy
 ↓
Characterization
 ↓
Boundary
 ↓
Adapter
 ↓
New Module
 ↓
Dual Validation
 ↓
Cutover
 ↓
Remove Legacy
```

---

# 48. ESTRATÉGIA STRANGLER

Quando apropriado:

```text
Old System
      ↓
Facade
      ↓
New Module
```

Migrar domínio por domínio.

---

# 49. FEATURE FLAGS

Para mudanças arriscadas, avaliar feature flags.

Exemplo:

```text
USE_NEW_IMPORTER
USE_NEW_CAMPAIGN_ENGINE
USE_NEW_WHATSAPP_ADAPTER
USE_NEW_AI_PIPELINE
```

Feature flags precisam ter:

- owner;
- finalidade;
- data de criação;
- condição de remoção;
- default;
- ambiente.

Nenhuma feature flag deve virar dívida permanente.

---

# 50. CONFIGURAÇÃO

Separar:

```text
Code
Configuration
Secrets
Runtime State
User Data
Cache
Temporary Data
```

Nada disso deve ser misturado.

---

# 51. ESTRUTURA DE DIRETÓRIOS

Projetar uma estrutura final coerente.

Exemplo conceitual:

```text
src/
├── app/
├── domains/
├── application/
├── infrastructure/
├── integrations/
├── shared/
├── desktop/
├── ai/
└── contracts/
```

Mas NÃO copie esta estrutura cegamente.

A estrutura definitiva deve nascer do domínio real.

---

# 52. REGRA CONTRA "UTILS"

Proibir a criação indiscriminada de:

```text
utils.ts
helpers.ts
common.ts
misc.ts
shared.ts
```

Funções precisam pertencer ao domínio correto.

Um `utils.ts` gigante é considerado cheiro arquitetural.

---

# 53. REGRA CONTRA "SERVICE"

Não criar:

```text
UserService
BillingService
WhatsAppService
DataService
AppService
CommonService
```

sem responsabilidade específica.

Classes devem representar uma responsabilidade real.

---

# 54. REGRA CONTRA GOD OBJECT

Detectar:

- classes gigantes;
- arquivos gigantes;
- funções gigantes;
- objetos com múltiplas responsabilidades;
- dependências excessivas;
- condições aninhadas;
- métodos que conhecem internals demais.

---

# 55. REGRA DE OWNERSHIP

Cada módulo deve possuir um responsável conceitual.

Mesmo que o projeto seja mantido por uma única pessoa.

Exemplo:

```text
Billing owns billing rules.
Campaign owns campaign lifecycle.
WhatsApp owns transport.
Import owns ingestion.
AI owns AI orchestration.
```

Nenhum módulo deve "administrar tudo".

---

# 56. API PÚBLICA DE MÓDULOS

Módulos devem expor somente o necessário.

Evitar imports internos como:

```text
../../../../domain/internal/private
```

Usar entrypoints públicos.

---

# 57. DEPENDENCY DIRECTION

Regra fundamental:

```text
Domain
  ↑
Application
  ↑
Infrastructure
```

Infraestrutura implementa contratos.

Domínio não conhece infraestrutura.

---

# 58. ELECTRON BOUNDARY

O Electron deve ficar isolado.

Separar:

```text
Main Process
Preload
Renderer
Domain
Infrastructure
```

O renderer não deve ter acesso irrestrito ao Node.

IPC deve possuir API explícita.

---

# 59. IPC

Cada canal deve possuir:

- nome;
- input schema;
- output schema;
- autorização;
- timeout;
- erro;
- logging;
- teste.

Evitar:

```text
ipcRenderer.invoke("anything", arbitraryObject)
```

Preferir contratos explícitos.

---

# 60. PERFORMANCE

Não otimizar prematuramente.

Mas medir:

- startup;
- importação;
- memória;
- CPU;
- processamento de campanhas;
- tempo de resposta UI;
- consultas;
- geração de relatórios;
- IA;
- update.

Definir budgets quando fizer sentido.

---

# 61. SEGURANÇA DA CADEIA DE DEPENDÊNCIAS

Automatizar:

- audit;
- lockfile;
- dependabot/renovate quando adequado;
- SBOM quando adequado;
- dependências abandonadas;
- vulnerabilidades;
- scripts pós-instalação;
- integridade.

---

# 62. DOCUMENTAÇÃO AUTOMÁTICA

Sempre que possível gerar:

- dependency graph;
- architecture graph;
- API contracts;
- schemas;
- database docs;
- test reports;
- coverage;
- release notes.

---

# 63. CONTEXTO PARA IA

Criar arquivos específicos para agentes:

```text
CLAUDE.md
AGENTS.md
ARCHITECTURE.md
CONTRIBUTING.md
docs/ai/
```

Esses arquivos devem explicar:

- arquitetura;
- regras;
- comandos;
- limites;
- ferramentas;
- workflow;
- padrões;
- proibidos;
- definição de pronto.

---

# 64. CLAUDE CODE OPERATING SYSTEM

Criar um protocolo operacional para Claude Code.

Antes de modificar:

```text
1. Read project instructions.
2. Read architecture.
3. Read relevant ADRs.
4. Query project graph.
5. Search existing symbols.
6. Search references.
7. Identify affected modules.
8. Plan.
9. Implement minimal change.
10. Run tests.
11. Run architecture checks.
12. Review diff.
13. Update graph.
14. Update documentation.
15. Record decision if necessary.
```

---

# 65. REGRA "READ BEFORE WRITE"

É proibido modificar código sem primeiro ler o contexto relevante.

Contexto mínimo:

- arquivo;
- módulo;
- contrato;
- dependências;
- testes;
- referências.

---

# 66. REGRA "SEARCH BEFORE CREATE"

É proibido criar algo novo antes de pesquisar:

- arquivos;
- símbolos;
- funções;
- classes;
- interfaces;
- tipos;
- componentes;
- adapters;
- eventos;
- schemas.

---

# 67. REGRA "IMPACT BEFORE CHANGE"

Antes de alteração estrutural:

```text
Find References
 ↓
Dependency Graph
 ↓
Affected Tests
 ↓
Risk Assessment
 ↓
Change
```

---

# 68. REGRA "NO SILENT DEBT"

Se durante implementação aparecer:

- workaround;
- TODO;
- FIXME;
- hack;
- workaround temporário;
- decisão provisória;

não esconder.

Registrar:

```text
Technical Debt
```

com:

- motivo;
- impacto;
- risco;
- owner;
- condição de remoção.

---

# 69. DEFINITION OF DONE

Nenhuma tarefa está concluída apenas porque "funciona".

Definition of Done:

```text
[ ] Código implementado
[ ] Tipos corretos
[ ] Testes
[ ] Erros tratados
[ ] Logs adequados
[ ] Segurança validada
[ ] Arquitetura respeitada
[ ] Dependências verificadas
[ ] Sem duplicação conhecida
[ ] Documentação atualizada
[ ] Grafo atualizado
[ ] ADR criado quando necessário
[ ] Diff revisado
[ ] CI aprovado
```

---

# 70. CODE REVIEW DA PRÓPRIA IA

Antes de finalizar qualquer tarefa, a IA deve revisar o próprio trabalho procurando:

```text
Could this already exist?
Did I create duplication?
Did I violate boundaries?
Did I introduce coupling?
Did I break an existing behavior?
Did I forget tests?
Did I create an abstraction without need?
Did I make future evolution harder?
Did I leak data?
Did I forget error handling?
Did I update documentation?
Did I update project knowledge?
```

---

# 71. DOCUMENTAÇÃO DE FLUXOS

Todo fluxo crítico deve possuir diagrama.

Exemplos:

```text
Import
Campaign
WhatsApp Send
AI Generation
Database
Update
Startup
Recovery
Backup
```

Usar Mermaid quando apropriado.

---

# 72. DOCUMENTAÇÃO DE DECISÕES NEGATIVAS

Registrar também:

> O que NÃO foi escolhido e por quê.

Isso é fundamental.

Caso contrário, seis meses depois alguém pode reimplementar exatamente aquilo que já foi rejeitado.

---

# 73. MATRIZ DE DECISÃO

Toda decisão arquitetural importante deve possuir:

```text
Option
Pros
Cons
Cost
Risk
Complexity
Performance
Security
Maintainability
Migration
Future Compatibility
```

---

# 74. EVOLUÇÃO FUTURA

Projetar extensibilidade para:

- novos provedores de IA;
- novos canais de comunicação;
- novos bancos;
- novos importadores;
- novas fontes;
- novos formatos;
- novos métodos de cobrança;
- novos relatórios;
- múltiplos usuários;
- sincronização;
- cloud;
- API;
- web dashboard;
- mobile;
- plugins.

Porém:

> não implementar funcionalidades futuras apenas para "deixar pronto".

Criar somente as abstrações necessárias para evitar bloqueio futuro.

---

# 75. ANTI-OVERENGINEERING

Este projeto não deve trocar Frankenstein por:

> "Castelo de abstrações."

Evitar arquitetura teatral.

Toda abstração deve responder:

```text
What problem does this solve?
Why now?
What concrete dependency does it isolate?
What future change does it enable?
What complexity does it add?
```

Se não houver resposta:

não criar.

---

# 76. CUSTO DE CONTEXTO DA IA

A arquitetura deve ser otimizada também para agentes.

Isso significa:

- arquivos menores;
- módulos claros;
- contratos explícitos;
- símbolos semanticamente nomeados;
- documentação localizada;
- memória estruturada;
- decisões registradas;
- pouca duplicação;
- pouca necessidade de leitura global.

Objetivo:

> permitir que uma IA consiga compreender um módulo sem precisar ingerir o projeto inteiro.

---

# 77. MEMÓRIA DE PROJETO

Criar memória persistente contendo:

```text
Architecture
Decisions
Domain Rules
Known Constraints
Known Bugs
Technical Debt
Current Migration State
Current Release
Current Work
Rejected Decisions
Future Considerations
```

A memória não deve substituir documentação.

Ela deve complementar documentação.

---

# 78. SINGLE SOURCE OF TRUTH

Definir explicitamente onde cada informação vive.

Exemplo:

```text
Architecture → docs/architecture
Decision → ADR
Business Rule → domain documentation
Code Contract → source
Prompt → prompts/
Environment → configuration
Secret → secure storage
Project Memory → knowledge graph
Release → GitHub
```

Nunca manter a mesma verdade em cinco lugares.

---

# 79. RECONCILIAÇÃO DO CONHECIMENTO

Periodicamente verificar:

```text
Code
vs
Documentation
vs
Graph
vs
Tests
vs
Architecture
```

Se houver divergência:

> identificar e corrigir.

---

# 80. AUDITORIA ARQUITETURAL

Criar uma rotina de auditoria.

Avaliar:

- duplicação;
- dependências;
- complexidade;
- arquitetura;
- segurança;
- testes;
- documentação;
- dívida técnica;
- IA;
- MCP;
- performance;
- releases.

---

# 81. MÉTRICAS

Não perseguir métricas por vaidade.

Medir somente o que ajuda decisões.

Exemplos:

```text
Build Time
Test Time
Coverage
Cyclomatic Complexity
Dependency Count
Circular Dependencies
Startup Time
Memory
Import Duration
Campaign Duration
Failure Rate
Update Success Rate
Crash Rate
AI Cost
AI Failure Rate
```

---

# 82. PLANO DE MIGRAÇÃO

Produzir roadmap por ondas.

### WAVE 0

Observação e documentação.

### WAVE 1

Fundação.

### WAVE 2

Domínio.

### WAVE 3

Infraestrutura.

### WAVE 4

Integrações.

### WAVE 5

UI.

### WAVE 6

IA.

### WAVE 7

Update/Release.

### WAVE 8

Hardening.

### WAVE 9

Remoção do legado.

Cada onda deve possuir:

- objetivo;
- dependências;
- risco;
- entregáveis;
- testes;
- rollback;
- critério de conclusão.

---

# 83. MIGRAÇÃO SEM PERDER PRODUÇÃO

Nunca quebrar produção para obter arquitetura bonita.

Quando possível:

```text
Existing
 +
New
 +
Compatibility Layer
```

permitindo migração progressiva.

---

# 84. COMPATIBILIDADE

Para cada mudança determine:

```text
Backward Compatible?
Data Compatible?
API Compatible?
Config Compatible?
Update Compatible?
User Compatible?
```

---

# 85. RECOVERY

Definir recuperação para:

- banco corrompido;
- backup inválido;
- update interrompido;
- WhatsApp session corrompida;
- arquivos incompletos;
- importação parcial;
- campanha interrompida;
- processo encerrado;
- energia perdida.

---

# 86. IDEMPOTÊNCIA

Operações críticas devem ser analisadas para idempotência.

Especialmente:

- importação;
- pagamento;
- campanha;
- envio;
- persistência;
- atualização;
- sincronização.

Pergunta obrigatória:

> "O que acontece se esta operação for executada duas vezes?"

---

# 87. CONCORRÊNCIA

Mapear operações concorrentes.

Especialmente:

```text
Two imports
Two campaigns
Two WhatsApp sends
Two updates
Two database writes
Two synchronization jobs
```

Definir locks ou estratégias de concorrência quando necessário.

---

# 88. TRANSAÇÕES

Operações multi-etapas devem definir claramente:

```text
Atomic
Transactional
Eventually Consistent
Compensatable
```

Não deixar consistência implícita.

---

# 89. AUDITORIA DE NEGÓCIO

Operações relevantes devem deixar histórico.

Exemplo:

```text
Who
What
When
Why
Before
After
Source
Correlation ID
```

---

# 90. REQUISITOS FUNCIONAIS

Extrair do sistema atual.

Não inventar.

Cada requisito deve possuir:

```text
ID
Description
Source
Priority
Domain
Acceptance Criteria
Tests
Implementation
Status
```

---

# 91. REQUISITOS NÃO FUNCIONAIS

Documentar:

- performance;
- segurança;
- disponibilidade;
- recuperação;
- atualização;
- compatibilidade;
- privacidade;
- observabilidade;
- manutenção;
- escalabilidade.

---

# 92. MATRIZ DE RISCO

Criar:

```text
Risk
Probability
Impact
Severity
Mitigation
Detection
Recovery
Owner
```

Priorizar:

- dados;
- WhatsApp;
- atualização;
- Firebird;
- importação;
- IA;
- credenciais;
- corrupção;
- release.

---

# 93. RESULTADO FINAL ESPERADO

Ao final da reconstrução deverá existir:

```text
Código
+
Arquitetura
+
Documentação
+
Testes
+
CI/CD
+
Release
+
Updater
+
Segurança
+
Observabilidade
+
Knowledge Graph
+
MCP Governance
+
AI Architecture
+
Migration System
+
Operational Runbook
```

Nenhum desses componentes deve existir isoladamente.

Eles devem formar um sistema coerente.

---

# 94. ORDEM OBRIGATÓRIA DE EXECUÇÃO

## FASE 1 — DISCOVERY

Não alterar código.

Entregar:

- mapa do repositório;
- mapa de módulos;
- mapa de dependências;
- mapa de dados;
- mapa de integrações;
- mapa de fluxos;
- inventário de funcionalidades;
- inventário de riscos;
- inventário de dívida técnica.

---

## FASE 2 — FORENSE DO LEGADO

Documentar:

- comportamento;
- dependências;
- regras;
- bugs conhecidos;
- acoplamentos;
- duplicações;
- riscos.

---

## FASE 3 — GRAFO

Construir o conhecimento do projeto.

Não criar funções antes de possuir conhecimento suficiente para evitar duplicação.

---

## FASE 4 — DECISÃO TECNOLÓGICA

Produzir:

```text
ADR-0001
```

incluindo Electron vs Tauri e alternativas.

---

## FASE 5 — ARQUITETURA

Produzir:

```text
Target Architecture
Module Boundaries
Dependency Rules
Data Architecture
Integration Architecture
AI Architecture
MCP Architecture
Update Architecture
Security Architecture
```

---

## FASE 6 — FUNDAÇÃO

Implementar:

- TypeScript;
- lint;
- formatting;
- testing;
- architecture checks;
- CI;
- logging;
- errors;
- configuration;
- security baseline.

---

## FASE 7 — DOMÍNIO

Extrair regras de negócio.

---

## FASE 8 — INFRAESTRUTURA

Implementar adapters e ports.

---

## FASE 9 — MIGRAÇÃO

Migrar progressivamente.

---

## FASE 10 — UI

Reconectar a interface aos novos contratos.

---

## FASE 11 — IA

Implementar arquitetura de IA controlada.

---

## FASE 12 — RELEASE

Implementar:

- build;
- signing;
- update;
- rollback;
- release channels.

---

## FASE 13 — HARDENING

Executar:

- security review;
- architecture review;
- dependency review;
- performance review;
- failure testing;
- recovery testing.

---

## FASE 14 — LIMPEZA DO LEGADO

Somente após confirmar:

```text
No consumers
No references
No tests relying on it
No hidden behavior
No migration dependency
```

remover código antigo.

---

# 95. PROTOCOLO DE TRABALHO DO AGENTE

Para cada tarefa:

```text
READ
 ↓
MAP
 ↓
SEARCH
 ↓
UNDERSTAND
 ↓
PLAN
 ↓
VALIDATE
 ↓
IMPLEMENT
 ↓
TEST
 ↓
REVIEW
 ↓
DOCUMENT
 ↓
UPDATE GRAPH
 ↓
COMMIT
```

Nunca:

```text
PROMPT
 ↓
CODE
```

---

# 96. COMMITS

Usar commits pequenos e semanticamente coerentes.

Exemplos:

```text
feat:
fix:
refactor:
test:
docs:
build:
ci:
perf:
security:
chore:
```

Um commit não deve misturar:

```text
refactor + unrelated feature + formatting + dependency changes
```

---

# 97. GIT SAFETY

Antes de qualquer alteração:

```text
git status
```

Depois:

```text
git diff
git diff --check
```

Nunca apagar ou sobrescrever trabalho existente sem compreender sua origem.

---

# 98. REGRA DE PARADA

A IA deve parar e pedir decisão humana quando encontrar:

- ambiguidade de regra de negócio;
- risco de perda de dados;
- breaking change;
- decisão arquitetural irreversível;
- migração destrutiva;
- alteração de segurança crítica;
- mudança de comportamento financeiro;
- alteração de política de envio;
- alteração de armazenamento de credenciais.

Não inventar.

---

# 99. O QUE É PROIBIDO

É proibido:

- criar código antes da análise;
- duplicar lógica;
- copiar e colar lógica de negócio;
- criar abstrações sem motivo;
- criar "utils" genérico;
- criar "service" genérico;
- ignorar testes;
- ignorar documentação;
- esconder dívida técnica;
- modificar comportamento sem registrar;
- adicionar dependência sem justificar;
- instalar MCP sem avaliar sobreposição;
- mandar dados sensíveis para IA sem necessidade;
- colocar secrets no código;
- ignorar erros;
- engolir exceptions;
- usar `any` indiscriminadamente;
- criar dependência circular;
- acoplar domínio ao Electron;
- acoplar domínio ao WhatsApp;
- acoplar domínio ao Firebird;
- acoplar domínio à IA;
- fazer rewrite big-bang sem justificativa.

---

# 100. CRITÉRIO SUPREMO

A qualidade do projeto não será medida pelo número de arquivos.

Nem pelo número de padrões utilizados.

Nem pelo tamanho da arquitetura.

Será medida pela seguinte propriedade:

> **Quanto mais o projeto cresce, mais previsível fica modificá-lo.**

O objetivo final é chegar a um sistema onde:

```text
Nova funcionalidade
        ↓
Novo domínio ou extensão clara
        ↓
Contrato
        ↓
Teste
        ↓
Implementação
        ↓
Documentação
        ↓
Grafo
        ↓
Release
```

e não:

```text
Nova funcionalidade
        ↓
procurar arquivo qualquer
        ↓
copiar código
        ↓
alterar outra função
        ↓
quebrar terceiro módulo
        ↓
adicionar if
        ↓
adicionar outro if
        ↓
TODO
        ↓
Frankenstein 2.0
```

---

# 101. PRIMEIRA EXECUÇÃO

Ao receber este documento:

**NÃO comece a implementar a arquitetura.**

Primeiro execute somente o Discovery.

Sua primeira missão é analisar profundamente:

```text
valeverdecomalimentos-lab/Bot-cobrancas
```

Leia o código real.

Não confie apenas no README.

Mapeie:

```text
Files
Modules
Functions
Classes
Dependencies
Data
Flows
Integrations
Tests
Build
Runtime
Security
AI
WhatsApp
Firebird
Consumer
Google Drive
Electron
Updater
```

Depois produza:

## `00-DISCOVERY-REPORT.md`

contendo:

1. Estado atual.
2. Arquitetura real.
3. Arquitetura aparente.
4. Fluxos reais.
5. Domínios identificados.
6. Dependências.
7. Acoplamentos.
8. Duplicações.
9. Código crítico.
10. Regras de negócio.
11. Dívida técnica.
12. Riscos.
13. Bugs.
14. Gaps.
15. Pontos de extensão.
16. Dependências externas.
17. Segurança.
18. Performance.
19. Testes.
20. CI/CD.
21. Atualização.
22. IA.
23. MCP.
24. Dados.
25. Estratégia de migração preliminar.

---

# 102. SEGUNDA ENTREGA

Depois do Discovery:

## `01-TECHNOLOGY-DECISION.md`

Comparar:

```text
Electron
Tauri
Alternativas
```

com critérios objetivos.

Não escolher previamente.

---

# 103. TERCEIRA ENTREGA

Criar:

```text
02-TARGET-ARCHITECTURE.md
03-DOMAIN-MODEL.md
04-MODULE-BOUNDARIES.md
05-DATA-ARCHITECTURE.md
06-INTEGRATION-ARCHITECTURE.md
07-AI-ARCHITECTURE.md
08-MCP-ARCHITECTURE.md
09-SECURITY-ARCHITECTURE.md
10-UPDATE-ARCHITECTURE.md
11-MIGRATION-PLAN.md
```

---

# 104. QUARTA ENTREGA

Criar todos os ADRs necessários.

---

# 105. QUINTA ENTREGA

Somente depois de todas as decisões anteriores:

iniciar a implementação.

---

# 106. REGRA FINAL

Você não está construindo somente um aplicativo.

Você está construindo:

> **um sistema que precisa continuar sendo compreensível por humanos e agentes de IA daqui a anos.**

Portanto, toda decisão deve considerar simultaneamente:

```text
Correctness
Maintainability
Security
Performance
Observability
Testability
AI Understandability
Operational Simplicity
Upgradeability
Extensibility
Cost
```

A arquitetura final deve ser:

> **simples na superfície, profunda na engenharia e difícil de corromper.**

Deve parecer simples para quem usa.

Deve ser organizada para quem desenvolve.

Deve ser legível para uma IA.

Deve ser auditável para quem mantém.

Deve ser segura para quem depende dela.

E deve possuir estrutura suficiente para que o crescimento futuro aconteça por extensão organizada — e não por improvisação.

---

# COMANDO DE INICIALIZAÇÃO

Após carregar este Códice, sua primeira resposta operacional deve ser:

```text
DISCOVERY MODE ACTIVATED.

Nenhum código será alterado.

Iniciarei pelo mapeamento completo do sistema existente,
seus domínios, dependências, fluxos, integrações,
riscos, dívida técnica, regras de negócio e arquitetura real.

Somente após o Discovery será permitida qualquer decisão
de reconstrução ou implementação.
```

Então execute o Discovery.

**Não pule etapas.**

**Não antecipe código.**

**Não invente regras ausentes.**

**Não esconda problemas.**

**Não otimize aquilo que ainda não compreendeu.**

**Primeiro compreenda o sistema. Depois projete o sistema. Depois construa o sistema.**

[1]: https://github.com/sjstheesar/serena-mcp?utm_source=chatgpt.com 'GitHub - sjstheesar/serena-mcp: a powerful coding agent with semantic retrieval and editing capabilities (MCP server) · GitHub'

[2]: C:\Users\Lenovo\Documents\GitHub\Bot-cobrancas "repo local
