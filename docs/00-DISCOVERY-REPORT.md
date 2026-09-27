# 00 — Relatório de Discovery do Painel vHUB

- **Estado:** concluído para a fotografia analisada
- **Data da análise:** 2026-09-25
- **Legado analisado:** `C:\Users\Lenovo\Documents\GitHub\Bot-cobrancas`
- **Commit do legado:** `2092d6990a03071298aac62f81cc963dfe9346ab`
- **Regra de operação:** legado somente leitura
- **Escopo:** fatos observáveis, riscos, lacunas e estratégia preliminar; sem desenho definitivo

## Como este relatório foi produzido

Foram lidos o Códice (`arc.md`), o protocolo (`CLAUDE.md`), as instruções de agentes,
o código do legado, seus testes, configurações de build e a fundação atual do Painel vHUB.
Nenhum banco, backup, relatório, sessão de WhatsApp ou credencial real foi aberto.

A cópia local `botcobrança/` foi comparada por SHA-256 com o repositório legado. Os 285
arquivos considerados, excluindo dependências, Git, dados e artefatos, são idênticos. As
referências deste relatório usam os caminhos do legado a partir da raiz dessa fotografia.

Validações executadas no legado:

- `npm run test:unit`: 142 testes; 141 aprovados e 1 reprovado;
- `npm run test:e2e`: 4 testes; 4 aprovados;
- `git status --short`: limpo antes e depois das validações.

O relatório distingue três categorias:

- **confirmado:** existe no código ou foi exercitado por teste;
- **inferência:** consequência provável da implementação, ainda não medida em produção;
- **decisão pendente:** exige escolha do proprietário nos termos do §98.

## Conclusões executivas

1. O legado não é apenas um bot de cobrança. Ele já é um painel operacional com importação,
   perfil comportamental, campanhas, relatórios e um copiloto de IA para o gestor.
2. A extração do Consumer é o ativo técnico mais valioso: cobre clientes, produtos, pedidos,
   itens, pagamentos, conta-corrente e entregas, preservando histórico e evitando regressão
   para backups antigos.
3. O WhatsApp atual é unidirecional. Ele conecta, envia e acompanha o estado da sessão, mas
   não recebe mensagens nem sustenta atendimento ao cliente.
4. Não existe consentimento, descadastro ou lista de supressão. Promoções podem selecionar
   toda a base com telefone. A nova política de envio precisa nascer como domínio explícito.
5. A IA atual é um copiloto interno. Ela não é um atendente de WhatsApp e não possui memória,
   políticas ou ferramentas adequadas a conversas com clientes.
6. O legado lê backups ou cópias isoladas do Firebird. Não existe integração ao vivo com a
   base do Consumer.
7. Persistência, configuração, marca e ciclo de campanha ainda são fortemente ligados à loja
   de origem e ao processo Electron. O produto multi-loja por instalação permanece indecidido.
8. A migração deve preservar cobrança, campanha, Consumer e operação em produção, mas separar
   consentimento, atendimento, catálogo/cardápio, segmentação e transporte em módulos distintos.

---

## 1. Estado atual

### Legado em produção

O legado é um aplicativo Windows em Electron 43, CommonJS e JavaScript. Possui dois pontos de
entrada:

- `electron-main.js`: aplicativo gráfico principal;
- `app.js`: interface de terminal ainda funcional.

Inventário mensurado:

| Item                      | Quantidade |
| ------------------------- | ---------: |
| Módulos em `core/`        |         34 |
| Linhas em `core/*.js`     |     11.932 |
| Handlers `ipcMain.handle` |         32 |
| Arquivos de teste         |         21 |
| Linhas de teste           |      4.765 |
| Linhas de CSS             |      5.024 |

O produto gráfico oferece painel, clientes, produtos, nova campanha, envio em andamento,
histórico, configurações e conexão por QR. As configurações atuais cobrem fonte de dados,
Google Drive, provedor de IA, credencial de IA, PIX, intervalo e templates.

### Painel vHUB

O repositório alvo já tem fundação de Electron, TypeScript estrito, React, Tailwind, Vitest,
Playwright, barreiras arquiteturais, CI e release. As camadas de domínio, aplicação, contratos e
infraestrutura continuam vazias, portanto não há código de domínio novo a avaliar.

Há uma divergência de sequência: ADRs e fundação foram criados antes deste Discovery, embora o
§101 determine o relatório como primeira entrega. Isso não obriga descarte, mas as decisões
anteriores devem ser revalidadas contra os fatos consolidados aqui.

No estado de trabalho analisado, `npm run verify` do alvo para na formatação porque a cópia
`botcobrança/` não está excluída do Prettier e `src/main/index.ts` possui alteração local. Esse
resultado é do worktree atual, não uma falha comprovada do commit `main`.

## 2. Arquitetura real

