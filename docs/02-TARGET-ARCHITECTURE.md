# 02 — Arquitetura Alvo do Painel vHUB

> Terceira entrega do Códice Arquitetural §103.
> Status: **aceito para implementação incremental** · Data: 2026-09-28.
> Este documento autoriza contratos e domínio puro; efeitos externos continuam atrás de gates.

## 1. Propósito

Descrever a arquitetura que permite ao Painel vHUB crescer sem repetir os acoplamentos do legado,
preservar as capacidades de cobrança e Consumer e acrescentar atendimento bidirecional, consentimento,
campanhas duráveis, cardápio sob demanda e IA governada.

O alvo é um aplicativo desktop comercial. A loja configura sua identidade e suas políticas no
produto; a vHUB distribui e atualiza o runtime, enquanto a presença visual obrigatória fica limitada
ao ícone do programa e aos créditos de rodapé.

## 2. Princípios de desenho

1. Domínio puro: regras não conhecem Electron, WhatsApp, Firebird, IA, banco ou HTTP.
2. Portas explícitas: integrações entram por contratos versionados e adapters substituíveis.
3. Composição central: somente o processo principal compõe casos de uso e adapters.
4. Dados duráveis: campanha, consentimento, auditoria e configuração não dependem de memória.
5. Determinismo primeiro: descadastro, supressão, lembrete financeiro e idempotência não dependem de LLM.
6. Configuração segura: o cliente configura pelo painel; segredos não são texto de código.
7. Identidade separada: marca vHUB, identidade da loja e dados operacionais têm donos distintos.
8. Migração incremental: cada capacidade nova substitui um fluxo caracterizado, sem big-bang.
9. Observabilidade sem exposição: logs e diagnósticos carregam correlação, não PII desnecessária.
10. Reversibilidade: toda decisão de integração deve permitir troca do adapter sem reescrever domínio.

## 3. Topologia lógica

```mermaid
flowchart TB
  UI[Renderer React<br/>telas e estado visual]
  PRE[Preload<br/>bridge IPC allowlist]
  MAIN[Main Electron<br/>composição e ciclo de vida]
  APP[Application<br/>casos de uso e orquestração]
  DOM[Domains<br/>regras e invariantes]
  CONTRACTS[Contracts<br/>ports, schemas e eventos]
  INFRA[Infrastructure<br/>adapters concretos]
  DATA[(Persistência local<br/>schema + migrations)]
  CONSUMER[Consumer / Firebird<br/>snapshot ou fonte autorizada]
  WA[WhatsApp adapter<br/>canal substituível]
  AI[AI provider adapter<br/>política e limites]
  DRIVE[Google Drive<br/>backup configurado]
  UPDATE[Distribuição vHUB<br/>update assinado]

  UI --> PRE --> MAIN
  MAIN --> APP
  MAIN --> INFRA
  APP --> DOM
  APP --> CONTRACTS
  INFRA --> CONTRACTS
  INFRA --> DATA
  INFRA --> CONSUMER
  INFRA --> WA
  INFRA --> AI
  INFRA --> DRIVE
  MAIN --> UPDATE
```

A seta representa dependência de implementação. `domains` e `application` não podem importar
qualquer adapter concreto. As barreiras do ESLint e dependency-cruiser verificam essa direção.

## 4. Camadas e responsabilidades

| Camada           | Responsabilidade                                              | Não pode fazer                        |
| ---------------- | ------------------------------------------------------------- | ------------------------------------- |
| `shared`         | tipos básicos, resultados, relógio e utilidades pequenas      | conhecer domínio ou runtime           |
| `domains`        | entidades, invariantes, políticas e eventos de negócio        | I/O, Electron, rede ou persistência   |
| `contracts`      | schemas Zod, ports, comandos, respostas e eventos             | esconder adapter concreto             |
| `application`    | casos de uso, transações e coordenação de ports               | instanciar infraestrutura             |
| `infrastructure` | banco, arquivos, Consumer, WhatsApp, IA, Drive, logs e update | conter decisão de negócio             |
| `preload`        | bridge mínima, validação de canal e serialização              | executar caso de uso ou acessar banco |
| `main`           | janela, ciclo de vida, IPC, composição e segurança Electron   | expor API genérica ao renderer        |
| `renderer`       | telas, acessibilidade, estado visual e feedback               | Node, Electron ou segredo             |

