# Cobrança assistida

- **Status:** regras aceitas para o MVP
- **Dono:** domínio de cobrança
- **Decisão:** [ADR-0014](../decisions/0014-assisted-collections.md)
- **Limite:** nenhuma cobrança é enviada sem confirmação humana individual

## Objetivo

Dar visibilidade à loja sobre evidências financeiras importadas do Consumer e permitir tratamento
presencial ou mensagem cordial unitária, sem cobrança automática ou em lote.

## Regras confirmadas

| ID        | Regra                                                                                         |
| --------- | --------------------------------------------------------------------------------------------- |
| `COB-001` | Um lembrete depende de snapshot Consumer concluído, identificável e ainda válido.             |
| `COB-002` | Saldo é guardado em centavos inteiros; formatação em BRL acontece somente na interface.       |
| `COB-003` | O lembrete mostra origem, data e evidências do saldo antes de qualquer ação humana.           |
| `COB-004` | Pedido, pagamento ou lançamento cancelado não sustenta lembrete utilizável.                   |
| `COB-005` | Cliente inativo, saldo não positivo ou identidade ambígua não gera lembrete utilizável.       |
| `COB-006` | Reimportação com o mesmo fingerprint financeiro preserva o lembrete sem duplicá-lo.           |
| `COB-007` | Mudança material em pagamento, ajuste, cancelamento ou evidência expira prévia e confirmação. |
| `COB-008` | Os estados seguem a máquina definida no ADR-0014.                                             |
| `COB-009` | Não existe envio automático, aprovação em lote, agendamento autônomo ou retry automático.     |
| `COB-010` | O operador age individualmente e a auditoria registra ator, horário, evidência e decisão.     |
| `COB-011` | IA pode redigir prévia solicitada, mas não calcula valor, escolhe cliente, confirma ou envia. |
| `COB-012` | Critério de alerta permanece configurável e desabilitado até revisão financeira aceita.       |
| `COB-013` | D-04 é revalidada imediatamente antes de cada envio unitário.                                 |
| `COB-014` | Estado indeterminado exige reconciliação e nova decisão humana; nunca gera retry implícito.   |
| `COB-015` | Confirmação vincula cliente, hash do telefone normalizado, evidência e hash da prévia.        |
| `COB-016` | Adiar, descartar ou tratar presencialmente não modifica a dívida importada.                   |

## Fluxo permitido

```text
snapshot Consumer válido
  -> avaliação determinística de evidências
  -> lembrete interno
  -> revisão individual da loja
  -> adiar | descartar | tratar presencialmente | gerar prévia
  -> revalidar evidência e D-04
  -> confirmar cliente + telefone + valor + texto individualmente
  -> persistir solicitação autorizada
  -> persistir tentativa iniciada
  -> chamar uma vez o adapter ativo
  -> registrar aceito pelo adapter | falha | indeterminado
```

Uma tentativa iniciada sem resultado conhecido vira `indeterminado` na recuperação. “Aceito pelo
adapter” não significa entregue ao cliente; entrega exige recibo externo caracterizado.

## Fingerprint da evidência financeira

O `fingerprintEvidenciaFinanceira` canônico inclui loja, referência estável do cliente, saldo em
centavos, origem do saldo, referências financeiras relevantes não canceladas e versão da regra.
Data ou checksum do snapshot não expira a confirmação quando esse conjunto permanece idêntico.

## Evidências mínimas

```text
instalação e loja ativa
referência estável do cliente no Consumer
hash do telefone normalizado e versão do contato
snapshot de origem, checksum e horário
origem e valor do saldo em centavos
referências de lançamentos e pagamentos não cancelados
data do último pagamento quando disponível
versão da regra de avaliação
estado, ator e motivo da decisão humana
hash da prévia e finalidade autorizada
chave idempotente e correlação de auditoria
resultado conhecido ou indeterminado do adapter e recibo, quando caracterizado
```

Telefone é mascarado na lista. PIX, credenciais, cookies e sessão não fazem parte de um lembrete.

## Limites financeiros aceitos

- todo saldo positivo válido pode gerar lembrete informativo, sem limiar obrigatório;
- valor vem da evidência normalizada do Consumer e sempre mostra origem e data;
- pagamento, cancelamento e estorno entram somente quando caracterizados pela fonte;
- produto não calcula vencimento, juros, desconto, tolerância, acordo ou novo saldo;
- retenção segue ADR-0011 e envio segue ADR-0008;
- contestação, identidade ambígua ou dado vencido exige atendimento humano.
