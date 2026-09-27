# 01 — Decisão de Tecnologia do Painel vHUB

> Segunda entrega do Códice Arquitetural §102.
> Status: **concluído** · Data: 2026-09-25 · Registro da decisão: ADR-0001.

## 1. Objetivo

Selecionar o runtime desktop com o menor custo total de engenharia para reconstruir e comercializar
o Painel vHUB, sem escolher pela preferência do autor nem pelo tamanho isolado do instalador.

Este documento é a análise comparativa exigida pelo §102. O
[`ADR-0001`](decisions/0001-desktop-runtime.md) continua sendo o registro proprietário da decisão.

## 2. Evidências de entrada

A comparação usa fatos confirmados no [`Discovery`](00-DISCOVERY-REPORT.md):

- o legado funcional já usa Electron, Node e automação de navegador;
- WhatsApp depende hoje de `whatsapp-web.js` e Puppeteer;
- o Consumer é importado por arquivos e por subprocessos `gbak`/`isql` do Windows;
- planilhas, PDFs, Google Drive e provedores de IA já possuem integrações Node;
- a aplicação precisa ler arquivos locais, manter sessão e operar sem servidor central obrigatório;
- não existe updater funcional no legado;
- o maior risco está em regras, dados, envio e recuperação, não em renderização gráfica.

A decisão explícita anterior do proprietário por JavaScript, TypeScript e Electron foi tratada como
restrição conhecida, mas não alterou os critérios nem a pontuação.

## 3. Restrições obrigatórias

Qualquer opção precisa suportar:

1. Windows desktop instalável e atualizável remotamente;
2. integração local com arquivos, Consumer/Firebird e Google Drive;
3. canal de WhatsApp atual durante a migração;
4. execução offline das funções locais essenciais;
5. proteção de credenciais, sessão, PII e dados financeiros;
6. migração incremental, mantendo o legado vivo até cada corte;
7. manutenção realista para uma equipe pequena;
8. domínio independente do runtime para permitir troca futura.

## 4. Alternativas

### A. Electron + TypeScript

Node no processo principal, Chromium no renderer e preload isolado. Reaproveita o ecossistema do
legado e mantém uma linguagem na maior parte do produto.

### B. Tauri 2 + TypeScript + sidecar Node

WebView2 com backend Rust. Como o canal atual de WhatsApp depende do ecossistema Node, a migração
exigiria um sidecar Node e comunicação adicional entre WebView, Rust e Node.

### C. .NET com WPF ou Avalonia

Boa integração com Windows e recursos nativos, mas exige reescrever ou encapsular as integrações
Node atuais, além de manter duas stacks durante a migração.

### D. PWA ou aplicação web

Distribuição simples, porém incompatível como runtime único com subprocessos Firebird locais,
acesso controlado a backups no disco e sessão persistente da automação atual do WhatsApp.

## 5. Matriz objetiva

Escala: 1 inadequado, 3 aceitável com custo, 5 forte aderência. A nota final é ponderada em 100.

| Critério                                      | Peso | Electron | Tauri + Node |     .NET |      PWA |
| --------------------------------------------- | ---: | -------: | -----------: | -------: | -------: |
| Continuidade de WhatsApp e migração Node      |   20 |        5 |            3 |        2 |        1 |
| Integrações locais e Consumer/Firebird        |   15 |        5 |            4 |        4 |        1 |
| Segurança por construção e superfície exposta |   15 |        3 |            4 |        4 |        4 |
| Atualização, assinatura e rollback            |   10 |        5 |            4 |        3 |        5 |
| Manutenção por equipe pequena                 |   15 |        5 |            2 |        2 |        3 |
| Migração incremental sem big-bang             |   10 |        5 |            2 |        1 |        1 |
| Memória, startup e tamanho do pacote          |    8 |        3 |            5 |        4 |        4 |
| Empacotamento e suporte em campo              |    7 |        4 |            2 |        3 |        2 |
| **Nota ponderada**                            |  100 | **89,4** |     **64,8** | **56,6** | **49,2** |

Electron perde em consumo de recursos e em segurança por padrão. Ele vence porque evita um segundo
backend e preserva as integrações que já provaram valor em produção. Tauri só eliminaria o Node se
o canal de WhatsApp deixasse de depender dele.