## 5. Módulos de negócio previstos

Os nomes abaixo são fronteiras de trabalho, não autorização para criá-los agora. O modelo final
será fechado em `03-DOMAIN-MODEL.md` e `04-MODULE-BOUNDARIES.md`.

| Módulo                    | Responsabilidade central                                       |
| ------------------------- | -------------------------------------------------------------- |
| instalação e configuração | perfil, políticas, caminhos, provedor e versão de configuração |
| identidade e marca        | identidade da loja e relação com a marca vHUB                  |
| cliente e contato         | cliente, telefone normalizado, preferências e identificação    |
| relacionamento e retenção | sinais comportamentais, oportunidades e evidências             |
| consentimento e supressão | opt-in, opt-out, finalidade, silêncio e reentrada              |
| cobrança assistida        | evidências, revisão e solicitação unitária confirmada          |
| catálogo e cardápio       | produtos, disponibilidade e cardápio publicado                 |
| campanha                  | segmentos, agenda, fila, tentativas e idempotência             |
| atendimento               | conversa, intenção, handoff e resposta                         |
| IA governada              | contexto mínimo, ferramentas permitidas e fallback             |
| Consumer                  | importação, snapshot, reconciliação e qualidade                |
| auditoria e suporte       | eventos, diagnóstico sanitizado e trilha operacional           |

## 6. Fronteira da instalação

A instalação mantém várias lojas configuradas, mas somente uma operação ativa por vez. Cada troca
de loja é explícita e deve suspender ou encerrar com segurança adapters, filas e jobs do contexto
anterior. Configuração, dados, credenciais, sessão, marca, backup, logs e diagnóstico são
particionados por loja; nenhuma operação pode continuar no contexto anterior após a troca.

## 7. Fluxo de entrada do WhatsApp

```mermaid
sequenceDiagram
  participant W as WhatsApp adapter
  participant A as Application
  participant S as Suppression policy
  participant I as Intent + AI policy
  participant T as Domain tools
  participant O as Operator

  W->>A: mensagem normalizada
  A->>S: verificar contato e finalidade
  S-->>A: permitido, suprimido ou desconhecido
  alt pedido de descadastro
    A->>S: registrar supressão determinística
    A-->>W: confirmação curta
  else permitido
    A->>I: intenção + contexto mínimo
    I->>T: consultar cardápio ou status explicitamente autorizado
    T-->>I: resultado validado
    I-->>A: resposta ou necessidade de handoff
    alt precisa de pessoa
      A->>O: abrir atendimento humano
    else resposta automática
      A-->>W: resposta auditável
    end
  else desconhecido
    A-->>W: mensagem segura de esclarecimento
  end
```

A IA nunca pode transformar “pare de me enviar” em sugestão. O comando determinístico de supressão
tem precedência sobre intenção, campanha, segmentação e qualquer provider externo.

## 8. Fluxo de campanha

1. operador publica campanha com finalidade, audiência, janela, frequência e conteúdo;
2. sistema valida configuração, consentimento e política da loja;
3. um snapshot de destinatários é calculado com versão da regra;
4. cada item recebe chave idempotente e estado durável;
5. antes do envio, a supressão é consultada novamente;
6. o adapter envia ou registra falha classificada;
7. retry segue limite e backoff, sem duplicar sucesso confirmado;
8. pausa, cancelamento e retomada preservam auditoria;
9. métricas não expõem telefone em telas ou logs por padrão.

O cardápio do dia usa o mesmo catálogo e pode ser respondido sob demanda sem disparar campanha.

## 8.1 Fluxo de retenção

1. o snapshot Consumer válido alimenta um perfil comportamental local;
2. regras determinísticas calculam recência, frequência, produtos e momentos recorrentes;
3. uma oportunidade registra evidências, confiança, validade e motivos de bloqueio;
4. consentimento, supressão, silêncio e frequência decidem se o contato é elegível;
5. revisão humana ou política aceita autoriza a preparação da mensagem;
6. a IA recebe apenas o resumo necessário e propõe o texto;
7. produto, disponibilidade, preço e política são validados novamente antes da fila;
8. envio, resposta e resultado alimentam auditoria, nunca uma regra oculta do modelo.