```mermaid
flowchart LR
  UI[Dashboard HTML/CSS/ES modules] --> PRE[preload.js]
  PRE -->|32 comandos IPC| MAIN[electron-main.js]
  MAIN --> JSON[(valeverde-db.json)]
  MAIN --> SQLITE[(consumer-analytics.sqlite)]
  MAIN --> WA[whatsapp-web.js]
  MAIN --> IA[Gemini/OpenAI REST]
  MAIN --> DRIVE[Google Drive público]
  MAIN --> FIREBIRD[gbak + isql]
  FIREBIRD --> TEMP[(FDB temporário)]
  MAIN --> FILES[Templates, mídias e relatórios]
```

A arquitetura real é um monólito desktop modularizado por arquivos, com `electron-main.js` como
composition root, controlador IPC, orquestrador de importação, coordenador de campanha e adaptador
de apresentação. `core/` mistura regras, casos de uso e infraestrutura.

Características confirmadas:

- estado global em memória para campanha, importação, cache Consumer e sessão;
- chamadas síncronas de filesystem e SQLite no processo principal;
- renderer baseado em templates de string e estado global mutável;
- contratos IPC por convenção, sem schemas de runtime;
- duas persistências locais e arquivos auxiliares;
- integrações externas chamadas diretamente por módulos concretos.

## 3. Arquitetura aparente

O README apresenta `core/` como “lógica” e `dashboard/` como interface. Essa separação existe
fisicamente, mas não corresponde a limites arquiteturais completos.

| Aparência                     | Realidade observada                                                |
| ----------------------------- | ------------------------------------------------------------------ |
| `core/` é uma camada única    | contém domínio, I/O, HTTP, banco, IA e transporte                  |
| preload é contrato            | é uma allowlist útil, mas sem tipos ou validação de schema         |
| configuração é centralizada   | parte está na UI, parte em `config.js`, ambiente e constantes      |
| IA recebe contexto controlado | reduz campos, mas ainda envia nome, dívida e histórico de compra   |
| campanha é um domínio         | ciclo e estado vivem entre UI, main, sender e relatórios           |
| Consumer é uma fonte única    | perfis Consumer são fundidos em tempo de leitura com o JSON legado |
| histórico de IA é único       | existem `ai-history.json` e estado `ia` no JSON principal          |

## 4. Fluxos reais

### Inicialização

1. Electron define diretórios em `app.getPath('userData')`.
2. O cofre de IA é ligado ao `safeStorage`.
3. São registrados os handlers IPC.
4. A janela carrega o dashboard com sandbox e isolamento de contexto.
5. Após `did-finish-load`, inicia a sincronização automática do Consumer se configurada.
6. O renderer chama `app:bootstrap` e recebe grande parte do estado operacional.

### Importação do Consumer

```mermaid
flowchart TD
  A[Arquivo local ou Drive] --> B[Validar extensão e tamanho]
  B --> C[Calcular SHA-256]
  C --> D{Duplicado ou antigo?}
  D -->|sim| E[Preservar base atual]
  D -->|não| F[Restaurar/copy FDB temporário]
  F --> G[Consultar 12 entidades via isql]
  G --> H[Validar snapshot]
  H --> I[Transformar para modelo canônico]
  I --> J[Transação SQLite]
  J --> K[Atualizar perfis e métricas]
  K --> L[Remover temporários]
```

### Importação de documentos

PDF, CSV, XLS ou XLSX são lidos, classificados como clientes/devedores ou produtos, normalizados,
fundidos no JSON e registrados no histórico de importações. Tipo ambíguo é rejeitado.

### Campanha

1. O gestor escolhe cobrança ou promoção.
2. Escreve ou seleciona template e pode anexar imagem.
3. Revê destinatários individualmente.
4. Envia teste obrigatório para um número informado.
5. O main valida a impressão digital da mensagem, PIX e mídia por até uma hora.
6. O sender envia um a um, com pausa aleatória configurada.
7. A campanha pode ser pausada ou cancelada enquanto o processo está vivo.
8. Ao final são gerados XLSX, CSV e TXT, além dos metadados no JSON.

### IA do gestor

O sistema resume os dados localmente, seleciona contexto por intenção, aplica orçamento de
caracteres e chama Gemini ou OpenAI. A IA produz relatório, diagnóstico, resposta ou rascunho de
campanha. Ações ficam como propostas não executáveis.

### Fluxos inexistentes

Não foram encontrados fluxos de mensagem recebida, atendimento, cardápio diário, consentimento,
descadastro, fila durável, reenvio, agendamento ou recuperação de campanha interrompida.

## 5. Domínios identificados

