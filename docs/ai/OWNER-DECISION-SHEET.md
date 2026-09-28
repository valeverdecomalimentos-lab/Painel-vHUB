# Ficha de Decisões do Proprietário — Painel vHUB

Use esta ficha para responder às decisões que bloqueiam a arquitetura. Uma resposta pode
referenciar uma opção do ADR e incluir exceções. Não preencher por inferência da equipe.

## Como responder

Envie uma cópia deste arquivo com os campos `Resposta` preenchidos, ou responda no chat usando
`D-XX: opção; observação`. Decisões sobre credenciais, dados financeiros, política de envio,
segurança ou perda de dados exigem confirmação explícita.

## Respostas bloqueadoras

| ID   | ADR                                                   | Resposta          | Observações do proprietário                                   |
| ---- | ----------------------------------------------------- | ----------------- | ------------------------------------------------------------- |
| D-01 | [0005](../decisions/0005-installation-scope.md)       | C                 | várias lojas configuradas; uma operação ativa                 |
| D-02 | [0006](../decisions/0006-whatsapp-channel.md)         | C + B no MVP      | porta substituível; automação web ativa e contingência segura |
| D-03 | [0007](../decisions/0007-consumer-source.md)          | B no MVP          | pasta pública por loja; padrão 30 min; fallback futuro        |
| D-04 | [0008](../decisions/0008-consent-and-suppression.md)  | D                 | política por finalidade e pacote conservador aceitos          |
| D-05 | [0009](../decisions/0009-ai-provider-governance.md)   | A + C             | BYOK local; IA não bloqueia automações                        |
| D-06 | [0010](../decisions/0010-licensing-and-activation.md) | licença vitalícia | sem ativação em runtime                                       |

## Decisões de governança

| ID   | Tema                                                    | Resposta mínima necessária                              |
| ---- | ------------------------------------------------------- | ------------------------------------------------------- |
| D-07 | [0011](../decisions/0011-data-governance-retention.md)  | C: política local por categoria e prazos configuráveis  |
| D-08 | [0012](../decisions/0012-branding-and-white-label.md)   | ícone e rodapé vHUB; restante configurável pela loja    |
| D-09 | [0014](../decisions/0014-assisted-collections.md)       | informativo; envio cordial exige confirmação individual |
| D-10 | [0013](../decisions/0013-secrets-and-session-backup.md) | D: backup híbrido e sessão não portátil                 |

## Após o preenchimento

1. Registrar a resposta no `DECISION-REGISTER.md`.
2. Atualizar o ADR correspondente com decisor, data e consequências.
3. Atualizar `02-TARGET-ARCHITECTURE.md` somente quando não houver contradição.
4. Atualizar o grafo e executar `npm run verify`.
