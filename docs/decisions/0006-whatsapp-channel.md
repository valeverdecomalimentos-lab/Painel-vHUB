# ADR-0006 — Canal de WhatsApp e Adapter de Mensageria

- **Status:** Proposto
- **Data:** 2026-09-25
- **Decisores:** proprietário do projeto — confirmação pendente
- **Códice:** §30, §39, §73, §98, §103

## Context

O legado usa automação web com `whatsapp-web.js` e Puppeteer e funciona em produção real. O alvo
precisa manter cobrança, campanhas e atendimento bidirecional, mas será comercializado para outras
empresas. O canal de envio passa a ter risco de conta, suporte, compliance, custo, disponibilidade
e responsabilidade comercial.

O domínio não deve conhecer a biblioteca ou o provedor. O adapter precisa expor capacidades
normalizadas: conectar, receber mensagem, enviar texto/mídia, consultar estado, obter recibo,
cancelar quando suportado e encerrar sessão.

Este ADR não afirma que um provedor específico é permitido ou proibido. Termos, disponibilidade,
preços e requisitos de cada canal devem ser verificados nas fontes oficiais antes da implementação.

## Problem

Qual canal de WhatsApp o Painel vHUB pode oferecer no produto comercial e como preservar a troca de
canal sem reescrever cobrança, campanhas, consentimento ou atendimento?

## Options

- **A — Canal oficial:** API oficial e recursos exigidos pelo provedor, com autenticação, webhooks,
  templates e operação de rede definidos pelo produto.
- **B — Automação web atual:** manter a sessão local baseada em navegador e a compatibilidade do
  legado, aceitando o risco comercial e operacional correspondente.
- **C — Adapter dual:** manter uma porta comum e dois adapters, liberando cada um somente após
  aprovação comercial, técnica e de suporte por instalação.

## Evaluation

| Critério                    | A — oficial         | B — web atual  | C — adapter dual |
| --------------------------- | ------------------- | -------------- | ---------------- |
| Continuidade com o legado   | baixa               | alta           | alta             |
| Risco de bloqueio de conta  | menor*              | maior          | depende do canal |
| Atendimento inbound         | contrato externo    | eventos locais | dois contratos   |
| Operação offline            | baixa               | maior          | varia            |
| Distribuição comercial      | previsível*         | incerta        | exige matriz     |
| Migração inicial            | alta                | baixa          | alta             |
| Complexidade de suporte     | média               | média          | alta             |
| Reversibilidade             | alta                | média          | alta             |
| Dependência de sessão local | não necessariamente | sim            | por adapter      |

`*` depende de aprovação, disponibilidade, contrato, conta e política do provedor; não é garantia.

## Decision

**Ainda não decidido.**

### Proposta arquitetural

Adotar desde já uma porta `CanalMensageria` independente do provedor e impedir que qualquer domínio
importe `whatsapp-web.js`, Puppeteer ou SDK externo. A implantação comercial deve priorizar o canal
oficial, se ele atender os requisitos de inbound, mídia, cobrança transacional, suporte e custo.

O adapter web só pode permanecer em uma instalação comercial após o proprietário aceitar por escrito
o risco de bloqueio, a responsabilidade por sessão e o plano de contingência. A existência do adapter
não autoriza campanhas novas nem remove consentimento e supressão.

Essa é uma proposta, não uma decisão aceita. O proprietário deve responder D-02 com o canal permitido
no MVP, a responsabilidade por bloqueio e a estratégia para indisponibilidade.

## Consequences

Se A for aceita:

- autenticação, webhook, templates, limites, recibos e disponibilidade viram contratos de integração;
- o produto precisará de conectividade e suporte ao onboarding do provedor;
- a migração do número/sessão do legado deve ser planejada sem duplicar envio;
- testes de contrato e sandbox tornam-se obrigatórios antes de produção.

Se B for aceita:

- sessão local, QR, navegador, armazenamento de estado e compatibilidade de versão viram risco do
  produto;
- update do navegador ou bloqueio de conta pode interromper cobrança e campanha;
- o suporte precisa de diagnóstico de sessão sem exportar cookies ou tokens;
- o contrato comercial deve deixar essa responsabilidade explícita.

Se C for aceita:

- cada instalação precisa declarar o canal ativo e suas capacidades;
- filas, recibos, retries e limites não podem misturar canais;
- a matriz de paridade deve indicar recursos ausentes em cada adapter;
- o produto terá maior custo de teste e suporte.

Em qualquer opção, opt-out, supressão, consentimento, idempotência e auditoria continuam sendo
regras do domínio e não do provedor.

## Rejected Alternatives

Nenhuma opção foi rejeitada; o status é **Proposto**. A porta comum é uma decisão arquitetural
preparatória para reduzir acoplamento, não uma autorização para distribuir ambos os canais.

## Migration Impact

O legado continua intocado. A migração deve caracterizar conexão, recebimento, envio, mídia, recibo,
falha, QR/sessão e encerramento antes de substituir cada fluxo. Durante uma transição, deve existir
uma única autoridade de envio para cada contato e chave idempotente compartilhada.

Não duplicar campanha entre adapters. Um corte de canal exige pausa, drenagem ou cancelamento da fila,
reconciliação de recibos e confirmação do estado antes de liberar o novo adapter.

## Future Revisit Conditions

Reabrir este ADR se ocorrer qualquer uma destas condições:

1. o canal oficial não suportar uma capacidade essencial comprovada do produto;
2. o adapter web sofrer bloqueio, perda de sessão ou regressão operacional relevante;
3. preços, limites, termos ou disponibilidade mudarem materialmente;
4. surgir um provedor intermediário com garantias comerciais melhores;
5. o produto passar a operar múltiplos canais além do WhatsApp.