| Domínio candidato          | Evidência no legado                             | Estado                 |
| -------------------------- | ----------------------------------------------- | ---------------------- |
| Clientes e identidade      | normalização, fusão e perfis                    | existente, acoplado    |
| Produtos e catálogo        | importação, estoque, preços e categorias        | existente              |
| Cobrança                   | saldo, limite e mensagens PIX                   | existente              |
| Campanhas                  | público, teste, execução e resultado            | existente, distribuído |
| Mensageria                 | templates, placeholders e mídia                 | existente              |
| Transporte WhatsApp        | sessão, QR e envio                              | existente, só saída    |
| Importação                 | PDF, planilha, backup e Drive                   | existente              |
| Consumer                   | extração, transformação, persistência e análise | existente              |
| Relatórios                 | geração e consulta local                        | existente              |
| IA operacional             | contexto, providers, histórico e propostas      | existente              |
| Configuração               | PIX, intervalo, IA e sincronização              | existente, incompleto  |
| Consentimento              | permissão, preferência e supressão              | ausente                |
| Atendimento                | conversa, intenção, escalonamento e resposta    | ausente                |
| Cardápio diário            | publicação, validade e consulta                 | ausente                |
| Segmentação comportamental | padrões existem; política de uso não            | parcial                |
| Marca/instalação           | identidade configurável por loja                | ausente                |
| Auditoria                  | importações e relatórios parciais               | parcial                |
| Atualização                | instalação remota e rollback                    | ausente no legado      |

Os domínios de consentimento, atendimento e campanha devem ser separados. Um pedido de
descadastro não pode depender da IA nem ficar enterrado no fluxo de geração de mensagem.

## 6. Dependências

### Grafo funcional resumido

| Origem               | Dependências principais                                              |
| -------------------- | -------------------------------------------------------------------- |
| `electron-main.js`   | banco JSON, Consumer, sender, WhatsApp, IA, templates, PIX, Electron |
| `sender.js`          | WhatsApp, mensagem, templates, clientes, configuração                |
| `consumer-backup.js` | extractor, store, Drive, transformação                               |
| `consumer-store.js`  | `node:sqlite`, filesystem, crypto                                    |
| `gemini.js`          | dois clients HTTP, contexto, histórico, cache, ações                 |
| dashboard            | preload, estado global, DOM, marked e DOMPurify                      |

### Dependências de runtime do pacote

- `whatsapp-web.js` e Puppeteer;
- `xlsx`, `pdf-parse`, `qrcode` e `qrcode-terminal`;
- `marked` e `dompurify`;
- APIs nativas do Node e Electron.

### Dependências fora do pacote

- Windows 10 ou superior;
- Firebird 4 ou 5 com `gbak.exe` e `isql.exe`;
- Chrome, Edge ou Chromium do Puppeteer;
- WhatsApp Web, sujeito a mudanças não controladas;
- pasta/arquivo público do Google Drive;
- Gemini ou OpenAI para recursos de IA;
- DPAPI via `safeStorage` para credenciais de IA.

## 7. Acoplamentos

1. `electron-main.js` conhece regras de cobrança, mídia, PIX, importação, IA e persistência.
2. `sender.js` conhece transporte, elegibilidade, template e compatibilidade interna do WhatsApp.
3. Marca e identidade “Vale Verde” aparecem em títulos, textos, IDs de sessão, prompts e build.
4. O formato de cliente do JSON é fundido ao perfil analítico do Consumer em cada leitura.
5. O renderer conhece formatos de payload e repete regras de preview e validação.
6. O módulo chamado `gemini.js` orquestra Gemini e OpenAI, tornando o nome enganoso.
7. O Consumer depende de nomes concretos de tabelas e colunas da versão observada do PDV.
8. Google Drive é tratado por parsing de HTML público e endpoints de download não oficiais.
9. Campanha ativa e teste confirmado existem apenas na memória do processo principal.
10. Configurações operacionais, segredos, estado e dados convivem sob o mesmo diretório lógico.

## 8. Duplicações

| Duplicação                                                                                            | Consequência                              |
| ----------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| validação PIX no core e renderer                                                                      | preview pode divergir do envio            |
| substituição de placeholders no preview e no core                                                     | mensagem revisada pode diferir da enviada |
| regras de identidade em `customer-utils`, `consumer-profiles`, `identity-validator` e `deduplication` | critérios concorrentes de fusão           |
| clientes/produtos em JSON e perfis/fatos em SQLite                                                    | duas representações sem dono único        |
| histórico de IA no JSON e em `ai-history.json`                                                        | fonte de verdade ambígua                  |
| clients Gemini e OpenAI com retry/continuação semelhantes                                             | correções precisam ser replicadas         |
| aliases português/inglês em vários payloads                                                           | contratos largos e difíceis de migrar     |
| CLI e Electron executando campanha por fluxos diferentes                                              | política de segurança inconsistente       |

Os módulos de deduplicação e validação de identidade usados por scripts não participam do fluxo
principal. Antes de migrá-los, é necessário separar regra ainda válida de experimento abandonado.

## 9. Código crítico

