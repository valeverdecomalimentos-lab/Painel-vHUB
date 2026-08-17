# ADR-0000 — <título da decisão>

- **Status:** Proposto | Aceito | Rejeitado | Substituído por ADR-XXXX | Obsoleto
- **Data:** AAAA-MM-DD
- **Decisores:** <quem>
- **Códice:** §<seções relevantes>

---

## Context

O que é verdade hoje. Fatos, restrições, forças em jogo. Sem opinião ainda.

## Problem

A pergunta que precisa de resposta, em uma frase.

## Options

Liste as opções **reais**. Uma opção que ninguém consideraria de verdade não é opção,
é enfeite.

## Evaluation

Matriz de decisão obrigatória (§73):

| Critério               | Opção A | Opção B | Opção C |
| ---------------------- | ------- | ------- | ------- |
| Custo                  |         |         |         |
| Risco                  |         |         |         |
| Complexidade           |         |         |         |
| Performance            |         |         |         |
| Segurança              |         |         |         |
| Manutenibilidade       |         |         |         |
| Migração               |         |         |         |
| Compatibilidade futura |         |         |         |

## Decision

O que foi decidido e **por quê**. Escreva para alguém que chega daqui a dois anos.

## Consequences

O que fica melhor, o que fica pior, e o que passa a ser obrigatório por causa disso.
Consequência negativa não declarada é dívida escondida (§68).

## Rejected Alternatives

§72 — **o que NÃO foi escolhido e por quê.** Esta seção é obrigatória.
Sem ela, alguém reimplementa em seis meses exatamente o que já foi rejeitado.

## Migration Impact

O que quebra. O que precisa de compatibilidade. O que precisa de feature flag (§49).

## Future Revisit Conditions

Sob quais condições esta decisão deve ser reaberta. Seja concreto:
"se X passar de N", "se a lib Y for descontinuada", não "se as coisas mudarem".
