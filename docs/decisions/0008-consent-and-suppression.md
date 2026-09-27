# ADR-0008 — Consentimento, Supressão e Política de Envio

- **Status:** Proposto
- **Data:** 2026-09-25
- **Decisores:** proprietário do projeto — confirmação pendente
- **Códice:** §30, §39, §68, §73, §98, §103

## Context

O legado não registra opt-in, finalidade, preferência, opt-out ou lista de supressão persistente.
Promoções podem selecionar clientes somente pela existência de telefone. O produto alvo precisa
continuar cobrando quando autorizado, mas não pode repetir o comportamento de enviar promoções para
quem pediu para parar.

Consentimento, supressão, atendimento e transporte serão módulos diferentes. Um pedido de saída não
pode depender de IA, de sessão ativa, de campanha em memória ou de disponibilidade de provedor.
Este ADR trata de política operacional e arquitetura; validação jurídica da operação comercial ainda
é obrigatória.

## Problem

Qual política deve autorizar, bloquear, silenciar e auditar mensagens de cobrança, atendimento,
cardápio e marketing no Painel vHUB?

## Options

- **A — Marketing somente após opt-in explícito:** cada finalidade de comunicação tem autorização
  registrada; contatos antigos não entram automaticamente em promoção.
- **B — Migrar elegibilidade do legado:** preservar a seleção atual e oferecer opt-out, tratando a
  ausência de pedido como autorização operacional.
- **C — Repermissão progressiva:** contatos antigos recebem apenas uma mensagem operacional de
  confirmação/preferência, e só entram em marketing após resposta válida.
- **D — Política híbrida por finalidade:** cobrança transacional, atendimento solicitado e marketing
  possuem estados, mensagens, limites e provas diferentes.

## Evaluation

| Critério                        | A — opt-in | B — legado | C — repermissão | D — híbrida      |
| ------------------------------- | ---------- | ---------- | --------------- | ---------------- |
| Redução do envio indesejado     | forte      | fraca      | forte           | forte            |
| Continuidade comercial imediata | menor      | alta       | média           | alta             |
| Complexidade de modelo          | média      | baixa      | alta            | alta             |
| Auditabilidade                  | forte      | fraca      | forte           | forte            |
| Migração da base existente      | gradual    | simples    | exige jornada   | exige mapeamento |
| Risco reputacional              | menor      | maior      | médio           | menor            |
| Dependência de decisão jurídica | alta       | alta       | alta            | alta             |

## Decision

**Ainda não decidido.**

### Proposta técnica

Adotar **D — política híbrida por finalidade**, combinada com o nível de segurança de A/C:

- marketing e promoções exigem autorização registrada para a finalidade;
- ausência de autorização nunca vira elegibilidade automática de marketing;
- pedido de opt-out grava supressão determinística, imediata e prioritária;
- atendimento iniciado pelo cliente pode responder conforme política, sem inscrever o contato em
  campanha;
- cobrança transacional só será separada de marketing após o proprietário confirmar sua definição,
  texto, janela e base legal/operacional;
- contatos migrados do legado entram como `preferência_desconhecida`, não como autorizados;
- toda decisão de envio registra finalidade, regra, versão, momento, origem e resultado.

Essa proposta não é aceite jurídico nem autorização de disparo. O proprietário deve definir D-04:
finalidades, comandos de saída, reentrada, frequência máxima, silêncio, cobrança transacional e
responsável pela aprovação.

## Consequences

Se a proposta for aceita:

- cada mensagem terá uma finalidade obrigatória;
- a fila consulta supressão imediatamente antes do envio, mesmo que o segmento já tenha sido criado;
- opt-out funciona com palavras e comandos determinísticos antes de qualquer chamada à IA;
- preferências desconhecidas, autorizadas, recusadas e suprimidas são estados distintos;
- campanha, atendimento e cobrança não compartilham um booleano genérico de “pode enviar”;
- reentrada exige ação válida e trilha de auditoria;
- relatórios precisam separar tentativa bloqueada, envio aceito, falha e resposta do cliente.

Se B for aceita, o proprietário assume explicitamente o risco de enviar a contatos sem autorização
registrada e precisa documentar a justificativa, limites e validação jurídica. Essa alternativa não é
recomendada tecnicamente.

## Rejected Alternatives

Nenhuma opção foi rejeitada definitivamente; o status é **Proposto**. A migração automática da
elegibilidade do legado fica registrada como alternativa de maior risco, não como comportamento
herdado obrigatório.

## Migration Impact

Antes de qualquer campanha nova, a migração deve:

1. preservar clientes e histórico sem atribuir consentimento inexistente;
2. criar estado de preferência desconhecida quando a origem não provar autorização;
3. importar supressões disponíveis sem permitir que um snapshot as remova silenciosamente;
4. impedir que CLI, testes, reenvio ou caminho alternativo ignorem o gate de supressão;
5. gerar uma prévia auditável antes de qualquer comunicação de repermissão.

Fixtures de teste devem cobrir opt-out durante segmentação, entre segmentação e envio, após falha,
em atendimento ativo e em múltiplos adapters de WhatsApp.

## Future Revisit Conditions

Reabrir este ADR se ocorrer qualquer uma destas condições:

1. mudança relevante na política comercial ou orientação jurídica aplicável;
2. o produto adicionar outro canal ou finalidade de comunicação;
3. clientes exigirem preferências por categoria, loja, marca ou horário;
4. métricas mostrarem bloqueios ou reentradas incorretos;
5. o provedor de WhatsApp mudar recibos, templates ou tratamento de opt-out.