As regras detalhadas pertencem a
[`docs/domains/retencao-clientes.md`](domains/retencao-clientes.md). O cálculo pode existir sem IA;
o envio não pode existir sem a política de D-04.

## 9. Fluxo de importação Consumer

```mermaid
flowchart LR
  SOURCE[Arquivo local ou Drive] --> PICK[Seleção e validação]
  PICK --> RESTORE[Restauração temporária isolada]
  RESTORE --> EXTRACT[Extração por schema conhecido]
  EXTRACT --> VALIDATE[Validação e normalização]
  VALIDATE --> PREVIEW[Prévia e relatório de qualidade]
  PREVIEW --> COMMIT[Commit transacional do snapshot]
  COMMIT --> INDEX[Índices e projeções de atendimento]
```

Nenhum importador deve apontar para a base de produção sem ADR específico, teste de concorrência,
backup verificável e autorização do proprietário. A origem, data, hash e versão do snapshot devem
ser auditáveis.

## 10. Configuração e marca

O front-end deve conduzir o cliente por etapas: identidade, dados, integrações, IA, políticas,
campanhas, atendimento, suporte e atualização. Cada etapa exibe estado, validação, impacto e como
reverter.

Configuração visual deve ser dados versionados: nome, logo, cores, tipografia permitida, imagens,
textos, horário e preferências. O produto não deve gerar um build por cliente. A interface mantém
vHUB apenas no ícone e nos créditos de rodapé; Vale Verde é um exemplo de configuração, não uma
identidade fixa.

## 11. Segurança e privacidade por desenho

- renderer sem Node e sem acesso direto a arquivos;
- IPC com allowlist, schemas, autorização, timeout, erro tipado e teste;
- segredo armazenado com `safeStorage`, nunca em JSON exportável por padrão;
- redaction de chave, token, sessão, documento, telefone e conteúdo sensível;
- contexto de IA mínimo e específico à intenção;
- backup dividido entre dados, configuração não secreta, credenciais e sessão;
- auditoria de consentimento, supressão, cobrança, envio, decisão e handoff;
- CSP e navegação restrita;
- update verificado antes de executar.

Os detalhes normativos pertencem a `09-SECURITY-ARCHITECTURE.md`; aqui ficam apenas os limites
que afetam a topologia.

## 12. Resiliência e operação

O sistema precisa sobreviver a queda de energia, perda de rede, reinício do Electron, QR expirado,
provider de IA indisponível, Drive offline, backup corrompido e update interrompido. Para isso,
cada fluxo crítico define estado, retry, timeout, idempotência, recuperação manual e evidência.

Não haverá “fire-and-forget” em campanha, consentimento, importação ou cobrança. Cobrança assistida
só entra no canal após revalidação e confirmação humana individual; nunca há lote ou retry automático.

## 13. Observabilidade

Todo caso de uso relevante deve emitir correlação e resultado classificado. O diagnóstico exportado
para suporte deve permitir investigar versão, integração, fila, erro e migração sem incluir dados
brutos de clientes ou segredos.

Métricas mínimas: tempo de resposta, fila pendente, sucesso/falha por adapter, retries, importação,
campanha suprimida, handoff, consumo de IA e estado do update.

## 14. Decisões aplicadas

Decisões aplicadas: lojas configuradas com uma operação ativa (D-01), adapter web substituível e
contingência segura (D-02), snapshot por pasta pública do Drive a cada 30 minutos por padrão (D-03),
IA BYOK/local-híbrida sem interromper automações (D-05), licença vitalícia sem ativação em runtime
(D-06) e marca híbrida (D-08).

Política por finalidade e supressão (D-04), retenção por categoria (D-07), cobrança assistida e
consulta informativa de saldo (D-09) e backup híbrido sem sessão portátil (D-10) também estão
aplicados. O atendimento personalizado segue o ADR-0015.

## 15. Critério de saída

`02-TARGET-ARCHITECTURE.md` estará pronto quando os documentos de domínio, dados, integrações, IA,
segurança, update e migração concluírem a revisão de consistência. O próximo objetivo é `O-03`:
revisar linguagem, entidades e invariantes antes de derivar contratos.