| Arquivo                               | Linhas | Motivo                                      |
| ------------------------------------- | -----: | ------------------------------------------- |
| `dashboard/css/layout.css`            |  4.591 | toda a composição visual                    |
| `core/consumer-store.js`              |  1.650 | schema, transação, métricas e perfis        |
| `electron-main.js`                    |  1.030 | composition root e múltiplos casos de uso   |
| `dashboard/js/telas/configuracoes.js` |    935 | fontes, IA, PIX, intervalos e templates     |
| `core/consumer-extractor.js`          |    894 | descoberta Firebird, subprocessos e parsing |
| `core/ai-context.js`                  |    777 | seleção e exposição de dados à IA           |
| `core/consumer-backup.js`             |    619 | transformação e política de importação      |
| `core/gemini.js`                      |    574 | orquestração multi-provider                 |
| `core/customer-utils.js`              |    525 | identidade, dívida e elegibilidade          |
| `core/consumer-sync.js`               |    490 | estado e agendamento do Drive               |
| `core/whatsapp.js`                    |    459 | ciclo da sessão do WhatsApp                 |
| `core/sender.js`                      |    274 | efeito externo de envio                     |

`tokens.css` possui 433 linhas e é um ativo visual real. Deve alimentar a futura identidade
configurável, sem transformar a paleta Vale Verde em padrão fixo do produto.

## 10. Regras de negócio

Regras confirmadas que precisam de testes de caracterização antes da migração:

1. Cobrança automática seleciona cliente com telefone e saldo a partir de R$ 50,00.
2. Saldos abaixo de R$ 50,00 aparecem como acompanhamento, não como cobrança elegível.
3. O backup não fornece vencimento; saldo aberto não autoriza afirmar inadimplência ou atraso.
4. Clientes inativos são preservados, mas não participam das campanhas e métricas ativas.
5. Promoção seleciona clientes com telefone, sem preferência de marketing ou consentimento.
6. No fluxo Electron, campanha exige teste cuja mensagem, PIX e mídia não tenham mudado.
7. O teste vale por uma hora e é consumido ao iniciar a campanha.
8. O intervalo permitido é de 3 a 120 segundos; o atraso entre destinatários é aleatório.
9. Só uma campanha pode ficar ativa no processo.
10. Template é determinístico: o sistema troca placeholders e não acrescenta rodapé.
11. Placeholders PIX exigem configuração PIX válida.
12. Imagens de campanha aceitam PNG, JPG, JPEG ou WEBP até 16 MB.
13. Número sem conta WhatsApp gera erro individual sem interromper os demais envios.
14. Backups iguais são idempotentes por `sourceKey + SHA-256`.
15. Backup mais antigo não substitui o mais novo, salvo opção explícita interna.
16. Snapshot autoritativo vazio é recusado para impedir aposentadoria total da base.
17. Registro ausente no snapshot novo é inativado/cancelado, não apagado.
18. Perfis são vinculados por identificador forte único; colisões ficam pendentes.
19. Nome exato só vincula quando é único e não contradiz identidade forte.
20. A IA do gestor pode ler e preparar rascunhos, mas não executar envios.

Inconsistência confirmada: o CLI envia sem o teste obrigatório do fluxo Electron. A política final
de envio precisa ser única e aplicada no caso de uso, não apenas na interface.

## 11. Dívida técnica

- duas persistências sem mecanismo formal de migração;
- 32 comandos IPC sem schemas, autorização por operação ou taxonomia de erro;
- objetos e arquivos muito grandes;
- estado de campanha volátil;
- configuração e marca hardcoded em vários pontos;
- chamadas síncronas de I/O no processo principal;
- módulos aparentemente mortos e scripts fora do fluxo suportado;
- ausência de logger estruturado e correlation ID;
- ausência de fila, retry e idempotency key para envio;
- ausência de política de retenção e exclusão de dados;
- aliases e compatibilidade acumulados sem versão de contrato;
- escrita de reconciliação do Consumer durante leitura de bootstrap;
- parsing de Google Drive público dependente de formato de página de terceiro;
- regras importantes expressas como constantes internas não configuráveis.

## 12. Riscos