## 6. Decisão

Adotar **Electron + TypeScript**, com React no renderer conforme ADR-0003 e separação rígida entre
domínio, aplicação, contratos e adapters.

A escolha só é válida com estas contrapartidas:

- `contextIsolation: true`, `sandbox: true` e `nodeIntegration: false`;
- preload mínimo, sem API genérica, expondo apenas contratos IPC permitidos;
- schema runtime de entrada e saída em cada canal;
- CSP estrita e nenhuma navegação arbitrária no renderer;
- `safeStorage` para segredos locais e redaction de logs;
- atualização assinada, canais, versão mínima, rollback e verificação de integridade;
- budgets medidos de startup, memória, CPU e tamanho do instalador;
- nenhuma importação de Electron, Node, banco, WhatsApp ou IA no domínio;
- automação do WhatsApp atrás de um port substituível.

Essas condições serão detalhadas em arquitetura, segurança, integração e atualização. Sem elas,
“usar Electron” não está arquiteturalmente concluído.

## 7. Impacto comercial e operacional

- A vHUB produz um binário e um fluxo de atualização; personalização de loja é configuração.
- Publisher, assinatura e confiança do instalador permanecem sob controle da vHUB.
- O instalador maior é aceito em troca de menor risco de migração e suporte.
- O suporte precisa coletar diagnóstico sanitizado sem expor sessão, chaves ou dados de clientes.
- Licença, ativação, planos e funcionamento offline são decisões comerciais separadas do runtime.
- O uso comercial de automação web do WhatsApp permanece risco explícito e exige ADR próprio.

## 8. Alternativas rejeitadas

### Tauri 2

Rejeitado neste ciclo porque o sidecar Node manteria os custos do Node e acrescentaria Rust,
WebView2, empacotamento e mais uma fronteira IPC. Reavaliar se o WhatsApp migrar para API oficial
HTTP ou se Node deixar de ser necessário.

### .NET

Rejeitado porque transforma a migração em reescrita de integrações maduras e aumenta o número de
stacks mantidas. A integração nativa com Windows não compensa o risco de paridade funcional.

### PWA ou web puro

Rejeitado como runtime principal por não atender os requisitos locais sem um agente desktop, o que
recriaria a complexidade que a alternativa deveria remover.

## 9. Riscos aceitos

| Risco                            | Tratamento obrigatório                              |
| -------------------------------- | --------------------------------------------------- |
| superfície de ataque do Electron | hardening, atualização rápida e gates automatizados |
| consumo de memória e disco       | budgets, telemetria local e perfilamento            |
| IPC virar acoplamento global     | contratos por capacidade e testes de contrato       |
| dependência do Chromium          | cadência de atualização e testes E2E                |
| automação web do WhatsApp        | port substituível, política comercial e ADR         |
| falha de update em campo         | assinatura, rollback, versão mínima e runbook       |

## 10. Gatilhos de revisão

Reabrir esta decisão somente se ocorrer pelo menos um:

1. o canal de WhatsApp deixar de exigir runtime Node;
2. consumo normal ultrapassar o budget aprovado e o perfilamento apontar o runtime;
3. tamanho do instalador bloquear distribuição real;
4. requisitos regulatórios ou de segurança proibirem a arquitetura escolhida;
5. a equipe ganhar capacidade permanente em outra stack e houver benefício mensurável;
6. uma integração central deixar de funcionar em Electron.

## 11. Pendências que esta decisão não resolve

- modelo de uma ou várias lojas por instalação;
- política de consentimento e envio;
- acesso ao Firebird ao vivo;
- licenciamento e ativação;
- escolha futura entre API oficial e automação web do WhatsApp;
- armazenamento e restauração de credenciais;
- arquitetura do assistente de IA;
- política de retenção e exclusão de dados.

Essas decisões pertencem aos documentos `02` a `11` e a ADRs próprios. Nenhuma pode ser inferida
apenas porque Electron foi escolhido.

## 12. Critério de conclusão

A comparação exigida pelo §102 está concluída, a decisão coincide com o ADR-0001 e as condições de
segurança e reversibilidade estão explícitas. O próximo passo autorizado é produzir
`02-TARGET-ARCHITECTURE.md`; implementação de domínio continua bloqueada pelo §105.
