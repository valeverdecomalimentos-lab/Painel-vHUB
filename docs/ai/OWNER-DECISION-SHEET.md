# Ficha de Decisões do Proprietário — Painel vHUB

Use esta ficha para responder às decisões que bloqueiam a arquitetura. Uma resposta pode
referenciar uma opção do ADR e incluir exceções. Não preencher por inferência da equipe.

## Como responder

Envie uma cópia deste arquivo com os campos `Resposta` preenchidos, ou responda no chat usando
`D-XX: opção; observação`. Decisões sobre credenciais, dados financeiros, política de envio,
segurança ou perda de dados exigem confirmação explícita.

## Respostas bloqueadoras

| ID   | ADR                                                   | Resposta      | Observações do proprietário |
| ---- | ----------------------------------------------------- | ------------- | --------------------------- |
| D-01 | [0005](../decisions/0005-installation-scope.md)       | A / B / C     |                             |
| D-02 | [0006](../decisions/0006-whatsapp-channel.md)         | A / B / C     |                             |
| D-03 | [0007](../decisions/0007-consumer-source.md)          | A / B / C / D |                             |
| D-04 | [0008](../decisions/0008-consent-and-suppression.md)  | A / B / C / D |                             |
| D-05 | [0009](../decisions/0009-ai-provider-governance.md)   | A / B / C / D |                             |
| D-06 | [0010](../decisions/0010-licensing-and-activation.md) | A / B / C / D |                             |

## Decisões de governança ainda sem ADR

Estas respostas orientam os ADRs seguintes e não autorizam implementação automática.

| ID   | Tema                                                    | Resposta mínima necessária                                          |
| ---- | ------------------------------------------------------- | ------------------------------------------------------------------- |
| D-07 | [0011](../decisions/0011-data-governance-retention.md)  | prazos, exportação, exclusão, restauração e responsável pelos dados |
| D-08 | [0012](../decisions/0012-branding-and-white-label.md)   | elementos obrigatórios da vHUB e elementos personalizáveis          |
| D-09 | Regras financeiras                                      | fonte, tolerâncias, arredondamento, moeda e timezone                |
| D-10 | [0013](../decisions/0013-secrets-and-session-backup.md) | o que pode ser restaurado e quais segredos devem ser redigitados    |

## Após o preenchimento

1. Registrar a resposta no `DECISION-REGISTER.md`.
2. Atualizar o ADR correspondente com decisor, data e consequências.
3. Atualizar `02-TARGET-ARCHITECTURE.md` somente quando não houver contradição.
4. Atualizar o grafo e executar `npm run verify`.