| Risco                                                     | Probabilidade        | Impacto                         | Severidade | Direção de mitigação                          |
| --------------------------------------------------------- | -------------------- | ------------------------------- | ---------- | --------------------------------------------- |
| promoção enviada a quem pediu para parar                  | alta no modelo atual | reputacional e legal            | crítica    | consentimento e supressão determinísticos     |
| reenvio após queda durante campanha                       | média                | mensagem duplicada              | alta       | execução durável e idempotência               |
| mudança do WhatsApp Web quebrar automação                 | alta                 | canal indisponível              | alta       | adapter, contrato e testes de compatibilidade |
| IA responder ou ofertar fato inventado                    | média                | dano ao cliente                 | alta       | ferramentas determinísticas e políticas       |
| IA receber PII/financeiro além do necessário              | média                | privacidade                     | alta       | minimização por caso de uso e auditoria       |
| corrupção do JSON resultar em base vazia aparente         | baixa/média          | perda operacional               | alta       | recovery explícito e bloqueio seguro          |
| schema do Consumer mudar                                  | média                | importação incompleta/incorreta | alta       | fingerprint, compatibilidade e fixtures       |
| Drive público mudar ou ficar privado                      | média                | sincronização interrompida      | média      | adapter substituível e erro operacional       |
| Firebird ao vivo interferir no PDV                        | depende da solução   | operação da loja                | crítica    | somente leitura, réplica/backup e ADR         |
| credencial financeira permanecer no código                | confirmada no legado | exposição e configuração errada | alta       | remover defaults reais e migrar pelo front    |
| campanha automática baseada em padrão exagerar frequência | alta sem política    | bloqueio/denúncia               | crítica    | opt-in, limites e janela de silêncio          |
| produto assumir multi-tenancy incorreto                   | média                | retrabalho estrutural           | alta       | decisão antes do modelo de instalação         |

## 13. Bugs

### Confirmados

1. O teste unitário `mantem um unico cliente e percorre os estados do QR sem Chromium real`
   falha porque o QR do terminal é atrasado por timer e a asserção observa uma lista vazia.
2. `scripts/clean-duplicates.js` requer `./deduplication` e `./consumer-store`, mas os módulos
   estão em `core/`; o script não resolve esses caminhos a partir de `scripts/`.
3. `scripts/test-features.js` requer `./core/customer-utils` a partir de `scripts/`, também com
   caminho incompatível com a árvore atual.
4. O contador documentado de 31 IPCs está desatualizado: o commit analisado possui 32 handlers.

### Comportamentos perigosos, ainda não classificados como bug de produção

- `readDb()` renomeia JSON inválido e retorna banco vazio sem interromper a operação;
- o CLI contorna teste e confirmação obrigatórios do Electron;
- a reconciliação do snapshot mais recente pode escrever durante uma leitura;
- falhas por destinatário viram texto livre, dificultando retry seletivo e auditoria;
- não há recuperação da campanha após encerramento, energia ou atualização.

## 14. Gaps

### Requisitos apresentados pelo proprietário e ainda ausentes

- atendimento bidirecional no WhatsApp;
- identificação de intenção do cliente;
- resposta de cardápio do dia somente sob consulta;
- cadastro e publicação diária do cardápio;
- descadastro imediato de campanhas por solicitação;
- preferências por tipo de comunicação;
- identificação de padrões para ofertas relevantes;
- política segura para iniciativa automática em dias diferentes;
- configuração de marca, caminhos, IA e comportamento pelo front;
- opção de leitura mais próxima do tempo real no Consumer/Firebird;
- produto instalável para outras lojas sem identidade Vale Verde fixa.

### Gaps operacionais e arquiteturais

- não existe inbox, conversa, estado de atendimento ou escalonamento humano;
- não existe modelo de consentimento, finalidade, origem ou prova;
- não existe lista de supressão antes do envio;
- não existe catálogo editorial separado do histórico do PDV;
- não existe agendador durável;
- não existe modelo de política de IA por ação;
- não existe atualização remota no legado;
- não existe backup/restauração do estado próprio do aplicativo;
- não existe gestão de retenção, exportação ou exclusão de cliente;
- não existe telemetria operacional ou health check.

## 15. Pontos de extensão

Pontos que podem ser extraídos sem big bang:

1. `consumer-extractor.js` já possui um contrato de snapshot validável.
2. `consumer-backup.js` separa extração bruta de transformação canônica.
3. `consumer-store.js` usa transação e IDs externos estáveis.
4. `sender.js` concentra o efeito final do envio, embora ainda misture regras.
5. `templates-store.js` e `message.js` definem mensagem determinística.
6. `AiCredentialStore` já isola credenciais com `safeStorage`.
7. `BusinessContextService` já aplica recuperação local e orçamento de contexto.
8. `ai-actions.js` já distingue leitura de proposta não executável.
9. O preload já funciona como allowlist, facilitando migração canal a canal.
10. Os E2E isolam diretórios por teste e fornecem base para caracterização.

Novas portas candidatas, ainda sem desenho definitivo:

- fonte de dados Consumer;
- transporte de mensagens;
- repositório de consentimento e preferências;
- catálogo/cardápio publicado;
- provedor de IA;
- relógio/agendador;
- cofre de credenciais;
- armazenamento de marca e configuração da instalação.

## 16. Dependências externas

