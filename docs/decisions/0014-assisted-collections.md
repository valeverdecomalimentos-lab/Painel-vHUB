# ADR-0014 — Cobrança assistida com confirmação individual

- **Status:** Aceito para o MVP
- **Data:** 2026-09-28
- **Decisor:** proprietário do projeto
- **Códice:** §30, §39, §45, §68, §73, §98 e §103

## Contexto

O legado seleciona devedores e envia cobranças em sequência. O proprietário determinou que o novo
produto priorize informação para a loja: ele identifica um possível acompanhamento, apresenta a
evidência e deixa uma pessoa decidir se adia, descarta, trata presencialmente ou envia uma mensagem
cordial individual.

Nenhuma cobrança pode ser enviada sozinha. A responsabilidade legal e comercial pelo uso do canal é
do proprietário; a engenharia deve impedir automação acidental, duplicidade e envio com evidência
desatualizada.

## Problema

Como apoiar o acompanhamento financeiro e preservar o envio cordial opcional sem transformar o
fluxo em cobrança automática ou campanha em massa?

## Opções avaliadas

- **A — Reproduzir o lote do legado:** selecionar saldos e enviar em sequência.
- **B — Cobrança assistida:** evidência, prévia, confirmação individual e envio unitário.
- **C — Somente lembrete interno:** todo contato acontece fora do produto.

## Decisão

Adotar **B — cobrança assistida**.

O produto pode transformar um snapshot Consumer válido em `LembreteCobranca`, apresentar evidências
e permitir `adiar`, `descartar`, `tratar_presencialmente` ou `gerar_previa`. Uma prévia cordial só
pode seguir ao adapter ativo depois de revalidar D-04 e receber confirmação explícita para aquele
cliente, valor, texto e momento.

Não existe aprovação em lote, disparo automático, agendamento autônomo ou retry automático. Valores
permanecem em centavos inteiros e preservam a fonte Consumer caracterizada. O produto não cria
vencimento, juros, desconto, PIX, cancelamento, estorno, moeda ou timezone por inferência.

Para o MVP, todo saldo positivo válido pode aparecer como lembrete informativo, sem limiar mínimo
obrigatório. A interface mostra origem e data e não calcula vencimento, juros, desconto ou acordo.
Consulta iniciada pelo próprio cliente segue ADR-0015 e não autoriza cobrança proativa.

## Estados permitidos

```text
detectado -> em_revisao -> adiado | descartado | tratar_presencialmente
em_revisao -> rascunho_pronto -> aguardando_confirmacao_individual
aguardando_confirmacao_individual -> solicitacao_autorizada
solicitacao_autorizada -> tentativa_iniciada
tentativa_iniciada -> aceito_pelo_adapter | falha_de_envio | indeterminado
qualquer estado pendente -> expirado
```

Qualquer alteração de evidência expira o rascunho e a confirmação. `falha_de_envio` e
`indeterminado` exigem nova revisão humana antes de qualquer nova tentativa. Na recuperação, toda
`tentativa_iniciada` sem resultado conhecido vira `indeterminado` e nunca retoma sozinha.

`aceito_pelo_adapter` significa apenas que `sendMessage` retornou com sucesso. Estado de entrega ao
cliente só existe quando um recibo correspondente for caracterizado e persistido.

## Invariantes

1. Cada confirmação autoriza no máximo uma mensagem para um cliente.
2. A confirmação registra operador, horário, evidência, valor, hash da prévia, referência do cliente,
   hash do número normalizado, finalidade e adapter.
3. D-04 é avaliada novamente no instante anterior ao envio.
4. Pagamento, ajuste, cancelamento, troca de snapshot ou mudança do texto invalida a autorização.
5. Reinício, restauração ou reconexão não retomam envio pendente automaticamente.
6. A IA pode redigir uma prévia solicitada pelo operador, mas não escolhe cliente ou valor, não
   confirma e não envia.
7. O adapter recebe apenas uma solicitação já autorizada e não conhece critérios financeiros.
8. A lista nunca oferece seleção coletiva para confirmar cobranças.
9. `cobranca_assistida` fixa `retryAutomatico: false`; executor e adapter não podem sobrescrever.
10. Adiar, descartar ou tratar presencialmente não altera saldo, lançamento ou pagamento importado.
11. Snapshot novo com o mesmo `fingerprintEvidenciaFinanceira` preserva o lembrete; somente mudança
    material expira a prévia e a confirmação.

## Consequências

- A loja recebe lembretes internos úteis sem perder a opção de contato pelo produto.
- Todo envio cordial é unitário, rastreável e revogável até o início persistido da tentativa.
- Falha ou estado indeterminado não provoca duplicidade automática.
- O limite observado de R$ 50,00 no legado não é migrado como regra.
- Critérios financeiros ficam desabilitados até serem confirmados e cobertos por caracterização.

## Alternativas rejeitadas

**A — lote do legado** foi rejeitada porque contradiz a exigência de decisão humana por cliente e
aumenta o risco de comunicação indevida. **C — somente lembrete** foi rejeitada por remover uma opção
operacional que o proprietário deseja preservar.

## Impacto na migração

Saldos e evidências financeiras entram somente em staging. Antes de criar lembrete, a migração
preserva origem, checksum, data do snapshot e versão da regra. Fila ou aprovação do legado não é
reaproveitada.

O cutover de cobrança é separado das campanhas. O novo fluxo só fica disponível após validação de
D-04, testes de saldo, confirmação individual, idempotência, timeout indeterminado e perda de sessão.

## Condições para reabrir

1. a loja pedir cobrança automática ou confirmação coletiva;
2. a fonte Consumer alterar a semântica financeira;
3. surgir modalidade financeira com cálculo, consentimento ou evidência diferentes;
4. auditoria mostrar duplicidade, envio sem confirmação ou evidência desatualizada.
