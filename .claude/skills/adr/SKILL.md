---
name: adr
description: Cria um Architecture Decision Record completo seguindo o Codice secoes 30, 72 e 73, e registra a decisao no knowledge graph. Use quando uma decisao estrutural for tomada, quando o usuario disser "vamos usar X em vez de Y", ao escolher biblioteca, banco, protocolo, padrao ou runtime, e sempre que uma alteracao exigir afrouxar uma barreira arquitetural.
---

# Criar um ADR (§30)

_"Toda decisão estrutural relevante deve gerar ADR."_

## Antes de escrever

1. Leia `docs/decisions/0000-template.md` — o formato não é negociável.
2. Liste `docs/decisions/` e pegue o **próximo número livre**.
3. Verifique se a decisão **substitui** um ADR existente. Se sim, o antigo muda para
   `Status: Substituído por ADR-NNNN` — nunca se apaga um ADR.
4. Consulte o knowledge graph (`memory`) por decisões rejeitadas relacionadas. Se o que
   você vai propor já foi rejeitado, isso precisa aparecer no ADR — e provavelmente muda
   a conclusão.

## Regras que separam um ADR real de um enfeite

**A matriz de decisão do §73 é obrigatória.** Option, Pros, Cons, Cost, Risk, Complexity,
Performance, Security, Maintainability, Migration, Future Compatibility. Uma opção sem
contras é sinal de que você não a estudou.

**A seção `Rejected Alternatives` é obrigatória (§72).** Sem ela, alguém reimplementa em
seis meses exatamente o que já foi rejeitado. Escreva o motivo técnico, não "não gostamos".

**`Consequences` precisa ter consequência negativa.** Toda decisão tem custo. Consequência
negativa não declarada é dívida escondida (§68). Se você não conseguiu escrever nenhuma,
não entendeu a decisão.

**`Future Revisit Conditions` precisa ser concreto.** "Se X passar de N", "se a lib Y for
descontinuada" — nunca "se as coisas mudarem". Uma condição vaga nunca dispara.

**Opções reais, não palha.** Se ninguém consideraria a opção C de verdade, ela não é opção;
listá-la só faz a escolhida parecer melhor do que é.

## Depois de escrever

1. Adicione a linha na tabela de ADRs em `docs/README.md`.
2. Registre no knowledge graph via `memory`:
   - entidade `ADR-NNNN-slug` do tipo `ADR`
   - entidade por alternativa rejeitada, do tipo `RejectedDecision`
   - relações: `SUPERSEDES`, `CONFLICTS_WITH`, `BLOCKS`, `REQUIRES`
3. Commit separado, tipo `docs:` ou `arch:` (§96). ADR não entra junto com código —
   a decisão precisa ser revisável sozinha.

## Quando a decisão é "afrouxar uma barreira"

Se o ADR existe para justificar um `eslint-disable`, uma exceção no dependency-cruiser ou
um `any`, ele tem um requisito extra: **condição de remoção com data ou gatilho**.
Exceção arquitetural sem prazo é dívida permanente, e o §49 proíbe.