| Sistema              | Uso atual                             | Falha esperada                                  |
| -------------------- | ------------------------------------- | ----------------------------------------------- |
| WhatsApp Web         | autenticação e envio                  | QR, desconexão, mudança interna, bloqueio       |
| Chromium/Chrome/Edge | automação do WhatsApp                 | binário ausente ou incompatível                 |
| Firebird 4/5         | restaurar e consultar backup          | ferramenta ausente, timeout, schema diferente   |
| Google Drive público | localizar e baixar fonte              | pasta privada, HTML alterado, arquivo excessivo |
| Gemini               | análises do gestor                    | chave/modelo/rede/limite                        |
| OpenAI               | análises do gestor                    | chave/modelo/rede/limite                        |
| filesystem local     | dados, sessão, relatórios e templates | permissão, corrupção, espaço                    |
| DPAPI/safeStorage    | chave de IA                           | indisponibilidade do cofre ou outro usuário     |

Não existe integração oficial com API do Consumer, WhatsApp Business API, Google Drive autenticado
ou banco Firebird de produção ao vivo.

## 17. Segurança

### Controles positivos existentes

- `contextIsolation: true`, `sandbox: true` e `nodeIntegration: false`;
- CSP com `object-src 'none'` e `base-uri 'none'`;
- abertura externa limitada a HTTP, HTTPS e `mailto` no legado;
- preload com métodos enumerados;
- credenciais de IA cifradas por `safeStorage` e gravação atômica;
- limpeza de temporários e validação de caminhos em fluxos críticos;
- exclusões de dados sensíveis no Git e no pacote;
- sanitização de Markdown com DOMPurify;
- erros de IA e sincronização tentam omitir chaves e URLs.

### Lacunas

- dados de clientes, relatórios, histórico de IA e SQLite ficam em claro no disco;
- sessão do WhatsApp não possui política própria de proteção, expiração ou backup;
- IPC não valida payload com schema nem autentica origem por capability;
- o bootstrap entrega uma superfície grande de dados ao renderer;
- logs por `console` não têm redaction central ou correlation ID;
- há dados financeiros reais como defaults no código legado; os valores não são reproduzidos aqui;
- contexto de IA inclui nomes, saldos e padrões de compra, apesar de omitir telefone e documento;
- não há consentimento explícito para uso de dados em IA ou marketing;
- não há política de retenção/apagamento;
- o alvo atual abre URLs externas sem a allowlist de protocolo já existente no legado.

Qualquer migração de credenciais, PIX, sessão ou consentimento aciona o §98 e exige decisão humana.

## 18. Performance

### Pontos positivos

- SQLite usa WAL, `busy_timeout`, `synchronous = FULL` e transação `BEGIN IMMEDIATE`;
- backups duplicados são eliminados antes da restauração;
- cache Consumer usa tamanho e `mtime` do SQLite;
- contexto da IA tem cache e limite de caracteres;
- consultas de resumo possuem índices úteis.

### Gargalos prováveis

- o JSON inteiro é lido, normalizado e regravado em várias operações;
- o bootstrap carrega todos os perfis Consumer e combina toda a base;
- consultas de IA carregam histórico detalhado de todos os perfis em páginas de 500;
- `_buildHistory` executa múltiplas consultas por cliente e por pedido, padrão N+1;
- I/O síncrono ocorre no processo principal do Electron;
- renderer recebe listas completas em vez de paginação por consulta;
- importação Firebird executa uma consulta grande por entidade e aceita até 128 MB por saída;
- relatórios são produzidos em três formatos no caminho síncrono da conclusão da campanha.

Não existem medições versionadas de startup, memória, importação, bootstrap, campanha ou custo de
IA. Esses itens devem ganhar baseline antes de qualquer otimização.

## 19. Testes

### Legado

| Camada                  | Resultado em 2026-09-25 |
| ----------------------- | ----------------------- |
| unitários `node --test` | 141/142 aprovados       |
| E2E Electron            | 4/4 aprovados           |
| cobertura               | não medida              |

Os testes cobrem bem Consumer, identidade, Drive, IA, PIX, templates e vários detalhes do
WhatsApp. Há pouca ou nenhuma caracterização de campanha interrompida, concorrência real,
recuperação, segurança IPC, corrupção, performance e instalador.

### Alvo

A fundação possui Vitest, Testing Library, Playwright, teste de segurança e thresholds futuros
para domínio/aplicação. Como essas camadas estão vazias, ainda não há equivalência funcional com
o legado.

### Baseline obrigatório antes de migrar

- equivalência de elegibilidade de cobrança;
- mensagem final byte a byte para placeholders;
- identidade e não fusão de clientes ambíguos;
- importação repetida, antiga, vazia e interrompida;
- campanha pausada, cancelada, reiniciada e retomada;
- supressão de destinatário em qualquer caminho de envio;
- mensagem recebida, opt-out e resposta de cardápio;
- política de ação da IA e escalonamento humano.

## 20. CI/CD

O legado não possui `.github/` nem pipeline. Build, teste e publicação dependem de comandos locais.
O instalador é NSIS one-click, sem assinatura configurada e sem provenance automatizada.

O alvo já possui:

- CI para formatação, lint, tipos, arquitetura, dead code, testes, audit e SBOM;
- E2E no Windows;
- workflow de release por tag;
- hashes de artefato e publicação pelo `electron-builder`;
- Dependabot.

