# Preferências de mensagem

- **Status:** regras aceitas e domínio puro implementado
- **Dono:** consentimento e preferências
- **Decisão:** [ADR-0008](../decisions/0008-consent-and-suppression.md)

## Finalidades proativas

| Finalidade               | Conteúdo                                                   |
| ------------------------ | ---------------------------------------------------------- |
| `divulgacao_promocional` | campanhas, ofertas e divulgação da loja                    |
| `retencao_personalizada` | lembretes baseados no histórico e ritmo de compra          |
| `cobranca_assistida`     | mensagem cordial escolhida e confirmada pelo administrador |
| `atendimento_solicitado` | resposta a uma conversa iniciada pelo cliente              |

`atendimento_solicitado` não é proativo e não recebe autorização por silêncio. O cliente que
bloqueou todas as mensagens proativas ainda pode pedir cardápio, produto, PIX, saldo ou atendente.

## Menu do cliente

```text
Escolha quais mensagens você não quer receber:
1 - Parar promoções
2 - Parar lembretes
3 - Parar cobranças cordiais
4 - Parar todas as mensagens proativas
5 - Voltar
O atendimento continua disponível quando você falar com a loja.
```

O menu fica disponível pelo submenu `Outros` e pelo comando `PREFERÊNCIAS`. Escolher uma categoria
não altera as demais. `PARAR MENSAGENS AUTOMÁTICAS` bloqueia divulgação e retenção personalizada.

## Regras

| ID        | Regra                                                                                        |
| --------- | -------------------------------------------------------------------------------------------- |
| `PREF-01` | Preferência é registrada por loja, contato e finalidade.                                     |
| `PREF-02` | Estado inicial sem prova é `desconhecida`, nunca `autorizada`.                               |
| `PREF-03` | Mensagem proativa exige estado `autorizada` para sua finalidade.                             |
| `PREF-04` | Comando genérico de saída bloqueia todas as finalidades proativas imediatamente.             |
| `PREF-05` | Comando específico bloqueia somente a finalidade nomeada.                                    |
| `PREF-06` | Opt-out é persistido antes da confirmação e não depende de IA.                               |
| `PREF-07` | Confirmação é única, idempotente, não promocional e informa o escopo aplicado.               |
| `PREF-08` | Reentrada exige manifestação explícita e fica auditada por finalidade.                       |
| `PREF-09` | Snapshot Consumer, restauração ou migração nunca remove uma recusa mais recente.             |
| `PREF-10` | Toda fila revalida a preferência imediatamente antes do envio.                               |
| `PREF-11` | Atendimento iniciado pelo cliente não reativa divulgação, retenção ou cobrança por mensagem. |

## Persistência mínima

Cada alteração guarda loja, contato, finalidade, estado anterior, estado novo, origem, correlação,
data e versão da regra. Texto integral da conversa, chave, sessão e dados financeiros não pertencem
ao registro de preferência.

Chaves únicas impedem duas alterações para a mesma correlação e finalidade. A confirmação entra na
outbox na mesma transação da preferência; falha antes do commit não altera nenhum dos dois.

## Código

`src/domains/atendimento/preferencias-mensagem.ts` resolve comandos, aplica opt-out ou reentrada
explícita e gera menu e confirmação sem acessar banco, canal ou IA.