Lacunas do alvo a validar depois do Discovery:

- proteção de branch e status real dos workflows remotos;
- assinatura de código;
- teste do instalador e de upgrade;
- canal e rollback exercitados;
- secrets de release e dry-run manual;
- política para excluir a fotografia do legado das ferramentas do alvo.

## 21. Atualização

Não há `autoUpdater` nem `electron-updater` no legado. Toda atualização exige reinstalação ou
execução direta do código-fonte local.

O alvo declara `electron-updater`, canais e publicação GitHub, mas não possui código que consulte,
baixe, valide, instale ou reverta atualização. Portanto, a arquitetura de update ainda é
greenfield, apesar da infraestrutura de build preparada.

Antes de ativar atualização remota serão necessários:

- certificado e identidade final do produto;
- decisão sobre canais por instalação;
- janela de manutenção e campanha ativa;
- backup de configuração e dados antes do update;
- comportamento offline;
- versão mínima e rollback;
- teste de atualização interrompida.

## 22. IA

### O que existe

- provedores Gemini e OpenAI selecionáveis;
- credenciais pelo front e cifradas localmente;
- descoberta/validação de modelo;
- retry, timeout e continuação de resposta;
- contexto por intenção, cache e orçamento;
- histórico local de conversa;
- relatório executivo, diagnóstico, perguntas e copy de campanha;
- ferramentas locais de leitura e propostas que não executam ações.

### O que não existe

- atendimento ao cliente;
- escuta de mensagens do WhatsApp;
- memória por cliente/conversa;
- classificação determinística de opt-out;
- base de conhecimento de cardápio vigente;
- aprovação por classe de ação;
- escalonamento para humano;
- avaliação de respostas ao cliente;
- controle de frequência e política comercial;
- auditoria completa de prompt, contexto, decisão e resposta.

### Avaliação para o objetivo novo

O contexto legado já calcula frequência, dias, horas, produtos e categorias favoritas. Isso é
evidência útil para segmentação, mas não autoriza contato. O novo sistema deve separar:

1. cálculo local do padrão;
2. elegibilidade por consentimento e política;
3. seleção de oferta válida;
4. geração/revisão de mensagem;
5. envio auditável.

Opt-out, saldo, preço, disponibilidade e cardápio devem ser resolvidos por ferramentas
determinísticas. A IA pode interpretar linguagem e redigir, mas não deve inventar nem decidir
sozinha uma política de envio.

## 23. MCP

A arquitetura MCP do alvo já está documentada em `docs/mcp/08-MCP-ARCHITECTURE.md` e no
ADR-0002. O Discovery não encontrou necessidade de novo servidor MCP para implementar o produto.

Conclusões:

- MCP é infraestrutura de engenharia, não runtime do cliente;
- nenhum dado de backup, cliente, sessão ou relatório deve sair para uma ferramenta de agente;
- fatos deriváveis continuam pertencendo à análise de código;
- decisões, riscos e relações relevantes devem ir ao grafo versionado;
- a ausência eventual de Serena/RepoWise não autoriza pular busca e impacto; ferramentas locais
  suprem a operação com menor semântica, mas preservam o protocolo.

## 24. Dados

### Armazenamentos atuais

| Armazenamento               | Conteúdo                                                                                | Proteção                   |
| --------------------------- | --------------------------------------------------------------------------------------- | -------------------------- |
| `valeverde-db.json`         | clientes, produtos, relatórios, importações, configuração e IA                          | arquivo local em claro     |
| `consumer-analytics.sqlite` | imports, clientes, IDs, produtos, pedidos, itens, pagamentos, conta-corrente e entregas | SQLite local em claro      |
| `ai-credentials.json`       | ciphertext e modelos                                                                    | conteúdo cifrado por DPAPI |
| `ai-history.json`           | conversa do gestor                                                                      | arquivo local em claro     |
| diretório de templates      | texto e imagem                                                                          | arquivo local              |
| diretório de reports        | XLSX, CSV e TXT com resultados                                                          | arquivo local em claro     |
| diretório de sessão         | autenticação WhatsApp                                                                   | estado local da biblioteca |
| `campaign-media`            | cópias de imagens importadas                                                            | arquivo local              |

### Modelo Consumer extraído

O extrator lê 12 entidades: contatos, categorias, produtos, detalhes de produto, origens de pedido,
pedidos, itens, pagamentos, formas de pagamento, conta-corrente, entregas e tipos de entrega.

O modelo analítico reduz isso a oito tabelas principais mais identificadores:

- imports;
- customers;
- customer_identifiers;
- products;
- orders;
- order_items;
- order_payments;
- ledger_entries;
- deliveries.

### Limites conhecidos

- não há vencimento da dívida;
- nem todo pedido possui cliente;
- canal de entrega só é conhecido com evidência explícita;
- snapshots novos aposentam ausentes, mas não preservam uma versão temporal completa de cada campo;
- `PRAGMA user_version = 1` é definido, porém não há migrations;
- o JSON usa `version: 3`, mas sua “migração” é normalização em leitura;
- não há modelo de consentimento, conversa, cardápio, instalação ou loja.

### Backup versus Firebird ao vivo

O legado nunca consulta a base de produção diretamente. Para backup, restaura em diretório
temporário; para `.fb` bruto, copia antes de consultar. Uma integração ao vivo muda disponibilidade,
credenciais, concorrência e risco operacional e precisa de ADR próprio.

## 25. Estratégia de migração preliminar

### Princípios

- manter o legado em produção até equivalência observável;
- migrar por capacidades, não por pastas;
- caracterizar antes de substituir;
- proibir qualquer caminho de envio que ignore consentimento;
- separar configuração da instalação, segredo e dado operacional;
- preservar backup Consumer como baseline mesmo se surgir fonte ao vivo.

### Disposição preliminar

| Capacidade                      | Classificação         | Motivo                                           |
| ------------------------------- | --------------------- | ------------------------------------------------ |
| extração Firebird/Consumer      | `EXTRACT`             | alto valor, limite claro, precisa adapter        |
| transformação canônica Consumer | `KEEP + REFACTOR`     | regras maduras e testadas                        |
| SQLite analítico                | `REFACTOR`            | bom núcleo, arquivo monolítico e sem migrations  |
| JSON principal                  | `REPLACE` gradual     | escrita integral e modelo misto                  |
| identidade de clientes          | `EXTRACT`             | regra crítica espalhada                          |
| templates determinísticos       | `KEEP + EXTRACT`      | comportamento correto e testado                  |
| campanha Electron               | `REPLACE` gradual     | estado volátil e política na UI/main             |
| sender WhatsApp                 | `EXTRACT`             | efeito útil atrás de contrato                    |
| lifecycle WhatsApp              | `KEEP + REFACTOR`     | compatibilidade real, falta inbound              |
| IA do gestor                    | `EXTRACT`             | capacidades úteis, nome e fronteiras inadequados |
| scripts de deduplicação antigos | `UNKNOWN`             | fora do fluxo e alguns caminhos quebrados        |
| CLI de envio                    | `DEPRECATE` candidato | contorna política; uso real não confirmado       |
| UI e tokens                     | `EXTRACT + REBUILD`   | preservar UX validada em componentes             |

### Ondas propostas

1. **Wave 0 — fechar decisões de produto:** instalação por loja, consentimento, autonomia da IA,
   política de envio, fonte Consumer e migração de credenciais.
2. **Wave 1 — contratos e testes de caracterização:** identidade, importação, template, campanha,
   transporte e configuração.
3. **Wave 2 — dados e configuração:** migrations, instalação/loja, cofre, consentimento,
   preferências e auditoria.
4. **Wave 3 — Consumer:** portar backup/extrator/store sem mudar comportamento; medir escala.
5. **Wave 4 — mensageria segura:** outbox durável, idempotência, pause/resume e lista de supressão.
6. **Wave 5 — cobrança e campanha:** equivalência do legado sobre o novo motor.
7. **Wave 6 — atendimento:** inbound, conversa, cardápio vigente, opt-out e humano.
8. **Wave 7 — IA controlada:** classificação, ferramentas determinísticas, avaliações e limites.
9. **Wave 8 — segmentação responsável:** padrões locais, consentimento, frequência e aprovação.
10. **Wave 9 — fonte mais atual do Consumer:** avaliar backup frequente, réplica ou leitura ao vivo.
11. **Wave 10 — update e hardening:** assinatura, rollout, rollback, recuperação e observabilidade.

### Gatilhos de decisão humana antes da arquitetura alvo

1. **Consentimento:** opt-out global ou por categoria? Como registrar opt-in existente?
2. **Autonomia:** quais respostas a IA pode enviar sem revisão e quais sempre escalam?
3. **Proatividade:** campanhas comportamentais serão sugestões ao gestor ou envios automáticos?
4. **Frequência:** limites por cliente, horários silenciosos e janela mínima entre contatos.
5. **Cobrança:** pedido de parar marketing também bloqueia cobrança transacional legítima?
6. **Cardápio:** texto, imagem, PDF ou catálogo estruturado? Qual validade e aprovação?
7. **Consumer:** qual latência é necessária e qual acesso oficial à base existe?
8. **Instalação:** uma loja por instalação ou várias lojas simultâneas?
9. **Dados:** prazo de retenção de conversa, campanhas, relatórios e histórico de IA.
10. **Credenciais:** plano para remover e rotacionar defaults financeiros existentes.

Essas perguntas não impedem continuar para a decisão tecnológica e a arquitetura alvo. Elas
impedem apenas que esses documentos inventem políticas de envio, finanças, segurança ou dados.
